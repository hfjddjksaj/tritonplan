import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCEPT, checkFile, readTitle, titleFromName } from './file-check';

const NOT_A_DOCUMENT = "This isn't a PDF, PowerPoint or Word file.";

describe('checkFile', () => {
  it('takes the five suffixes, however they are written', () => {
    expect(ACCEPT).toBe('.pdf,.ppt,.pptx,.doc,.docx');
    for (const name of ['a.PDF', 'a.pptx', 'a.Ppt', 'a.doc', 'a.docx', 'a.b.pdf']) expect(checkFile({ name, size: 10 })).toBeNull();
  });

  it('refuses another suffix, and none', () => {
    for (const name of ['a.zip', 'a', 'pdf', 'a.pdf.exe', 'a.']) expect(checkFile({ name, size: 10 })).toBe(NOT_A_DOCUMENT);
  });

  it('takes 500 MB and not a byte more, and no empty file', () => {
    expect(checkFile({ name: 'a.pdf', size: 500_000_000 })).toBeNull();
    expect(checkFile({ name: 'a.pdf', size: 500_000_001 })).toBe('This file is over 500 MB.');
    expect(checkFile({ name: 'a.pdf', size: 0 })).toBe('This file is empty.');
  });
});

describe('titleFromName', () => {
  it.each([
    ['lec05.pdf', 'Lecture 5'],
    ['Lecture_03-Direction fields.pptx', 'Lecture 3 Direction fields'],
    ['LEC 12.ppt', 'Lecture 12'],
    ['MATH20D_notes.final.pdf', 'MATH20D notes.final'],
    ['lecture.pdf', 'lecture'],
    ['.pdf', ''],
    ['election2.pdf', 'election2'],
    ['lec05a.pdf', 'lec05a'],
    ['  week__2 --  review\t.docx', 'week 2 review'],
  ])('%j → %j', (name, title) => {
    expect(titleFromName(name)).toBe(title);
  });

  it('cuts to 80, not through a character and not ending in a space', () => {
    expect(titleFromName(`${'a'.repeat(200)}.pdf`)).toBe('a'.repeat(80));
    expect(titleFromName(`${'a'.repeat(79)} bcd.pdf`)).toBe('a'.repeat(79));
    expect(titleFromName(`${'a'.repeat(79)}\u{1F600}.pdf`)).toBe('a'.repeat(79));
    // One character to the eye, several to the server: a family joined into one, and a letter with its accent.
    expect(titleFromName(`${'a'.repeat(76)}\u{1F469}\u200D\u{1F467}.pdf`)).toBe('a'.repeat(76));
    expect(titleFromName(`${'a'.repeat(79)}e\u0301.pdf`)).toBe('a'.repeat(79));
    expect(titleFromName(`${'a'.repeat(78)}e\u0301.pdf`)).toBe(`${'a'.repeat(78)}e\u0301`);
  });

  describe('in a browser that cannot tell characters apart (Firefox before 125)', () => {
    afterEach(() => { vi.unstubAllGlobals(); });

    it('cuts all the same, and leaves no half of one', () => {
      vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined });
      expect(titleFromName('lec05.pdf')).toBe('Lecture 5');
      expect(titleFromName(`${'a'.repeat(200)}.pdf`)).toBe('a'.repeat(80));
      expect(titleFromName(`${'a'.repeat(79)}\u{1F600}.pdf`)).toBe('a'.repeat(79));
      expect(titleFromName(`${'a'.repeat(78)}\u{1F600}b.pdf`)).toBe(`${'a'.repeat(78)}\u{1F600}`);
    });
  });
});

it('a title is there to be read, and as long as the server takes', () => {
  expect(readTitle('  Lecture 3:\tMaps\u0007and  more ')).toEqual({ title: 'Lecture 3: Maps and more' });
  for (const typed of ['', '  ', '\u200b', '\u0007']) expect(readTitle(typed)).toEqual({ problem: 'Give each file a title, like Lecture 3.' });
  expect(readTitle('x'.repeat(80))).toEqual({ title: 'x'.repeat(80) });
  expect(readTitle(`${'x'.repeat(81)}`)).toEqual({ problem: 'Titles can be up to 80 characters.' });
});
