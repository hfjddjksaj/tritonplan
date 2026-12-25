// Tells near-copies of one document apart from different ones, from the extracted text alone, so
// the gallery shows each document once. The text is a stranger's: everything here stays linear.

export interface Print {
  words: number;
  /** Sorted and unique; null when there is too little text to compare. */
  shingles: Uint32Array | null;
}

export interface Candidate {
  words: number;
  modifiedAt: string | null;
}

/** How much of the smaller print the other must hold. To be calibrated on real syllabi later. */
export const SAME_AT = 0.9;
const SHINGLE = 4;
const MIN_WORDS = 60;

/**
 * Every run of letters and digits, folded to lower case without accents. Marks are dropped before
 * decomposing as well: a long run of them makes normalize() quadratic. The runs are bounded because
 * V8 overflows its stack on an unbounded Unicode class over millions of characters (CJK, marks).
 */
export function wordsOf(text: string): string[] {
  const folded = text.replace(/\p{M}{1,1000}/gu, '').normalize('NFKD').replace(/\p{M}{1,1000}/gu, '').toLowerCase();
  return folded.match(/[\p{L}\p{N}]{1,1000}/gu) ?? [];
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
  const words = wordsOf(text);
  if (words.length < MIN_WORDS) return { words: words.length, shingles: null };
  const hashes = new Uint32Array(words.length - SHINGLE + 1);
  for (let i = 0; i < hashes.length; i++) hashes[i] = hashShingle(words, i);
  hashes.sort();
  let unique = 1;
  for (let i = 1; i < hashes.length; i++) {
    if (hashes[i] !== hashes[unique - 1]) hashes[unique++] = hashes[i]!;
  }
  return { words: words.length, shingles: hashes.slice(0, unique) };
}

export function sameDocument(a: Print, b: Print): boolean {
  if (!a.shingles || !b.shingles) return false;
  // A part is contained in the whole, so containment alone would call them the same.
  if (Math.max(a.words, b.words) > 1.5 * Math.min(a.words, b.words)) return false;
  let both = 0;
  for (let i = 0, j = 0; i < a.shingles.length && j < b.shingles.length; ) {
    const x = a.shingles[i]!;
    const y = b.shingles[j]!;
    if (x === y) both++;
    if (x <= y) i++;
    if (y <= x) j++;
  }
  return both / Math.min(a.shingles.length, b.shingles.length) >= SAME_AT;
}

/** Which of two copies to show: the clearly longer one, else the later one. */
export function betterOf(shown: Candidate, fresh: Candidate): 'shown' | 'fresh' {
  if (fresh.words > shown.words * 1.02) return 'fresh';
  if (shown.words > fresh.words * 1.02) return 'shown';
  return (fresh.modifiedAt ?? '') > (shown.modifiedAt ?? '') ? 'fresh' : 'shown';
}
