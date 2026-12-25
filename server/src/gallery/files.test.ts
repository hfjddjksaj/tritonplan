import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { extensionOf, galleryFiles } from './files';

const ID = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tp-gallery-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const write = (path: string) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, 'x');
};

describe('galleryFiles', () => {
  test('keeps everything of a file under its id', () => {
    const files = galleryFiles(dir);
    expect(files.original(ID, 'pdf')).toBe(join(dir, ID, 'original.pdf'));
    expect(files.pagesDir(ID)).toBe(join(dir, ID, 'pages'));
    expect(files.page(ID, 7)).toBe(join(dir, ID, 'pages', 'p-0007.jpg'));
    expect(files.sheetsDir(ID)).toBe(join(dir, ID, 'sheets'));
  });

  test.each(['', '..', '../x', `${ID}/..`, ID.toUpperCase(), 'abc'])('refuses the id %j', (id) => {
    const files = galleryFiles(dir);
    for (const use of [
      () => files.original(id, 'pdf'),
      () => files.page(id, 1),
      () => files.pagesDir(id),
      () => files.sheetsDir(id),
      () => files.drop(id, 'all'),
    ]) {
      expect(use).toThrow();
    }
  });

  test.each(['', 'exe', 'PDF', 'pdf/../../x'])('refuses the extension %j', (ext) => {
    expect(() => galleryFiles(dir).original(ID, ext)).toThrow();
  });

  test('drops the original and keeps the pages, or drops all of it', () => {
    const files = galleryFiles(dir);
    write(files.original(ID, 'docx'));
    write(files.page(ID, 1));
    files.drop(ID, 'original');
    expect(existsSync(files.original(ID, 'docx'))).toBe(false);
    expect(existsSync(files.page(ID, 1))).toBe(true);
    files.drop(ID, 'all');
    expect(existsSync(join(dir, ID))).toBe(false);
  });

  test('dropping what is not there is quiet', () => {
    const files = galleryFiles(dir);
    expect(() => files.drop(ID, 'original')).not.toThrow();
    expect(() => files.drop(ID, 'all')).not.toThrow();
  });
});

test.each([
  ['Syllabus.pdf', 'pdf'],
  ['CHEM 114A week 1.PPTX', 'pptx'],
  ['a.b.doc', 'doc'],
  ['notes.key', null],
  ['macros.pptm', null],
  ['pdf', null],
  ['x.pdf.exe', null],
  ['x.pdf/', null],
  ['', null],
])('the extension of %j is %j', (name, ext) => {
  expect(extensionOf(name)).toBe(ext);
});
