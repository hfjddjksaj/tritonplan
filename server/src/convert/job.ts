import { existsSync } from 'node:fs';
import { chmod, mkdir, open, readdir, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GALLERY_LIMITS } from '@triton/shared';

export type FailReason = 'locked' | 'broken' | 'too_many_pages' | 'too_heavy' | 'too_slow';
/** Rejects with Failed('too_slow') at the time limit and with Stopped when the converter is told to stop. */
export type Run = (
  cmd: string,
  args: string[],
  o: { timeoutMs: number; cwd: string },
) => Promise<{ code: number | null; signal: string | null; stdout: string; stderr: string }>;
type Tool = (cmd: string, args: string[], cwd?: string) => ReturnType<Run>;
export interface QueuedFile {
  id: string;
  ext: string;
  path: string;
}
type Result = { ok: true; pages: number; modifiedAt: string | null } | { ok: false; reason: FailReason };

/** The file gets no pages, and this is what its uploader is told. */
export class Failed extends Error {
  constructor(readonly reason: FailReason) {
    super(reason);
  }
}
/** The job was cut short through no fault of the file, which has its turn again at the next start. */
export class Stopped extends Error {}

const BUDGET_MS = 10 * 60_000;
const MAX_UNPACKED_BYTES = 2_000_000_000;
const MAX_ENTRIES = 5000;
const MAX_DIRECTORIES = 20_000;
const PAGES_PER_SHEET = 12;
const PICTURES_AT_ONCE = 2;
/** The pictures that are shrunk, by how they start. Each stays in its format, which the document names. */
const PICTURES = { jpg: /^\xff\xd8\xff/, png: /^\x89PNG\r\n\x1a\n/, gif: /^GIF8[79]a/, tiff: /^(II[*+]\0|MM\0[*+])/ };
/** What does not fit into the first two goes to the disk. Without the last, only the distribution's policy bounds that. */
const MAGICK_LIMITS = ['-limit', 'memory', '256MiB', '-limit', 'map', '256MiB', '-limit', 'disk', '1GiB'];

/**
 * LibreOffice's settings for a document from a stranger: no macro runs, and pictures that HTML links to are not
 * fetched. They do not cover what a chunk links to (cleanXml takes those out), HTML's stylesheets, INCLUDEPICTURE
 * of a file on this disk in RTF, or INCLUDEPICTURE in a binary .doc, for which the server named there is still asked.
 * The main wall is the service this runs in, a unit without network. DisableActiveContent is not here on purpose: it
 * takes the charts out of a document.
 */
const OFFICE_SETTINGS = `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry">
${['BlockUntrustedRefererLinks', 'DisableMacrosExecution']
  .map((name) => `<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="${name}" oor:op="fuse"><value>true</value></prop></item>`)
  .join('\n')}
</oor:items>
`;

/**
 * Turns one file into out/<id>, which holds its pages or the reason why there are none. `run` ends the tools when the
 * converter is stopped; `stop` is for the work done here, between them.
 */
export function convertOne(file: QueuedFile, queueDir: string, run: Run, stop?: AbortSignal): Promise<void> {
  return answer(file, queueDir, (work, out) => convert(file, work, out, run, stop));
}

/** The answer for a file that took the whole converter down with it, unless it had been answered before. */
export function answerCrashed(file: QueuedFile, queueDir: string): Promise<void> {
  if (existsSync(join(queueDir, 'out', file.id))) return remove(join(queueDir, 'work', file.id));
  return answer(file, queueDir, () => Promise.reject(new Failed('too_heavy')));
}

async function answer(
  { id, ext }: QueuedFile,
  queueDir: string,
  job: (work: string, out: string) => Promise<Result>,
): Promise<void> {
  const started = performance.now();
  const work = join(queueDir, 'work', id);
  const out = join(queueDir, 'out', `.${id}.tmp`);
  try {
    await emptyDir(work);
    await emptyDir(out);
    let result: Result;
    let cause = '';
    try {
      result = await job(work, out);
    } catch (e) {
      if (e instanceof Stopped) throw e;
      result = { ok: false, reason: e instanceof Failed ? e.reason : 'broken' };
      // A missing tool or a full disk looks like a broken file to the uploader, but should not to us.
      if (!(e instanceof Failed)) cause = ` (${(e as NodeJS.ErrnoException).code ?? 'error'})`;
      await emptyDir(out);
    }
    await writeFile(join(out, 'result.json'), JSON.stringify(result));
    // The server is another user of the same group: it reads the files and moves them away.
    for (const name of await readdir(out)) await chmod(join(out, name), 0o660);
    await chmod(out, 0o2770);
    const done = join(queueDir, 'out', id);
    await rename(done, join(work, 'replaced')).catch(ignoreMissing);
    await rename(out, done);
    const seconds = Math.round((performance.now() - started) / 1000);
    console.log(`${id} ${ext} ${result.ok ? 'ok' : result.reason}${cause} ${seconds}s`);
  } finally {
    await remove(work);
    await remove(out);
  }
}

async function convert({ id, ext, path }: QueuedFile, work: string, out: string, run: Run, stop?: AbortSignal): Promise<Result> {
  const deadline = performance.now() + BUDGET_MS;
  const timeLeft = () => {
    if (stop?.aborted) throw new Stopped();
    const ms = deadline - performance.now();
    if (ms <= 0) throw new Failed('too_slow');
    return ms;
  };
  const tool: Tool = async (cmd, args, cwd = work) => run(cmd, args, { timeoutMs: timeLeft(), cwd });
  /** A step the file cannot do without. Only the kernel, short of memory, sends SIGKILL; soffice reports it as 137. */
  const step: Tool = async (...call) => {
    const ended = await tool(...call);
    if (ended.signal === 'SIGKILL' || ended.code === 137) throw new Failed('too_heavy');
    return ended;
  };

  let modifiedAt: string | null = null;
  let document = path;
  if (ext === 'docx' || ext === 'pptx') {
    const tree = join(work, 'tree');
    await unpack(path, tree, step);
    const files = await removeRecordings(await tidy(Buffer.from(tree), timeLeft), timeLeft); // before anything in it is opened
    modifiedAt = await modifiedInside(tree);
    await shrinkPictures(files, tree, work, tool, timeLeft);
    await cleanXml(files, work, timeLeft);
    document = join(work, `${id}.${ext}`);
    if ((await step('zip', ['-0', '-q', '-r', document, '.'], tree)).code !== 0) throw new Failed('broken');
    await remove(tree); // the same again, up to 2 GB, on the disk the accounts' database is on
  }

  let pdf = path;
  if (ext !== 'pdf') {
    const profile = join(work, 'profile');
    await mkdir(join(profile, 'user'), { recursive: true });
    await writeFile(join(profile, 'user', 'registrymodifications.xcu'), OFFICE_SETTINGS);
    await step('soffice', [`-env:UserInstallation=${pathToFileURL(profile).href}`, '--headless', '--convert-to', 'pdf', '--outdir', work, document]);
    pdf = join(work, `${id}.pdf`);
    if (!existsSync(pdf)) throw new Failed('broken');
  }

  const info = await step('pdfinfo', ['-isodates', pdf]);
  if (info.code !== 0) throw new Failed(info.stderr.includes('Incorrect password') ? 'locked' : 'broken');
  const pages = Number(lastField(info.stdout, 'Pages'));
  if (!pages) throw new Failed('broken');
  if (pages > GALLERY_LIMITS.maxPages) throw new Failed('too_many_pages');
  if (ext === 'pdf') modifiedAt = pastDate(lastField(info.stdout, 'ModDate'));

  const drawn = await step('pdftocairo', ['-jpeg', '-jpegopt', 'quality=82', '-scale-to', '2000', pdf, join(work, 'p')]);
  if (drawn.code !== 0) throw new Failed('broken');
  const images: string[] = [];
  for (let n = 1; n <= pages; n++) {
    const image = join(out, `p-${String(n).padStart(4, '0')}.jpg`);
    // pdftocairo pads the numbers to the length of the last one. A page it left out makes the rename fail.
    await rename(join(work, `p-${String(n).padStart(String(pages).length, '0')}.jpg`), image);
    images.push(image);
  }

  const text = join(work, 'text.txt');
  if ((await tool('pdftotext', [pdf, text])).code === 0) await rename(text, join(out, 'text.txt'));
  else await writeFile(join(out, 'text.txt'), '');

  for (let i = 0; i < pages; i += PAGES_PER_SHEET) {
    const name = `s-${String(i / PAGES_PER_SHEET + 1).padStart(3, '0')}.jpg`;
    const { code } = await tool('montage', [
      ...MAGICK_LIMITS,
      ...['-define', 'jpeg:size=768x768'], // read the pages at a fraction of their size
      ...images.slice(i, i + PAGES_PER_SHEET),
      ...['-tile', '4x3', '-geometry', '384x384+4+4'],
      ...['-quality', '75', '-sampling-factor', '4:2:0'], // the review sends every sheet in one request
      join(work, name),
    ]);
    if (code === 0) await rename(join(work, name), join(out, name));
  }
  return { ok: true, pages, modifiedAt };
}

/** Unpacks a .docx or .pptx, unless it is too much. */
async function unpack(archive: string, tree: string, step: Tool): Promise<void> {
  const list = await step('unzip', ['-l', archive]);
  const total = /(\d+)\s+(\d+) files?\s*$/.exec(list.stdout);
  if (!total || !unzipped(list.code)) throw new Failed('broken');
  if (Number(total[1]) > MAX_UNPACKED_BYTES || Number(total[2]) > MAX_ENTRIES) throw new Failed('too_heavy');
  // The names say how many directories it makes, thousands with a single one.
  const names = await step('sh', ['-c', `unzip -Z1 "$1" | tr -cd '/\\\\' | head -c "$2" | wc -c`, 'sh', archive, String(MAX_DIRECTORIES + 1)]);
  if (names.code !== 0) throw new Failed('broken');
  if (Number(names.stdout) > MAX_DIRECTORIES) throw new Failed('too_heavy');
  // The sizes are what the archive claims. unzip writes whatever comes out, hundreds of times as much if the
  // archive is made for it, so what comes out is counted before any of it may reach the disk.
  const count = await step('sh', ['-c', 'unzip -p "$1" | head -c "$2" | wc -c', 'sh', archive, String(MAX_UNPACKED_BYTES + 1)]);
  if (count.code !== 0) throw new Failed('broken');
  if (Number(count.stdout) > MAX_UNPACKED_BYTES) throw new Failed('too_heavy');

  if (!unzipped((await step('unzip', ['-q', '-o', archive, '-d', tree])).code)) throw new Failed('broken');
}

/** unzip ends with 1 when it had something to warn about and went on. */
const unzipped = (code: number | null) => code === 0 || code === 1;

/**
 * Removes every link and whatever else is neither a file nor a directory, and opens the rest to us, since an archive
 * sets the modes too. Returns the files. Paths are bytes: a name in an archive need not be UTF-8. `check` throws when
 * it is time to end.
 */
async function tidy(dir: Buffer, check: () => void = () => {}): Promise<Buffer[]> {
  const files: Buffer[] = [];
  await chmod(dir, 0o700);
  for (const entry of await readdir(dir, { withFileTypes: true, encoding: 'buffer' })) {
    check();
    const path = Buffer.concat([dir, Buffer.from('/'), entry.name]);
    if (entry.isDirectory()) files.push(...(await tidy(path, check)));
    else if (entry.isFile()) {
      await chmod(path, 0o600);
      files.push(path);
    } else await unlink(path);
  }
  return files;
}

/**
 * How sound and video files start: MP4 and QuickTime, AVI and WAV, AIFF, Windows Media, MP3, AAC, Matroska, Ogg, FLAC,
 * MIDI, AU, Flash, MPEG.
 */
const RECORDING = new RegExp(
  [
    '[^]{4}(ftyp(?!hei|hev|mif1|msf1|avif|avis)|moov|mdat)', // the exceptions are pictures
    '\\0\\0[^]{2}(wide|free|skip|pnot)',
    'RIFF[^]{4}(AVI |WAVE)',
    'FORM[^]{4}AIF[FC]',
    '\\x30\\x26\\xb2\\x75\\x8e\\x66\\xcf\\x11',
    'ID3|\\xff[\\xe2\\xe3\\xf2-\\xf5\\xfa-\\xfd][\\x10-\\xef]',
    '\\xff[\\xf0\\xf1\\xf8\\xf9][\\0-\\x33\\x40-\\x73\\x80-\\xb3\\xc0-\\xf3]', // with a sampling rate that exists
    '\\x1a\\x45\\xdf\\xa3',
    'OggS|fLaC|MThd|\\.snd|FLV\\x01',
    '\\0\\0\\x01[\\xb3\\xba]',
    'G(?!IF)[^]{187}G[^]{187}G',
    '[^]{4}G[^]{191}G[^]{191}G', // the same with a time before each packet, from a camera or a disc
  ].map((start) => `^(?:${start})`).join('|'),
);

/**
 * Deletes sound and video, and returns the other files. Pages are still: a slide shows the picture kept for it. `check`
 * throws when it is time to end, as in tidy.
 */
async function removeRecordings(files: Buffer[], check: () => void): Promise<Buffer[]> {
  const others: Buffer[] = [];
  for (const path of files) {
    check();
    if (RECORDING.test((await readStart(path, 389)).toString('latin1'))) await unlink(path);
    else others.push(path);
  }
  return others;
}

/** Large photos are what makes LibreOffice run out of memory. */
async function shrinkPictures(files: Buffer[], tree: string, work: string, tool: Tool, check: () => void): Promise<void> {
  const pictures: { path: Buffer; type: string }[] = [];
  for (const path of files) {
    check();
    const inTree = path.subarray(Buffer.byteLength(tree) + 1).toString('latin1');
    const type = /^[^/]+\/media\//.test(inTree) && (await pictureType(path));
    if (type) pictures.push({ path, type });
  }
  const shrunk = join(work, 'shrunk');
  await mkdir(shrunk);

  let next = 0;
  const worker = async () => {
    for (let i = next++; i < pictures.length; i = next++) {
      const { path, type } = pictures[i]!;
      // ImageMagick reads more than a path into a file name, so it never sees one from the archive.
      const original = join(work, `${i}.${type}`);
      const smaller = join(shrunk, `${i}.${type}`);
      await rename(path, original);
      const { code } = await tool('mogrify', [...MAGICK_LIMITS, '-path', shrunk, '-resize', '1600x1600>', `${original}[0]`]); // the first frame
      await rename(code === 0 && existsSync(smaller) ? smaller : original, path);
      await rm(original, { force: true }); // or a deck of pictures lies on the disk three times when it is packed
    }
  };
  // Both are waited for, also when one fails: the directory is removed next.
  const ended = await Promise.allSettled(Array.from({ length: PICTURES_AT_ONCE }, worker));
  for (const e of ended) if (e.status === 'rejected') throw e.reason;
}

/** Word's altChunk where a tag starts or ends, with any prefix. */
const CHUNK = /(<\/?|:)altChunk/g;
const LONGEST_CHUNK = '</altChunk'.length;
/** What an XML part may declare: nothing, or an encoding that UTF-8 includes. */
const DECLARATION =
  /^<\?xml\s+version\s*=\s*["']1\.\d["'](\s+encoding\s*=\s*["'](utf-?8|(us-)?ascii)["'])?(\s+standalone\s*=\s*["'](yes|no)["'])?\s*\?>/i;
const OUR_DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/**
 * Word can keep a whole other document inside a .docx, as a chunk: HTML, RTF or another .docx. LibreOffice opens it in
 * place and fetches what it links to, whatever the settings say. It finds the chunk by the altChunk element alone and
 * takes any type for the relationship, so the element is what has to go: one letter of its name is changed, and
 * LibreOffice skips an element it does not know.
 *
 * That holds only if we and LibreOffice read the same letters, and it takes an encoding from anywhere in the first
 * line. So every XML part gets a first line of ours, and one that is not UTF-8 is left out. Any file of the archive can
 * be the part that holds the text: what counts is how it starts, not its name.
 */
async function cleanXml(files: Buffer[], work: string, check: () => void): Promise<void> {
  const clean = join(work, 'clean.xml');
  for (const path of files) {
    check();
    if (!(await startsLikeXml(path))) continue;
    if (await writeClean(path, clean, check)) await rename(clean, path);
    else await unlink(path);
  }
}

/**
 * Whether LibreOffice could read a file as XML: it starts with a tag, after any blanks and byte-order marks, in any
 * encoding that is known by its first bytes. One that has nothing else at its start counts too.
 */
async function startsLikeXml(path: Buffer): Promise<boolean> {
  const start = (await readStart(path, 1024)).toString('latin1');
  const rest = start.replaceAll('\0', '').replace(/^([\t\n\r ]|\xef\xbb\xbf|\xff\xfe|\xfe\xff)+/, '');
  if (rest.length < 3) return start !== ''; // at most a part of a mark is left
  return rest.startsWith('<') || rest.startsWith('\x4c\x6f\xa7'); // <?x in EBCDIC
}

/** Writes an XML part again, with our first line and without chunks. False when it is not what we can read. */
async function writeClean(from: Buffer, to: string, check: () => void): Promise<boolean> {
  const decoder = new TextDecoder('utf-8', { fatal: true }); // drops a byte-order mark
  const buffer = Buffer.alloc(1 << 20);
  const source = await open(from);
  const target = await open(to, 'w');
  try {
    let text = '';
    for (let first = true, more = true; more; first = false) {
      check();
      const { bytesRead } = await source.read(buffer, 0, buffer.length);
      more = bytesRead > 0;
      try {
        text += decoder.decode(buffer.subarray(0, bytesRead), { stream: more });
      } catch {
        return false;
      }
      if (text.includes('\0')) return false; // UTF-16 without a mark
      if (first) {
        const declaration = DECLARATION.exec(text)?.[0];
        if (!declaration && /^<\?xml\s/.test(text)) return false;
        text = OUR_DECLARATION + text.slice(declaration?.length ?? 0);
      }
      text = text.replace(CHUNK, '$1altChunX');
      // What could be the start of a chunk waits for the rest, and so does half of a surrogate pair.
      let ready = more ? Math.max(0, text.length - LONGEST_CHUNK) : text.length;
      if (/^[\udc00-\udfff]/.test(text.slice(ready, ready + 1))) ready--;
      await target.writeFile(text.slice(0, ready));
      text = text.slice(ready);
    }
    return true;
  } finally {
    await source.close();
    await target.close();
  }
}

async function pictureType(path: Buffer): Promise<string | undefined> {
  const start = (await readStart(path, 8)).toString('latin1');
  return Object.entries(PICTURES).find(([, signature]) => signature.test(start))?.[0];
}

/** When a .docx or .pptx was last saved, from its own properties. */
async function modifiedInside(tree: string): Promise<string | null> {
  const core = await readStart(join(tree, 'docProps', 'core.xml'), 64 * 1024).catch(() => null);
  return pastDate(core && /<dcterms:modified[^>]*>([^<]*)</.exec(core.toString())?.[1]);
}

async function readStart(path: string | Buffer, bytes: number): Promise<Buffer> {
  const file = await open(path);
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(bytes), 0, bytes, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

/** A line of pdfinfo's. The last one counts: a title with a line break can add others before it. */
const lastField = (stdout: string, name: string) =>
  [...stdout.matchAll(new RegExp(`^${name}: +(\\S+)$`, 'gm'))].at(-1)?.[1];

/** pdfinfo leaves the minutes out of a time zone. A time without a zone is taken as UTC. */
function pastDate(s: string | null | undefined): string | null {
  const parts = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?)(?:Z|([+-]\d\d)(:\d\d)?)?$/.exec(s ?? '');
  if (!parts) return null;
  const at = new Date(parts[1]! + (parts[2] ? parts[2] + (parts[3] ?? ':00') : 'Z'));
  return at.getTime() <= Date.now() ? at.toISOString() : null; // NaN is not in the past either
}

async function emptyDir(dir: string): Promise<void> {
  await remove(dir);
  await mkdir(dir);
}

async function remove(dir: string): Promise<void> {
  try {
    await rm(dir, { recursive: true, force: true });
  } catch {
    // unzip was cut short, and left directories nobody may enter.
    await tidy(Buffer.from(dir));
    await rm(dir, { recursive: true, force: true });
  }
}

function ignoreMissing(e: NodeJS.ErrnoException): void {
  if (e.code !== 'ENOENT') throw e;
}
