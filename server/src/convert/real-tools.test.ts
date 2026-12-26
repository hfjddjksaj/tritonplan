import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createUser } from '../auth/users';
import { importFinished } from '../gallery/import';
import { getFile, insertFile, setState } from '../gallery/store';
import { testDeps } from '../test-helpers';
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
  return pdfOf([
    '<</Type/Catalog/Pages 2 0 R>>',
    `<</Type/Pages/Count ${pages}/Kids[${Array.from({ length: pages }, (_, i) => `${i + 3} 0 R`).join(' ')}]>>`,
    ...Array<string>(pages).fill('<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>'),
  ]);
}

function pdfOf(objects: string[]): string {
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return `${pdf}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${pdf.length}\n%%EOF`;
}

/** How light a page is, from 0 to 1, in one colour channel. An empty page is 1. */
const light = (page: string, channel: 'r' | 'g' | 'b') =>
  Number(spawnSync('convert', [page, '-format', `%[fx:mean.${channel}]`, 'info:']).stdout);

/** Whether a page shows anything red. Our own text is black on white. */
const showsRed = (page: string) => light(page, 'r') - light(page, 'g') > 0.001;

const OFFICE = 'http://schemas.openxmlformats.org';
/** A .docx with two paragraphs of its own, and between them a chunk: another document for the reader to put there. */
function withChunk(chunk: string | Buffer, { type = `${OFFICE}/officeDocument/2006/relationships/aFChunk`, encode = (xml: string) => Buffer.from(xml) } = {}) {
  const paragraph = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;
  const part = (name: string, xml: string) => ({ name, data: Buffer.from(`<?xml version="1.0"?>${xml}`) });
  const relationship = (id: string, ofType: string, target: string) => `<Relationships xmlns="${OFFICE}/package/2006/relationships"><Relationship Id="${id}" Type="${ofType}" Target="${target}"/></Relationships>`;
  const nothing = Buffer.concat([Buffer.from('PK\x05\x06'), Buffer.alloc(18)]);
  return withEntries(nothing, [
    part('[Content_Types].xml', `<Types xmlns="${OFFICE}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
    part('_rels/.rels', relationship('d1', `${OFFICE}/officeDocument/2006/relationships/officeDocument`, 'word/document.xml')),
    { name: 'word/document.xml', data: encode(`<?xml version="1.0"?><w:document xmlns:w="${OFFICE}/wordprocessingml/2006/main" xmlns:r="${OFFICE}/officeDocument/2006/relationships"><w:body>${paragraph('Before')}<w:altChunk r:id="c1"/>${paragraph('After')}</w:body></w:document>`) },
    part('word/_rels/document.xml.rels', relationship('c1', type, 'chunk.bin')),
    { name: 'word/chunk.bin', data: Buffer.from(chunk) },
  ]);
}

/** A deck of one slide with four pictures in a row: the still of a video, the one of a sound, a GIF and a TIFF. */
function withMedia(parts: Record<'red.png' | 'moving.gif' | 'blue.tiff' | 'video.mp4' | 'sound.mp3', Buffer>) {
  const relationships = `${OFFICE}/officeDocument/2006/relationships`;
  const part = (name: string, xml: string) => ({ name, data: Buffer.from(`<?xml version="1.0"?>${xml}`) });
  const links = (...all: [id: string, type: string, target: string][]) =>
    `<Relationships xmlns="${OFFICE}/package/2006/relationships">${all.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.includes(':') ? type : `${relationships}/${type}`}" Target="${target}"/>`).join('')}</Relationships>`;
  const embedded = 'http://schemas.microsoft.com/office/2007/relationships/media';
  const plays = (kind: string, id: string) => `<a:${kind}File r:link="${id}"/><p:extLst><p:ext uri="{DAA4B4D4-6D71-4841-9C94-3DE7FCFB9230}"><p14:media xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" r:embed="${id}e"/></p:ext></p:extLst>`;
  const picture = (n: number, id: string, more = '') => `<p:pic><p:nvPicPr><p:cNvPr id="${n + 2}" name="${id}"/><p:cNvPicPr/><p:nvPr>${more}</p:nvPr></p:nvPicPr><p:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${n * 2_000_000}" y="0"/><a:ext cx="2000000" cy="6858000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
  const types = { rels: 'application/vnd.openxmlformats-package.relationships+xml', png: 'image/png', gif: 'image/gif', tiff: 'image/tiff', mp4: 'video/mp4', mp3: 'audio/mpeg' };
  const presentation = 'application/vnd.openxmlformats-officedocument.presentationml';
  const spaces = `xmlns:p="${OFFICE}/presentationml/2006/main" xmlns:a="${OFFICE}/drawingml/2006/main" xmlns:r="${relationships}"`;
  return withEntries(Buffer.concat([Buffer.from('PK\x05\x06'), Buffer.alloc(18)]), [
    part('[Content_Types].xml', `<Types xmlns="${OFFICE}/package/2006/content-types">${Object.entries(types).map(([ext, type]) => `<Default Extension="${ext}" ContentType="${type}"/>`).join('')}<Override PartName="/ppt/presentation.xml" ContentType="${presentation}.presentation.main+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="${presentation}.slide+xml"/></Types>`),
    part('_rels/.rels', links(['p', 'officeDocument', 'ppt/presentation.xml'])),
    part('ppt/_rels/presentation.xml.rels', links(['s', 'slide', 'slides/slide1.xml'])),
    part('ppt/presentation.xml', `<p:presentation ${spaces}><p:sldIdLst><p:sldId id="256" r:id="s"/></p:sldIdLst><p:sldSz cx="8000000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`),
    part('ppt/slides/_rels/slide1.xml.rels', links(['red', 'image', '../media/red.png'], ['gif', 'image', '../media/moving.gif'], ['tiff', 'image', '../media/blue.tiff'], ['v', 'video', '../media/video.mp4'], ['ve', embedded, '../media/video.mp4'], ['a', 'audio', '../media/sound.mp3'], ['ae', embedded, '../media/sound.mp3'])),
    part('ppt/slides/slide1.xml', `<p:sld ${spaces}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${picture(0, 'red', plays('video', 'v'))}${picture(1, 'red', plays('audio', 'a'))}${picture(2, 'gif')}${picture(3, 'tiff')}</p:spTree></p:cSld></p:sld>`),
    ...Object.entries(parts).map(([name, data]) => ({ name: `ppt/media/${name}`, data })),
  ]);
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

  test('the gallery stores the size of every page as ImageMagick reads it', async () => {
    const deps = testDeps();
    const filesDir = join(queue, 'files');
    deps.config.gallery.filesDir = filesDir;
    deps.config.gallery.queueDir = queue;
    const uploaderId = createUser(deps.db, { email: 'up@ucsd.edu', verified: true }, deps.now()).id;
    const labels = { course: 'MARI 118', quarter: 'FA26', kind: 'slides' as const, instructors: ['Jane Doe'], title: null };
    const id = insertFile(deps.db, { ...labels, ext: 'pptx', bytes: 1000, uploaderId }, deps.now());
    setState(deps.db, id, ['uploading'], 'converting', {}, deps.now());
    mkdirSync(join(filesDir, id), { recursive: true });
    const path = join(queue, 'busy', `${id}.pptx`);
    copyFileSync(fixture('deck.pptx'), path);
    await convertOne({ id, ext: 'pptx', path }, queue, createRun(new AbortController().signal));
    const pages = [1, 2, 3, 4].map((n) => join(queue, 'out', id, `p-000${n}.jpg`));
    const said = spawnSync('identify', ['-format', '%w %h\n', ...pages]).stdout.toString();

    await importFinished(deps);
    const sizes = JSON.parse(getFile(deps.db, id)!.sizes!) as [number, number][];
    expect(sizes.map((size) => size.join(' '))).toEqual(said.trim().split('\n'));
    deps.db.close();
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

  // Needs the packages poppler-data and fonts-urw-base35. Nothing depends on them, so provision.sh has to name them.
  const cjk = (encoding: string) => `Type0/BaseFont/Any/Encoding/${encoding}/DescendantFonts[6 0 R]`;
  test.each([
    ['Chinese', cjk('GBK-EUC-H'), 'GB1', 'bfceb3cc', '课程'],
    ['Traditional Chinese', cjk('ETen-B5-H'), 'CNS1', 'bdd2b57b', '課程'],
    ['Japanese', cjk('90ms-RKSJ-H'), 'Japan1', '8ef68bc6', '授業'],
    ['Korean', cjk('KSCms-UHC-H'), 'Korea1', 'b0adc0c7', '강의'],
    ['a black square', 'Type1/BaseFont/ZapfDingbats', 'None', '6e', '■'],
  ])('%s in a font that a PDF names and does not bring along', async (_, font, ordering, code, words) => {
    const content = `BT /F 90 Tf 10 20 Td <${code}> Tj ET`;
    await convert('pdf', pdfOf([
      '<</Type/Catalog/Pages 2 0 R>>',
      '<</Type/Pages/Count 1/Kids[3 0 R]>>',
      '<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>',
      `<</Length ${content.length}>>stream\n${content}\nendstream`,
      `<</Type/Font/Subtype/${font}>>`,
      `<</Type/Font/Subtype/CIDFontType0/BaseFont/Any/CIDSystemInfo<</Registry(Adobe)/Ordering(${ordering})/Supplement 2>>/DW 1000/FontDescriptor 7 0 R>>`,
      '<</Type/FontDescriptor/FontName/Any/Flags 6/FontBBox[0 -200 1000 900]/ItalicAngle 0/Ascent 800/Descent -200/CapHeight 700/StemV 80>>',
    ]));
    expect(text()).toContain(words);
    expect(light(out('p-0001.jpg'), 'r')).toBeLessThan(0.9); // a missing sign is an empty box, or nothing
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

  test('an archive with names that make too many directories, with either separator', async () => {
    const entries = Array.from({ length: 30 }, (_, i) => ({ name: `${i}${(i % 2 ? '/a' : '\\a').repeat(1000)}` }));
    const started = performance.now();
    await convert('docx', withEntries(readFileSync(fixture('syllabus.docx')), entries));
    expect(result()).toEqual({ ok: false, reason: 'too_heavy' });
    expect(performance.now() - started).toBeLessThan(2000); // it was never unpacked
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

  /** Runs `job` with two links to a red picture, one on a server and one on this disk, and returns what was requested. */
  async function withLinks(job: (http: string, file: string) => Promise<void>): Promise<string[]> {
    const picture = join(queue, 'red.png');
    expect(spawnSync('convert', ['-size', '300x300', 'xc:red', picture]).status).toBe(0);
    const requests: string[] = [];
    const server = createServer((req, res) => {
      requests.push(`${req.method} ${req.url}`);
      res.setHeader('content-type', 'image/png').end(readFileSync(picture));
    });
    await once(server.listen(0, '127.0.0.1'), 'listening');
    try {
      await job(`http://127.0.0.1:${(server.address() as AddressInfo).port}/red.png`, `file://${picture}`);
    } finally {
      server.close();
    }
    return requests;
  }

  test.each(['a server', 'this disk'])('a picture that a document links to on %s is not fetched', async (where) => {
    const requests = await withLinks(async (http, file) => {
      await convert('doc', `<html><body background="${where === 'a server' ? http : file}"><p>Before</p></body></html>`);
    });
    expect(text()).toContain('Before');
    expect({ requests, red: showsRed(out('p-0001.jpg')) }).toEqual({ requests: [], red: false });
  });

  const html = (http: string, file: string) => `<html><head><link rel="stylesheet" href="${http}?css"></head><body><p>Chunk</p><img src="${http}" width="300" height="300"><img src="${file}" width="300" height="300"></body></html>`;
  const rtf = (_: string, file: string) => `{\\rtf1 Chunk {\\field{\\*\\fldinst INCLUDEPICTURE "${file}" \\\\d}{\\fldrslt old}}}`;
  test.each<[string, (http: string, file: string) => Buffer]>([
    ['HTML', (...links) => withChunk(html(...links))],
    ['RTF', (...links) => withChunk(rtf(...links))],
    ['a .docx with HTML in it', (...links) => withChunk(withChunk(html(...links)))],
    ['HTML that is called a picture', (...links) => withChunk(html(...links), { type: `${OFFICE}/officeDocument/2006/relationships/image` })],
    ['HTML with its type in character references', (...links) => withChunk(html(...links), { type: `${OFFICE}/officeDocument/2006/relationships/aFChun&#107;` })],
    ['HTML in strict OOXML', (...links) => withChunk(html(...links), { type: 'http://purl.oclc.org/ooxml/officeDocument/relationships/aFChunk' })],
    ['HTML in a document that declares ASCII, as lxml writes it,', (...links) => withChunk(html(...links), { encode: (xml) => Buffer.from(xml.replace('"1.0"', `"1.0" encoding='ASCII'`)) })],
  ])('a chunk of %s is left out, and the text around it stays', async (_, make) => {
    const requests = await withLinks(async (...links) => convert('docx', make(...links)));
    expect(result()).toMatchObject({ ok: true, pages: 1 });
    expect({ requests, red: showsRed(out('p-0001.jpg')), text: text().split(/\s+/).filter(Boolean) }).toEqual({ requests: [], red: false, text: ['Before', 'After'] });
  });

  // LibreOffice takes an encoding from anywhere in the first line, if that starts with <?xml.
  test.each<[string, string, string?]>([
    ['the declaration', `<?xml version='1.0' encoding='UTF-7'?>`],
    ['a comment', `<?xml version='1.0'?><!-- encoding='UTF-7' -->`],
    ['a comment, far away', `<?xml version='1.0'?><!-- ${'x'.repeat(5000)} encoding='UTF-7' -->`],
    ['a comment after another one', `<?xml version='1.0'\tencoding='UTF-8'?><!-- encoding='UTF-7' -->`],
    ['an attribute', `<?xml version='1.0'?>`, ` xmlns:o="urn:x" o:x=" encoding='UTF-7'"`],
    ['a stylesheet instruction', `<?xml-stylesheet encoding='UTF-7'?>`],
  ])('a chunk cannot hide in UTF-7 that is named in %s', async (_, head, attribute = '') => {
    const encode = (xml: string) => Buffer.from(xml.replace('<?xml version="1.0"?>', head).replace('<w:document', `<w:document${attribute}`).replace('altChunk', '+AGE-ltChunk'));
    const requests = await withLinks(async (...links) => convert('docx', withChunk(html(...links), { encode })));
    expect({ requests, result: result() }).toEqual({ requests: [], result: { ok: false, reason: 'broken' } });
  });

  test('files that LibreOffice wrote look the same as without our changes to them', async () => {
    const soffice = async (to: string, path: string, ...more: string[]) => {
      const ended = await createRun(new AbortController().signal)('soffice', [`-env:UserInstallation=file://${queue}/profile`, '--headless', ...more, '--convert-to', to, '--outdir', queue, path], { timeoutMs: 30_000, cwd: queue });
      expect(ended.code).toBe(0);
    };
    writeFileSync(join(queue, 'new.html'), '<html><head><meta charset="utf-8"></head><body><h1>Señales, 潮汐, 🌊</h1><table border><tr><td>a &lt; b</td><td>é</td></tr></table><ul><li>one</li></ul></body></html>');
    await soffice('docx:MS Word 2007 XML', join(queue, 'new.html'), '--infilter=HTML (StarWriter)');
    await soffice('pptx', fixture('deck.ppt'));
    for (const name of ['syllabus.docx', 'new.docx', 'deck.pptx']) {
      const path = name === 'syllabus.docx' ? fixture(name) : join(queue, name);
      await soffice('pdf', path);
      const pdf = join(queue, name.replace(/\w+$/, 'pdf'));
      await convert(name.split('.')[1]!, readFileSync(path));
      expect({ name, text: text() }).toEqual({ name, text: spawnSync('pdftotext', [pdf, '-']).stdout.toString() });
      expect(spawnSync('pdfinfo', [pdf]).stdout.toString()).toContain(`\nPages:           ${result().pages}\n`);
    }
    expect(text()).toContain('Reading a Tide Table');
  });

  test('a deck with a video, a sound, an animated GIF and a TIFF shows the stills of all four', async () => {
    const drawn = (name: string, ...colours: string[]) => {
      expect(spawnSync('convert', ['-delay', '10', '-size', '2000x2000', ...colours.map((c) => `xc:${c}`), join(queue, name)]).status).toBe(0);
      return readFileSync(join(queue, name));
    };
    await convert('pptx', withMedia({
      'red.png': drawn('red.png', 'red'),
      'moving.gif': drawn('moving.gif', 'lime', 'black', 'black'),
      'blue.tiff': drawn('blue.tiff', 'blue'),
      'video.mp4': Buffer.concat([Buffer.from('\0\0\0\x18ftypmp42\0\0\0\0mp42isom'), Buffer.alloc(100_000, 1)]),
      'sound.mp3': Buffer.concat([Buffer.from('ID3\x03\0\0\0\0\0\0'), Buffer.alloc(100_000, 1)]),
    }));
    expect(result()).toMatchObject({ ok: true, pages: 1 });
    const rgb = (x: number) => `${['r', 'g', 'b'].map((c) => `%[fx:round(p{${x},800}.${c})]`).join('')} `;
    const colours = spawnSync('convert', [out('p-0001.jpg'), '-format', [250, 750, 1250, 1750].map(rgb).join(''), 'info:']);
    expect(colours.stdout.toString()).toBe('100 100 010 001 '); // red, red, green, blue
  });

  test('a chart is drawn: no setting against active content takes it away', async () => {
    const ns = ['office', 'table', 'chart', 'text'].map((n) => `xmlns:${n}="urn:oasis:names:tc:opendocument:xmlns:${n}:1.0"`).join(' ');
    const cell = (n: number) => `<table:table-row><table:table-cell office:value-type="float" office:value="${n}"><text:p>${n}</text:p></table:table-cell></table:table-row>`;
    const chart = `<office:document ${ns} office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.chart"><office:body><office:chart><chart:chart chart:class="chart:bar"><chart:plot-area table:cell-range-address="local-table.A1:.A3"><chart:axis chart:dimension="x"/><chart:axis chart:dimension="y"/><chart:series chart:values-cell-range-address="local-table.A1:.A3" chart:class="chart:bar"/></chart:plot-area><table:table table:name="local-table"><table:table-rows>${cell(3)}${cell(5)}${cell(2)}</table:table-rows></table:table></chart:chart></office:chart></office:body></office:document>`;
    writeFileSync(join(queue, 'chart.fodp'), `<?xml version="1.0"?><office:document ${ns} xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.presentation"><office:body><office:presentation><draw:page draw:name="a"><draw:frame svg:x="2cm" svg:y="2cm" svg:width="20cm" svg:height="12cm"><draw:object>${chart}</draw:object></draw:frame></draw:page></office:presentation></office:body></office:document>`);
    const made = await createRun(new AbortController().signal)(
      'soffice',
      [`-env:UserInstallation=file://${queue}/profile`, '--headless', '--convert-to', 'pptx', '--outdir', queue, join(queue, 'chart.fodp')],
      { timeoutMs: 30_000, cwd: queue },
    );
    expect(made.code).toBe(0);
    await convert('pptx', readFileSync(join(queue, 'chart.pptx')));
    expect(result()).toMatchObject({ ok: true, pages: 1 });
    expect(light(out('p-0001.jpg'), 'r')).toBeLessThan(0.97);
  });

  test('the process: a stop in the middle of a file puts it back, and the next start converts it', async () => {
    const start = () => spawn(process.execPath, ['--import', 'tsx', fileURLToPath(new URL('./main.ts', import.meta.url))], {
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
      env: { PATH: process.env.PATH, TP_GALLERY_QUEUE: queue },
      stdio: 'ignore',
    });
    copyFileSync(fixture('deck.pptx'), join(queue, 'in', `${ID}.pptx`));
    const first = start();
    await vi.waitFor(() => expect(existsSync(join(queue, 'work', ID, 'profile', 'user', 'config'))).toBe(true), 15_000); // made by LibreOffice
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
