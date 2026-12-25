import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { convertOne } from './job';
import { createRun } from './run';

const ID = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const installed = process.platform !== 'win32' && spawnSync('sh', ['-c', 'command -v soffice && command -v pdftocairo']).status === 0;

let queue: string;
beforeEach(() => {
  queue = mkdtempSync(join(tmpdir(), 'tp-real-'));
  for (const dir of ['in', 'busy', 'out', 'work']) mkdirSync(join(queue, dir));
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(queue, { recursive: true, force: true });
});

const out = (...name: string[]) => join(queue, 'out', ID, ...name);
const result = () => JSON.parse(readFileSync(out('result.json'), 'utf8'));
const text = () => readFileSync(out('text.txt'), 'utf8');
async function convert(ext: string, content: string | Buffer) {
  const path = join(queue, 'busy', `${ID}.${ext}`);
  writeFileSync(path, content);
  await convertOne({ id: ID, ext, path }, queue, createRun(new AbortController().signal));
  expect(readdirSync(join(queue, 'work'))).toEqual([]);
  expect(readdirSync(join(queue, 'out'))).toEqual([ID]);
}

interface Entry { name: string; mode?: number; data?: Buffer; packed?: Buffer; crc?: number; claims?: number }
/** Adds entries to an archive that no ordinary program would write: any mode, any bytes for a name, any size claimed. */
function withEntries(zip: Buffer, entries: Entry[]): Buffer {
  const end = zip.length - 22;
  const at = zip.readUInt32LE(end + 16);
  const local = [zip.subarray(0, at)];
  const central = [zip.subarray(at, end)];
  let offset = at;
  for (const { name, mode = 0o100644, data = Buffer.alloc(0), packed = deflateRawSync(data), crc = crc32(data), claims = data.length } of entries) {
    const fields = Buffer.alloc(26);
    fields.writeUInt16LE(20, 0);
    fields.writeUInt16LE(8, 4); // deflate
    fields.writeUInt32LE(crc, 10);
    fields.writeUInt32LE(packed.length, 14);
    fields.writeUInt32LE(claims, 18);
    fields.writeUInt16LE(name.length, 22);
    const attributes = Buffer.alloc(14);
    attributes.writeUInt32LE((mode << 16) >>> 0, 6);
    attributes.writeUInt32LE(offset, 10);
    const parts = [Buffer.from('PK\x03\x04'), fields, Buffer.from(name, 'latin1'), packed];
    local.push(...parts);
    central.push(Buffer.from('PK\x01\x02'), Buffer.from([20, 3]), fields, attributes, Buffer.from(name, 'latin1')); // 3: made on Unix
    offset += parts.reduce((sum, part) => sum + part.length, 0);
  }
  const directory = Buffer.concat(central);
  const tail = Buffer.from(zip.subarray(end));
  const count = zip.readUInt16LE(end + 10) + entries.length;
  tail.writeUInt16LE(count, 8);
  tail.writeUInt16LE(count, 10);
  tail.writeUInt32LE(directory.length, 12);
  tail.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, tail]);
}

/** A PDF of empty pages. */
function emptyPdf(pages: number): string {
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    `<</Type/Pages/Count ${pages}/Kids[${Array.from({ length: pages }, (_, i) => `${i + 3} 0 R`).join(' ')}]>>`,
    ...Array<string>(pages).fill('<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>'),
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return `${pdf}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${pdf.length}\n%%EOF`;
}

describe.skipIf(!installed)('with the real tools (runs only where soffice and pdftocairo are installed)', { timeout: 60_000 }, () => {
  test.each([
    ['syllabus.pdf', 2, 'MARI 118: Tides and Shallow Seas', '2026-09-18T16:30:00.000Z'],
    ['syllabus.docx', 2, 'MARI 118: Tides and Shallow Seas', '2026-09-18T16:30:00.000Z'],
    ['deck.pptx', 4, 'Reading a Tide Table', '2026-10-05T17:05:00.000Z'],
    ['deck.ppt', 4, 'Reading a Tide Table', null],
  ])('%s', async (name, pages, words, modifiedAt) => {
    await convert(name.split('.')[1]!, readFileSync(fixture(name)));
    expect(result()).toEqual({ ok: true, pages, modifiedAt });
    expect(text().startsWith(words)).toBe(true);
    const images = ['p-0001.jpg', 'p-0002.jpg', 'p-0003.jpg', 'p-0004.jpg'].slice(0, pages);
    expect(readdirSync(out()).sort()).toEqual([...images, 'result.json', 's-001.jpg', 'text.txt']);
    for (const image of [...images, 's-001.jpg']) expect(readFileSync(out(image)).subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
  });

  test('locked.pdf needs a password', async () => {
    await convert('pdf', readFileSync(fixture('locked.pdf')));
    expect(result()).toEqual({ ok: false, reason: 'locked' });
  });

  test('a PDF that only forbids copying and printing is converted', async () => {
    const options = {
      RestrictPermissions: { type: 'boolean', value: 'true' },
      PermissionPassword: { type: 'string', value: 'x' },
      EnableCopyingOfContent: { type: 'boolean', value: 'false' },
      Printing: { type: 'long', value: '0' },
    };
    const made = await createRun(new AbortController().signal)(
      'soffice',
      [`-env:UserInstallation=file://${queue}/profile`, '--headless', '--convert-to', `pdf:writer_pdf_Export:${JSON.stringify(options)}`, '--outdir', queue, fixture('syllabus.docx')],
      { timeoutMs: 30_000, cwd: queue },
    );
    expect(made.code).toBe(0);
    await convert('pdf', readFileSync(join(queue, 'syllabus.pdf')));
    expect(result()).toMatchObject({ ok: true, pages: 2 });
  });

  test('thirteen pages', async () => {
    await convert('pdf', emptyPdf(13));
    expect(result()).toEqual({ ok: true, pages: 13, modifiedAt: null });
    const names = readdirSync(out());
    expect(names.filter((n) => n.startsWith('p-'))).toHaveLength(13);
    expect(names).toEqual(expect.arrayContaining(['p-0001.jpg', 'p-0013.jpg', 's-001.jpg', 's-002.jpg']));
  });

  test('over 400 pages', async () => {
    await convert('pdf', emptyPdf(401));
    expect(result()).toEqual({ ok: false, reason: 'too_many_pages' });
  });

  test('not a document at all', async () => {
    for (const ext of ['pdf', 'docx']) {
      await convert(ext, 'just some text');
      expect(result()).toEqual({ ok: false, reason: 'broken' });
    }
  });

  test('links and closed directories in an archive do no harm', async () => {
    const secret = join(queue, 'secret.png');
    writeFileSync(secret, 'secret');
    const hostile: Entry[] = [
      { name: 'word/media/image9.png', mode: 0o120777, data: Buffer.from(secret) },
      { name: 'word/closed/', mode: 0o040000 },
      { name: 'word/closed/a.xml', mode: 0o100000, data: Buffer.from('<a/>') },
      { name: 'word/media/\xff.png', data: Buffer.from('not a picture') },
      { name: '../../climbs.xml', data: Buffer.from('<a/>') },
    ];
    const docx = readFileSync(fixture('syllabus.docx'));
    await convert('docx', withEntries(docx, hostile));
    expect(result()).toMatchObject({ ok: true, pages: 2 });
    expect(readFileSync(secret, 'utf8')).toBe('secret');
    expect(readdirSync(queue).sort()).toEqual(['busy', 'in', 'out', 'secret.png', 'work']);

    // The same, but unzip gives up on it: the closed directory is still there when the job is cleared away.
    const clash: Entry[] = [{ name: 'x', mode: 0o120777, data: Buffer.from('/etc') }, { name: 'x/y', data: Buffer.from('y') }];
    await convert('docx', withEntries(docx, [...hostile, ...clash]));
    expect(result()).toEqual({ ok: false, reason: 'broken' });
  });

  test('an archive that holds far more than it claims', async () => {
    const zeros = Buffer.alloc(200_000_000);
    const bomb = { packed: deflateRawSync(zeros), crc: crc32(zeros), claims: 10 };
    const entries = Array.from({ length: 11 }, (_, i) => ({ name: `word/media/${i}.bin`, ...bomb }));
    await convert('docx', withEntries(readFileSync(fixture('syllabus.docx')), entries));
    expect(result()).toEqual({ ok: false, reason: 'too_heavy' });
  });

  test('a document cannot pull in another file of the machine', async () => {
    const secret = join(queue, 'secret.txt');
    writeFileSync(secret, 'the text of somebody else');
    const ns = 'urn:oasis:names:tc:opendocument:xmlns';
    await convert('doc', `<?xml version="1.0"?><office:document xmlns:office="${ns}:office:1.0" xmlns:text="${ns}:text:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.text"><office:body><office:text><text:p>Before</text:p><text:section text:name="s"><text:section-source xlink:href="file://${secret}" text:filter-name="Text"/><text:p>nothing</text:p></text:section></office:text></office:body></office:document>`);
    expect(result().ok).toBe(true);
    expect(text()).toContain('Before');
    expect(text()).not.toContain('somebody else');
  });

  test('the process: a stop in the middle of a file puts it back, and the next start converts it', async () => {
    const start = () => spawn(process.execPath, ['--import', 'tsx', fileURLToPath(new URL('./main.ts', import.meta.url))], {
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
      env: { PATH: process.env.PATH, TP_GALLERY_QUEUE: queue },
      stdio: 'ignore',
    });
    copyFileSync(fixture('deck.pptx'), join(queue, 'in', `${ID}.pptx`));
    const first = start();
    await vi.waitFor(() => expect(existsSync(join(queue, 'work', ID, 'profile'))).toBe(true), 15_000); // LibreOffice is at work
    first.kill('SIGTERM');
    expect(await once(first, 'exit')).toEqual([0, null]);
    expect(readdirSync(join(queue, 'in'))).toEqual([`${ID}.pptx`]);
    for (const dir of ['busy', 'out', 'work']) expect(readdirSync(join(queue, dir))).toEqual([]);
    expect(spawnSync('pgrep', ['-f', queue]).status).toBe(1); // no tool is left running

    const second = start();
    await vi.waitFor(() => expect(result()).toMatchObject({ ok: true, pages: 4 }), 30_000);
    await vi.waitFor(() => expect(readdirSync(join(queue, 'busy'))).toEqual([]));
    second.kill('SIGTERM');
    expect(await once(second, 'exit')).toEqual([0, null]);
  });
});
