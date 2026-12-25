// Tells near-copies of one document apart from different ones, from the extracted text alone, so
// the gallery shows each document once. The text is a stranger's: everything here stays linear.

export interface Print {
  words: number;
  /** Sorted and unique; null when there is too little different text to compare. */
  shingles: Uint32Array | null;
}

export interface Candidate {
  words: number;
  modifiedAt: string | null;
}

// Both limits were measured on 3,523 pairs of real course files.
/**
 * The same document: how much of the SMALLER print the other must hold. Copies and small edits held 0.950 or more. But
 * next year's syllabus, which keeps this year's text and adds to it, held up to 0.947, so this alone turns nothing away.
 */
export const SAME_AT = 0.9;
/**
 * A copy: how much of the LARGER print the two must share. Copies and small edits shared 0.946 or more, versions
 * reworked for another quarter 0.896 at most, and nothing lay in between.
 */
export const COPY_AT = 0.92;
const SHINGLE = 4;
const MIN_WORDS = 60;
const MIN_SHINGLES = 50;
/** With fewer pages, a line on most of them says nothing. */
const STAMPED_PAGES = 3;
const WORD = /[\p{L}\p{N}]{1,1000}/gu;
/**
 * How much text is read of a document, in bytes. Of 147 real ones the longest, a course textbook, had 232 kB. More would
 * hold up every other request, and grow the accounts' database: a print can take twice as much as its text, and stays
 * for as long as the file is known, in every backup too.
 */
export const TEXT_BYTES = 300_000;

/**
 * Every run of letters and digits, folded to lower case without accents. Marks are dropped before
 * decomposing as well: a long run of them makes normalize() quadratic. The runs are bounded because
 * V8 overflows its stack on an unbounded Unicode class over millions of characters (CJK, marks).
 */
export function wordsOf(text: string): string[] {
  return fold(text).match(WORD) ?? [];
}

/** Leaves line and page breaks where they were. */
function fold(text: string): string {
  // So much text never unfolds to more characters than it has bytes, but for some rare ones: U+FDFA alone becomes 18.
  const unfolded = text.replace(/\p{M}{1,1000}/gu, '').normalize('NFKD').slice(0, TEXT_BYTES);
  return unfolded.replace(/\p{M}{1,1000}/gu, '').toLowerCase();
}

/**
 * The words of a document without its stamps: lines on more than half of its pages, such as
 * "Scanned with CamScanner" or a header with a page number. Pages of pictures often carry nothing
 * else, and two such files must not pass for one document. Pages end in form feeds (pdftotext).
 */
function contentWords(text: string): string[] {
  const folded = fold(text);
  const pages = folded.split('\f');
  if (pages.at(-1)!.trim() === '') pages.pop();
  if (pages.length < STAMPED_PAGES) return folded.match(WORD) ?? [];

  const lines: { words: string[]; key: string }[] = [];
  const seen = new Map<string, { pages: number; last: number }>();
  pages.forEach((page, n) => {
    for (const line of page.split('\n')) {
      const words = line.match(WORD);
      if (!words) continue;
      // Any number stands for any other, so that page numbers do not hide a stamp.
      const key = words.join(' ').replace(/\p{N}{1,1000}/gu, '0');
      lines.push({ words, key });
      const on = seen.get(key);
      if (!on) seen.set(key, { pages: 1, last: n });
      else if (on.last !== n) {
        on.pages++;
        on.last = n;
      }
    }
  });

  const kept: string[] = [];
  for (const { words, key } of lines) {
    if (seen.get(key)!.pages * 2 > pages.length) continue;
    for (const word of words) kept.push(word);
  }
  return kept;
}

/** 32-bit FNV-1a of the words from `start`, each closed by a space. */
function hashShingle(words: string[], start: number): number {
  let h = 0x811c9dc5;
  for (let w = start; w < start + SHINGLE; w++) {
    const word = words[w]!;
    for (let i = 0; i < word.length; i++) h = Math.imul(h ^ word.charCodeAt(i), 0x01000193);
    h = Math.imul(h ^ 0x20, 0x01000193);
  }
  return h >>> 0;
}

export function printOf(text: string): Print {
  const words = contentWords(text);
  if (words.length < MIN_WORDS) return { words: words.length, shingles: null };
  const hashes = new Uint32Array(words.length - SHINGLE + 1);
  for (let i = 0; i < hashes.length; i++) hashes[i] = hashShingle(words, i);
  hashes.sort();
  let unique = 1;
  for (let i = 1; i < hashes.length; i++) {
    if (hashes[i] !== hashes[unique - 1]) hashes[unique++] = hashes[i]!;
  }
  return { words: words.length, shingles: unique < MIN_SHINGLES ? null : hashes.slice(0, unique) };
}

export function sameDocument(a: Print, b: Print): boolean {
  // A part is contained in the whole, so containment alone would call them the same.
  if (Math.max(a.words, b.words) > 1.5 * Math.min(a.words, b.words)) return false;
  return holdsMost(a, b);
}

/** Whether one holds nearly all of the other, however much longer it is: a lecture is in the file of all ten. */
export function holdsMost(a: Print, b: Print): boolean {
  return !!a.shingles && !!b.shingles && share(a.shingles, b.shingles, SAME_AT, Math.min(a.shingles.length, b.shingles.length));
}

/**
 * holdsMost for a few hundred `prints`, each to be compared with every one of hundreds of others. What any of them holds
 * is marked once, by its upper 24 bits. Only what is marked of another print can be shared with one of them, and for
 * most that is too little to look any further. The marks take 2 MB, which a processor keeps close; more are slower.
 */
export function holdsMostOf(prints: Print[]): (other: Print) => (print: Print) => boolean {
  const marks = new Uint8Array(1 << 21);
  for (const { shingles } of prints) {
    for (let i = 0; i < (shingles?.length ?? 0); i++) marks[shingles![i]! >>> 11]! |= 1 << ((shingles![i]! >>> 8) & 7);
  }
  return ({ shingles: theirs }) => {
    if (!theirs) return () => false;
    const marked = new Uint32Array(theirs.length);
    let count = 0;
    for (let i = 0; i < theirs.length; i++) {
      const shingle = theirs[i]!;
      if (marks[shingle >>> 11]! & (1 << ((shingle >>> 8) & 7))) marked[count++] = shingle;
    }
    const known = marked.subarray(0, count);
    return ({ shingles }) => !!shingles && share(shingles, known, SAME_AT, Math.min(shingles.length, theirs.length));
  };
}

/** Whether one is the other but for small edits. What is only in the longer one counts too, unlike in sameDocument. */
export function sameCopy(a: Print, b: Print): boolean {
  return !!a.shingles && !!b.shingles && share(a.shingles, b.shingles, COPY_AT, Math.max(a.shingles.length, b.shingles.length));
}

/** Whether what two sorted lists have in common is at least `at` of `whole`. */
function share(a: Uint32Array, b: Uint32Array, at: number, whole: number): boolean {
  const [few, many] = a.length <= b.length ? [a, b] : [b, a];
  let common = few.length;
  if (common / whole < at) return false;
  for (let i = 0, j = 0; i < few.length; i++) {
    while (j < many.length && many[j]! < few[i]!) j++;
    // Known after a tenth of the way for most documents, and a queue of files is compared with hundreds.
    if (many[j] !== few[i] && --common / whole < at) return false;
  }
  return true;
}

/** Which of two copies to show: the clearly longer one, else the later one. */
export function betterOf(shown: Candidate, fresh: Candidate): 'shown' | 'fresh' {
  if (fresh.words > shown.words * 1.02) return 'fresh';
  if (shown.words > fresh.words * 1.02) return 'shown';
  return (fresh.modifiedAt ?? '') > (shown.modifiedAt ?? '') ? 'fresh' : 'shown';
}
