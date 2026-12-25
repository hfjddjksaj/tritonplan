import { expect, test } from 'vitest';
import { betterOf, holdsMost, holdsMostOf, printOf, sameCopy, sameDocument, wordsOf, type Print } from './prints';

/** `count` words that never repeat a run of four between two different seeds. */
function prose(seed: string, count: number): string {
  return Array.from({ length: count }, (_, i) => `${seed}${i}`).join(' ');
}

const intro = prose('intro', 700);
const grading = prose('grading', 300);
const schedule = prose('week', 500);
const syllabus = `${intro} Midterm on October 30 in Center Hall 101. ${grading} ${schedule}`;
const same = (a: string, b: string) => sameDocument(printOf(a), printOf(b));
const copy = (a: string, b: string) => sameCopy(printOf(a), printOf(b));

test('counts words and keeps sorted, unique hashes of every four in a row', () => {
  const p = printOf(`${prose('w', 60)} ${prose('w', 60)}`);
  expect(p.words).toBe(120);
  expect(p.shingles).toHaveLength(60);
  expect([...p.shingles!]).toEqual([...p.shingles!].sort((a, b) => a - b));
});

test('hashes four words with 32-bit FNV-1a', () => {
  // FNV-1a of the first four words, each followed by a space.
  let h = 0x811c9dc5;
  for (const c of 'w0 w1 w2 w3 ') h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  expect(printOf(prose('w', 60)).shingles).toContain(h);
});

test('case, accents and punctuation do not make a new word', () => {
  const plain = prose('resume', 80);
  const fancy = plain.toUpperCase().replaceAll('E', 'É').replaceAll(' ', ', ');
  expect(printOf(fancy)).toEqual(printOf(plain));
});

test('has no print under 60 words', () => {
  expect(printOf(prose('w', 59)).shingles).toBeNull();
  expect(printOf(prose('w', 60)).shingles).not.toBeNull();
});

test('has no print when fewer than 50 runs of four are different', () => {
  const repeated = (distinct: number) => printOf(`${prose('w', distinct)} `.repeat(4)).shingles;
  expect(repeated(49)).toBeNull();
  expect(repeated(50)).toHaveLength(50);
});

/** As pdftotext writes it: every page closed by a form feed. */
const paged = (count: number, page: (n: number) => string) =>
  Array.from({ length: count }, (_, n) => `${page(n)}\n\f`).join('');
const stamped = (title?: string) =>
  paged(40, (n) => `${n === 0 && title ? `${title}\n` : ''}CHEM 114A Winter 2026 page ${n + 1}\n\n`);

test('a scanner stamp on every page is not text', () => {
  const scans = (count: number) => paged(count, () => 'Scanned with CamScanner');
  expect(printOf(scans(30))).toEqual({ words: 0, shingles: null });
  expect(same(scans(30), scans(25))).toBe(false);
});

test('two image-only decks with the same page stamp are different documents', () => {
  expect(printOf(stamped())).toEqual({ words: 0, shingles: null });
  expect(same(stamped(), stamped())).toBe(false);
  expect(same(stamped('Enzyme kinetics'), stamped('Membrane transport'))).toBe(false);
});

const lecture = (body: string, footer = 'Department of Chemistry and Biochemistry') =>
  paged(10, (n) => `Biochemistry lecture notes\n${prose(`${body}${String.fromCharCode(97 + n)}`, 60)}\n${footer} ${n + 1}`);

test('the stamp rule drops headers and footers, whatever their page numbers', () => {
  expect(printOf(lecture('first')).words).toBe(600);
  expect(same(lecture('first'), lecture('second'))).toBe(false);
  expect(same(lecture('first'), lecture('first', 'Copyright the instructor, do not share'))).toBe(true);
});

test('a line is a stamp only on more than half of the pages, counted once a page', () => {
  const words = (pages: string[]) => printOf(pages.join('\f')).words;
  expect(words(['Same line', 'same LINE!', 'other', 'another'])).toBe(6);
  expect(words(['Same line', 'same LINE!', 'Same line', 'another'])).toBe(1);
  expect(words(['Same line\nSame line\nSame line', 'two', 'three'])).toBe(8);
});

test('a two-page syllabus keeps every line', () => {
  expect(printOf(paged(2, () => 'MATH 20D syllabus')).words).toBe(6);
});

test('small edits leave it the same document', () => {
  expect(same(syllabus, syllabus.replace('intro5 ', 'intro6 '))).toBe(true);
  expect(same(syllabus, syllabus.replace('October 30', 'November 2'))).toBe(true);
  expect(same(syllabus, syllabus.replace('Center Hall 101', 'Peterson Hall 108'))).toBe(true);
});

test('a rewritten grading section makes it another document', () => {
  expect(same(syllabus, syllabus.replace(grading, prose('policy', 300)))).toBe(false);
});

test('a few added pages keep it the same, and the longer one wins', () => {
  const page = (n: number) => prose(`page${n}x`, 100);
  const pages = (count: number) => Array.from({ length: count }, (_, n) => page(n)).join(' ');
  const forty = printOf(pages(40));
  const more = printOf(pages(45));
  expect(sameDocument(forty, more)).toBe(true);
  expect(sameDocument(more, forty)).toBe(true);
  expect(sameCopy(forty, more)).toBe(false);
  expect(betterOf({ words: forty.words, modifiedAt: null }, { words: more.words, modifiedAt: null })).toBe('fresh');
  expect(betterOf({ words: more.words, modifiedAt: null }, { words: forty.words, modifiedAt: null })).toBe('shown');
});

test('nine tenths of the smaller one is enough and one less is not, wherever the rest lies', () => {
  const numbers = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i);
  const print = (shingles: number[]) => ({ words: 1000, shingles: new Uint32Array(shingles).sort() });
  // Of 990, 891 are nine tenths. The others lie below all of the larger print, among them, or above.
  const larger = print([...numbers(100_000, 500), ...numbers(300_000, 600)]);
  for (const others of [0, 200_000, 400_000]) {
    for (const [shared, same] of [[891, true], [890, false]] as const) {
      const smaller = print([...numbers(100_000, 400), ...numbers(300_000, shared - 400), ...numbers(others, 990 - shared)]);
      expect([sameDocument(smaller, larger), sameDocument(larger, smaller)], `${shared} shared, others from ${others}`).toEqual([same, same]);
    }
  }
});

test('92 of 100 parts of the larger one make a copy and one less does not, wherever the rest lies', () => {
  const numbers = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i);
  const print = (shingles: number[]) => ({ words: 1000, shingles: new Uint32Array(shingles).sort() });
  const larger = print([...numbers(100_000, 450), ...numbers(300_000, 550)]);
  for (const others of [0, 200_000, 400_000]) {
    for (const [shared, is] of [[920, true], [919, false]] as const) {
      const smaller = print([...numbers(100_000, 400), ...numbers(300_000, shared - 400), ...numbers(others, 950 - shared)]);
      expect([sameCopy(smaller, larger), sameCopy(larger, smaller)], `${shared} shared, others from ${others}`).toEqual([is, is]);
    }
  }
  // All of a smaller one is not enough by itself.
  expect(sameCopy(print(numbers(0, 919)), print(numbers(0, 1000)))).toBe(false);
  expect(sameCopy(print(numbers(0, 920)), print(numbers(0, 1000)))).toBe(true);
});

test("next year's syllabus is the same document and no copy, one with another date is both", () => {
  const next = `${syllabus.replace('October 30', 'November 5').replace(prose('week', 60), prose('day', 60))} ${prose('added', 250)}`;
  expect([same(syllabus, next), copy(syllabus, next)]).toEqual([true, false]);
  const edited = syllabus.replace('October 30', 'November 5');
  expect([same(syllabus, edited), copy(syllabus, edited)]).toEqual([true, true]);
});

test('a document written out twice is still a copy, and a scan with no text is one of nothing', () => {
  const twice = `${syllabus} ${syllabus}`;
  expect([same(syllabus, twice), copy(syllabus, twice)]).toEqual([false, true]);
  expect(copy('scan', 'scan')).toBe(false);
});

test('one lecture is not the ten lectures joined', () => {
  const lectures = Array.from({ length: 10 }, (_, n) => prose(`lecture${n}x`, 400));
  expect(same(lectures[0]!, lectures.join(' '))).toBe(false);
});

test('but the ten joined hold most of it, whichever is asked about, and nothing of another', () => {
  const lectures = Array.from({ length: 10 }, (_, n) => prose(`lecture${n}x`, 400));
  const [one, joined] = [printOf(lectures[4]!.replace('lecture4x200 ', 'tuesday ')), printOf(lectures.join(' '))];
  expect([holdsMost(one, joined), holdsMost(joined, one)]).toEqual([true, true]);
  expect(holdsMost(printOf(prose('other', 400)), joined)).toBe(false);
  expect(holdsMost(printOf('a scan'), joined)).toBe(false);
});

test('what two prints share is counted right, whatever their lengths', () => {
  let seed = 1;
  const random = (below: number) => (seed = (seed * 48271) % 2147483647) % below;
  const some = (count: number, from: number[] = []) => {
    const set = new Set(from);
    while (set.size < count) set.add(random(50_000_000));
    return new Uint32Array(set).sort();
  };
  const print = (shingles: Uint32Array): Print => ({ words: 1000, shingles });
  for (const [few, many] of [[50, 50], [50, 60], [100, 3000], [70, 40_000], [2000, 2100]] as const) {
    for (const part of [0, 0.5, 0.88, 0.89, 0.9, 0.91, 0.92, 0.95, 1]) {
      const larger = some(many);
      const picked = [...larger].sort(() => random(3) - 1).slice(0, Math.round(few * part));
      const smaller = some(few, picked);
      const there = new Set(larger);
      const shared = smaller.filter((shingle) => there.has(shingle)).length;
      const [a, b] = [print(smaller), print(larger)];
      // Many at once, among others that have nothing to do with it and one without a print.
      const [none, other] = [{ words: 5, shingles: null }, print(some(500))];
      for (const [one, two] of [[a, b], [b, a]] as const) {
        const like = holdsMostOf([other, one, none])(two);
        expect([other, one, none].map(like), `${shared} of ${few} and ${many}, at once`).toEqual([false, shared / few >= 0.9, false]);
      }
      expect(holdsMostOf([a])(none)(a)).toBe(false);
      const expected = [shared / few >= 0.9, shared / many >= 0.92];
      expect([holdsMost(a, b), sameCopy(a, b)], `${shared} of ${few} and ${many}`).toEqual(expected);
      expect([holdsMost(b, a), sameCopy(b, a)], `${shared} of ${many} and ${few}`).toEqual(expected);
    }
  }
});

test('lectures sharing headers and footers are different documents', () => {
  const lecture = (body: string) => `${prose('header', 40)} ${prose(body, 400)} ${prose('footer', 40)}`;
  expect(same(lecture('first'), lecture('second'))).toBe(false);
});

test('a scan with next to no text is not even the same as itself', () => {
  const scan = prose('scan', 12);
  expect(same(scan, scan)).toBe(false);
});

test('between equals the later file wins, and no date is the oldest', () => {
  const at = (modifiedAt: string | null, words = 1500) => ({ words, modifiedAt });
  expect(betterOf(at('2026-09-01'), at('2026-10-01'))).toBe('fresh');
  expect(betterOf(at('2026-10-01'), at('2026-09-01'))).toBe('shown');
  expect(betterOf(at(null), at('2026-09-01'))).toBe('fresh');
  expect(betterOf(at('2026-09-01'), at(null))).toBe('shown');
  expect(betterOf(at(null), at(null))).toBe('shown');
});

test('two percent more words is not yet longer', () => {
  const at = (words: number, modifiedAt: string) => ({ words, modifiedAt });
  expect(betterOf(at(1000, '2026-10-01'), at(1020, '2026-09-01'))).toBe('shown');
  expect(betterOf(at(1000, '2026-10-01'), at(1021, '2026-09-01'))).toBe('fresh');
});

test('characters that unfold to many are read only as far as the longest ordinary text goes, 300 kB', () => {
  // One of these is four Arabic words of 15 letters in all.
  const letters = (text: string) => wordsOf(text).join(' ').length;
  expect(letters('\ufdfa'.repeat(10))).toBeGreaterThan(170);
  expect(letters('\ufdfa'.repeat(100_000))).toBeLessThanOrEqual(300_000);
  // Every other text of that size is read whole: accents and Korean unfold too, but to no more characters than bytes.
  const korean = '\uac01 '.repeat(75_000);
  expect(wordsOf(korean)).toHaveLength(75_000);
  expect(wordsOf('w'.repeat(299_996) + ' end').at(-1)).toBe('end');
});

// A quarter of a second or so on a developer's machine. The room is for a busy one: quadratic time would be hours.
test('5 MB of hostile text is printed in linear time', () => {
  const size = 5_000_000;
  const marks = `a${'\u0301\u0316'.repeat(size / 2)}`;
  const hostile = [
    'a '.repeat(size / 2),
    'a'.repeat(size),
    '\u{20000}'.repeat(size / 2),
    '\u4e00'.repeat(size),
    marks,
    '\f'.repeat(size),
    'x\f'.repeat(size / 2),
    '\n'.repeat(size),
    `\f\f\f${Array.from({ length: size / 10 }, (_, i) => `line ${i}`).join('\n')}`,
    `\f\f\f${'1 a '.repeat(size / 4)}`,
  ];
  for (const text of hostile) {
    const start = performance.now();
    printOf(text);
    expect(performance.now() - start).toBeLessThan(10_000);
  }
}, 60_000);
