import { expect, test } from 'vitest';
import { betterOf, printOf, sameDocument } from './prints';

/** `count` words that never repeat a run of four between two different seeds. */
function prose(seed: string, count: number): string {
  return Array.from({ length: count }, (_, i) => `${seed}${i}`).join(' ');
}

const intro = prose('intro', 700);
const grading = prose('grading', 300);
const schedule = prose('week', 500);
const syllabus = `${intro} Midterm on October 30 in Center Hall 101. ${grading} ${schedule}`;
const same = (a: string, b: string) => sameDocument(printOf(a), printOf(b));

test('counts words and keeps sorted, unique hashes of every four in a row', () => {
  const p = printOf('to be or not '.repeat(20));
  expect(p.words).toBe(80);
  expect(p.shingles).toHaveLength(4);
  expect([...p.shingles!]).toEqual([...p.shingles!].sort((a, b) => a - b));
});

test('hashes four words with 32-bit FNV-1a', () => {
  // FNV-1a of "a a a a " (each word followed by a space).
  let h = 0x811c9dc5;
  for (const c of 'a a a a ') h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  expect([...printOf('a '.repeat(60)).shingles!]).toEqual([h]);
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
  expect(betterOf({ words: forty.words, modifiedAt: null }, { words: more.words, modifiedAt: null })).toBe('fresh');
  expect(betterOf({ words: more.words, modifiedAt: null }, { words: forty.words, modifiedAt: null })).toBe('shown');
});

test('one lecture is not the ten lectures joined', () => {
  const lectures = Array.from({ length: 10 }, (_, n) => prose(`lecture${n}x`, 400));
  expect(same(lectures[0]!, lectures.join(' '))).toBe(false);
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

test('5 MB of hostile text is printed in about a second', () => {
  const size = 5_000_000;
  const marks = `a${'\u0301\u0316'.repeat(size / 2)}`;
  for (const text of ['a '.repeat(size / 2), 'a'.repeat(size), '\u{20000}'.repeat(size / 2), '\u4e00'.repeat(size), marks]) {
    const start = performance.now();
    printOf(text);
    expect(performance.now() - start).toBeLessThan(1500);
  }
});
