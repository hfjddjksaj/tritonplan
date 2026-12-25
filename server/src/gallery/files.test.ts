import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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
    expect(files.sheet(ID, 7)).toBe(join(dir, ID, 'sheets', 's-007.jpg'));
    expect(files.text(ID)).toBe(join(dir, ID, 'text.txt'));
  });

  test.each(['', '..', '../x', `${ID}/..`, ID.toUpperCase(), 'abc'])('refuses the id %j', (id) => {
    const files = galleryFiles(dir);
    for (const use of [
      () => files.original(id, 'pdf'),
      () => files.page(id, 1),
      () => files.pagesDir(id),
      () => files.sheetsDir(id),
      () => files.sheet(id, 1),
      () => files.text(id),
      () => files.drop(id, 'all'),
      () => files.drop(id, 'all but pages'),
    ]) {
      expect(use).toThrow();
    }
  });

  test.each(['', 'exe', 'PDF', 'pdf/../../x'])('refuses the extension %j', (ext) => {
    expect(() => galleryFiles(dir).original(ID, ext)).toThrow();
  });

  test('drops everything but the pages, or all of it', () => {
    const files = galleryFiles(dir);
    for (const path of [files.original(ID, 'docx'), `${files.original(ID, 'docx')}.part`, files.sheet(ID, 1), files.text(ID), files.page(ID, 1)]) write(path);
    files.drop(ID, 'all but pages');
    expect(readdirSync(join(dir, ID))).toEqual(['pages']);
    expect(existsSync(files.page(ID, 1))).toBe(true);
    files.drop(ID, 'all');
    expect(existsSync(join(dir, ID))).toBe(false);
  });

  test.each(['all but pages', 'all'] as const)('drops as much while others get their turn: %s', async (what) => {
    const files = galleryFiles(dir);
    for (const path of [files.original(ID, 'docx'), files.sheet(ID, 1), files.text(ID), files.page(ID, 1)]) write(path);
    await files.dropInTurns(ID, what);
    expect(existsSync(join(dir, ID)) && readdirSync(join(dir, ID))).toEqual(what === 'all' ? false : ['pages']);
    await files.dropInTurns(ID, what);
    await expect(files.dropInTurns('..', what)).rejects.toThrow();
  });

  test('a file has lost its pages when the first one is gone, and nobody can tell while the whole gallery is', () => {
    const files = galleryFiles(join(dir, 'gallery'));
    expect(files.hasLostPages(ID)).toBe(false);
    write(files.page(ID, 1));
    expect(files.hasLostPages(ID)).toBe(false);
    rmSync(files.page(ID, 1));
    expect(files.hasLostPages(ID)).toBe(true);
    rmSync(join(dir, 'gallery', ID), { recursive: true });
    expect(files.hasLostPages(ID)).toBe(true);
    rmSync(join(dir, 'gallery'), { recursive: true });
    writeFileSync(join(dir, 'gallery'), 'in the way');
    expect(files.hasLostPages(ID)).toBe(false);
  });

  test('dropping what is not there is quiet', () => {
    const files = galleryFiles(dir);
    expect(() => files.drop(ID, 'all but pages')).not.toThrow();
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
