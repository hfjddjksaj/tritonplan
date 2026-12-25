import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';
import { convertOne, Failed, Stopped, type Run } from './job';

const ID = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const LIMITS = ['-limit', 'memory', '256MiB', '-limit', 'map', '256MiB', '-limit', 'disk', '1GiB'];

type Ended = Awaited<ReturnType<Run>>;
type Tool = (args: string[], o: { timeoutMs: number; cwd: string }) => Partial<Ended> | void | Promise<Partial<Ended> | void>;

let queue: string;
const work = () => join(queue, 'work', ID);
const out = (...name: string[]) => join(queue, 'out', ID, ...name);
const result = () => JSON.parse(readFileSync(out('result.json'), 'utf8'));

let log: MockInstance<typeof console.log>;
beforeEach(() => {
  queue = mkdtempSync(join(tmpdir(), 'tp-convert-'));
  for (const dir of ['busy', 'out', 'work']) mkdirSync(join(queue, dir));
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  log.mockRestore();
  rmSync(queue, { recursive: true, force: true });
});

const put = (path: string, content: string | Buffer) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
};

/** What the archive of a small deck unpacks to. */
const DECK: Record<string, string | Buffer> = {
  '[Content_Types].xml': '<Types/>',
  'docProps/core.xml':
    '<cp:coreProperties><dcterms:modified xsi:type="dcterms:W3CDTF">2026-09-20T17:05:00Z</dcterms:modified></cp:coreProperties>',
  'ppt/slides/slide1.xml': '<p:sld/>',
};

/** The tools as they behave when all goes well: each leaves the files the real one leaves. */
function tools({ pages = 2, tree = DECK as Record<string, string | Buffer> } = {}) {
  return {
    'unzip -l': () => ({ stdout: `Archive:  x\n  Length      Date    Time    Name\n---------                     -------\n    44588                     22 files\n` }),
    sh: ([, script]) => ({ stdout: script!.includes('-Z1') ? '31\n' : '44588\n' }), // directories in the names, bytes in the files
    unzip: (args) => {
      const dir = args[args.indexOf('-d') + 1]!;
      for (const [name, content] of Object.entries(tree)) put(join(dir, name), content);
    },
    mogrify: (args) => put(join(args[args.indexOf('-path') + 1]!, basename(args.at(-1)!).replace('[0]', '')), 'shrunk'),
    zip: (args, { cwd }) => put(args.at(-2)!, JSON.stringify(readdirSync(cwd, { recursive: true }))),
    soffice: (args) => put(join(args[args.indexOf('--outdir') + 1]!, `${ID}.pdf`), '%PDF-1.7'),
    pdfinfo: () => ({ stdout: `Title:           x\nPages:           ${pages}\nEncrypted:       no\n` }),
    pdftocairo: (args) => {
      const width = String(pages).length;
      for (let n = 1; n <= pages; n++) put(`${args.at(-1)}-${String(n).padStart(width, '0')}.jpg`, `page ${n}`);
    },
    pdftotext: (args) => put(args.at(-1)!, 'MARI 118'),
    montage: (args) => put(args.at(-1)!, 'sheet'),
  } satisfies Record<string, Tool>;
}

/** A `run` made of those tools. `over` replaces some of them; `calls` tells what was run, in order. */
function fake(over: Record<string, Tool> = {}, standard: Record<string, Tool> = tools()) {
  const calls: { cmd: string; args: string[]; timeoutMs: number; cwd: string }[] = [];
  const all = { ...standard, ...over };
  const run: Run = async (cmd, args, o) => {
    calls.push({ cmd, args, ...o });
    const tool = all[`${cmd} ${args[0]}`] ?? all[cmd];
    if (!tool) throw new Error(`No such tool: ${cmd}`);
    return { code: 0, signal: null, stdout: '', stderr: '', ...(await tool(args, o)) };
  };
  return { run, calls, ran: () => calls.map((c) => c.cmd) };
}

const input = (ext: string) => {
  const path = join(queue, 'busy', `${ID}.${ext}`);
  writeFileSync(path, 'the upload');
  return { id: ID, ext, path };
};
const convert = (ext: string, run: Run) => convertOne(input(ext), queue, run);

describe('the steps', () => {
  test('a deck is unpacked, its pictures shrunk, packed again and only then given to LibreOffice', async () => {
    const tree = { ...DECK, 'ppt/media/image1.jpeg': JPEG, 'ppt/media/image2.bin': PNG, 'ppt/media/clip.mp4': 'film', 'docProps/thumbnail.jpeg': JPEG };
    let packed: Record<string, string> = {};
    const { run, calls, ran } = fake({
      zip: (args, { cwd }) => {
        packed = Object.fromEntries(['image1.jpeg', 'image2.bin', 'clip.mp4'].map((n) => [n, readFileSync(join(cwd, 'ppt/media', n), 'utf8')]));
        put(args.at(-2)!, 'zip');
      },
    }, tools({ tree }));
    await convert('pptx', run);

    expect(ran()).toEqual(['unzip', 'sh', 'sh', 'unzip', 'mogrify', 'mogrify', 'zip', 'soffice', 'pdfinfo', 'pdftocairo', 'pdftotext', 'montage']);
    expect(calls[0]!.args).toEqual(['-l', join(queue, 'busy', `${ID}.pptx`)]);
    expect(packed).toEqual({ 'image1.jpeg': 'shrunk', 'image2.bin': 'shrunk', 'clip.mp4': 'film' });
    const [, , , , mogrify, , zip, soffice] = calls;
    expect(mogrify!.args).toEqual([...LIMITS, '-path', expect.any(String), '-resize', '1600x1600>', expect.any(String)]);
    expect(zip!.args).toEqual(['-0', '-q', '-r', join(work(), `${ID}.pptx`), '.']);
    expect(soffice!.args).toEqual([
      `-env:UserInstallation=${pathToFileURL(join(work(), 'profile')).href}`,
      '--headless', '--convert-to', 'pdf', '--outdir', work(), join(work(), `${ID}.pptx`),
    ]);
    expect(result()).toEqual({ ok: true, pages: 2, modifiedAt: '2026-09-20T17:05:00.000Z' });
  });

  test.each(['pptx', 'docx'])('what a .%s unpacked to is gone as soon as it is packed again: together they can take 4 GB', async (ext) => {
    const standard = tools();
    const there: [string, boolean][] = [];
    const look = (name: 'zip' | 'soffice'): Tool => (args, o) => {
      there.push([name, existsSync(join(work(), 'tree'))]);
      (standard[name] as Tool)(args, o);
    };
    const { run } = fake({ zip: look('zip'), soffice: look('soffice') });
    await convert(ext, run);
    expect(there).toEqual([['zip', true], ['soffice', false]]);
    expect(result()).toEqual({ ok: true, pages: 2, modifiedAt: '2026-09-20T17:05:00.000Z' });
  });

  test('a picture lies on the disk once when the deck is packed, not beside the one it was shrunk to', async () => {
    const standard = tools({ tree: { ...DECK, 'ppt/media/image1.jpeg': JPEG, 'ppt/media/image2.png': PNG } });
    let beside: string[] = [];
    const { run } = fake({
      zip: (args, o) => {
        beside = readdirSync(work(), { recursive: true }).map(String).filter((path) => !path.startsWith('tree'));
        standard.zip(args, o);
      },
    }, standard);
    await convert('pptx', run);
    expect(beside).toEqual(['shrunk']); // the directory, which is empty by now
  });

  test('a PDF goes to poppler as it came', async () => {
    const { run, calls, ran } = fake();
    await convert('pdf', run);
    expect(ran()).toEqual(['pdfinfo', 'pdftocairo', 'pdftotext', 'montage']);
    const pdf = join(queue, 'busy', `${ID}.pdf`);
    expect(calls[1]!.args).toEqual(['-jpeg', '-jpegopt', 'quality=82', '-scale-to', '2000', pdf, join(work(), 'p')]);
    expect(calls[2]!.args.at(-2)).toBe(pdf);
  });

  test.each(['doc', 'ppt'])('an old .%s goes straight to LibreOffice', async (ext) => {
    const { run, calls, ran } = fake();
    await convert(ext, run);
    expect(ran()).toEqual(['soffice', 'pdfinfo', 'pdftocairo', 'pdftotext', 'montage']);
    expect(calls[0]!.args.at(-1)).toBe(join(queue, 'busy', `${ID}.${ext}`));
    expect(result()).toEqual({ ok: true, pages: 2, modifiedAt: null });
  });

  test.each(['ppt', 'pptx'])('LibreOffice starts with a profile that fetches no links and runs no macros (.%s)', async (ext) => {
    let settings = '';
    const standard = tools();
    const { run } = fake({
      soffice: (args) => {
        settings = readFileSync(join(work(), 'profile', 'user', 'registrymodifications.xcu'), 'utf8');
        standard.soffice(args);
      },
    });
    await convert(ext, run);
    for (const name of ['BlockUntrustedRefererLinks', 'DisableMacrosExecution']) {
      expect(settings).toContain(`<prop oor:name="${name}" oor:op="fuse"><value>true</value></prop>`);
    }
  });

  test('page files get four digits, and every twelve pages a contact sheet', async () => {
    const { run, calls } = fake({}, tools({ pages: 25 }));
    await convert('pdf', run);
    const pages = Array.from({ length: 25 }, (_, i) => `p-${String(i + 1).padStart(4, '0')}.jpg`);
    expect(readdirSync(out()).sort()).toEqual([...pages, 'result.json', 's-001.jpg', 's-002.jpg', 's-003.jpg', 'text.txt']);
    expect(readFileSync(out('p-0013.jpg'), 'utf8')).toBe('page 13');
    const sheets = calls.filter((c) => c.cmd === 'montage');
    expect(sheets.map((c) => c.args.filter((a) => /p-\d+\.jpg$/.test(a)).length)).toEqual([12, 12, 1]);
    for (const { args } of sheets) {
      expect(args.slice(0, 11)).toEqual([...LIMITS, '-define', 'jpeg:size=768x768']);
      expect(args.slice(-9, -1)).toEqual(['-tile', '4x3', '-geometry', '384x384+4+4', '-quality', '75', '-sampling-factor', '4:2:0']);
    }
  });

  test('pictures are shrunk two at a time, under names of our own', async () => {
    let now = 0;
    let most = 0;
    const names: string[] = [];
    const tree = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`ppt/media/fd%d[${i}].jpeg`, JPEG]));
    const standard = tools({ tree });
    const { run } = fake({
      mogrify: async (args) => {
        most = Math.max(most, ++now);
        await new Promise((r) => setTimeout(r, 5));
        now--;
        names.push(args.at(-1)!);
        standard.mogrify(args);
      },
    }, standard);
    await convert('pptx', run);
    expect(most).toBe(2);
    expect(names).toHaveLength(7);
    for (const name of names) expect(basename(name)).toMatch(/^\d+\.jpg\[0\]$/);
  });

  /** Converts a deck of the given parts and returns those that are in it when it is packed again. */
  const packed = async (tree: Record<string, string | Buffer>, over: Record<string, Tool> = {}) => {
    const found: Record<string, string> = {};
    const { run, calls } = fake({
      ...over,
      zip: (args, { cwd }) => {
        for (const name of Object.keys(tree)) if (existsSync(join(cwd, name))) found[name] = readFileSync(join(cwd, name), 'latin1');
        put(args.at(-2)!, 'zip');
      },
    }, tools({ tree }));
    await convert('pptx', run);
    expect(result().ok).toBe(true);
    return { found, calls };
  };

  test('of a GIF and a TIFF the first picture is shrunk, in the format they had', async () => {
    const tree = {
      'ppt/media/a.gif': 'GIF89a and many frames',
      'ppt/media/b.GIF': 'GIF87a',
      'ppt/media/c.tif': 'II*\0 little',
      'ppt/media/d.tiff': 'MM\0* big',
      'ppt/media/e.tiff': 'MM\0+ over 4 GB',
      'ppt/media/f.png': 'GIF89a by another name',
    };
    const { found, calls } = await packed(tree);
    expect(Object.values(found)).toEqual(Array(6).fill('shrunk'));
    const read = calls.filter((c) => c.cmd === 'mogrify').map((c) => basename(c.args.at(-1)!));
    expect(read.map((name) => name.replace(/^\d+/, '')).sort()).toEqual([...Array(3).fill('.gif[0]'), ...Array(3).fill('.tiff[0]')]);
  });

  test('sound and video never reach LibreOffice, whatever they are called and wherever they are', async () => {
    const mp3 = Buffer.from([0xff, 0xfb, 0x90, 0x64, 1, 2, 3]);
    const transport = Buffer.alloc(188 * 3, 'x');
    for (const at of [0, 188, 376]) transport[at] = 0x47;
    const stamped = Buffer.alloc(192 * 3, 'x'); // as cameras write it: a time before each packet
    for (const at of [4, 196, 388]) stamped[at] = 0x47;
    const gone = {
      'ppt/media/a.mp4': '\0\0\0\x18ftypmp42',
      'ppt/media/a.mov': '\0\0\0\x14ftypqt  ',
      'ppt/media/a.m4a': '\0\0\0\x20ftypM4A ',
      'ppt/media/b.mov': '\0\0\x0b\x18moov\0\0\0lmvhd',
      'ppt/media/c.mov': Buffer.from('0d72a1f06d646174', 'hex'), // mdat
      'ppt/media/d.mov': '\0\0\0\x08wide\0\0\0\0mdat',
      'ppt/media/a.avi': 'RIFF\0\0\0\0AVI LIST',
      'ppt/media/a.wav': 'RIFF\0\0\0\0WAVEfmt ',
      'ppt/media/a.wmv': Buffer.from('3026b2758e66cf11a6d900aa0062ce6c', 'hex'),
      'ppt/media/a.mp3': mp3,
      'ppt/media/b.mp3': 'ID3\x03\0\0\0\0\0\0',
      'ppt/media/a.webm': Buffer.from('1a45dfa3010000', 'hex'),
      'ppt/media/a.mpg': Buffer.from('000001ba44', 'hex'),
      'ppt/media/b.mpg': Buffer.from('000001b314', 'hex'),
      'ppt/media/a.ts': transport,
      'ppt/media/a.m2ts': stamped,
      'ppt/media/a.aac': Buffer.from('fff15080043ffc', 'hex'),
      'ppt/media/b.aac': Buffer.from('fff94c80', 'hex'),
      'ppt/media/a.flac': 'fLaC\0\0\0\x22',
      'ppt/media/a.mid': 'MThd\0\0\0\x06',
      'ppt/media/a.au': '.snd\0\0\0\x18',
      'ppt/media/a.flv': 'FLV\x01\x05',
      'ppt/media/picture.jpeg': mp3,
      'elsewhere/a.xml': '\0\0\0\x18ftypisom',
    };
    const kept = {
      'ppt/presentation.xml': '<?xml version="1.0"?><p:presentation/>',
      'ppt/media/a.heic': '\0\0\0\x18ftypheic',
      'ppt/media/a.avif': '\0\0\0\x1cftypavif',
      'ppt/media/a.webp': 'RIFF\0\0\0\0WEBPVP8 ',
      'ppt/media/a.emf': Buffer.from('010000006c0000002b0100007a00000020454d46', 'hex'),
      'ppt/media/a.gif': `GIF89a${'G'.repeat(600)}`,
      'ppt/media/a.jpeg': JPEG,
      'ppt/embeddings/a.bin': Buffer.from('d0cf11e0a1b11ae1', 'hex'),
      'ppt/embeddings/note.txt': 'The free lunch',
      'ppt/embeddings/utf16.txt': Buffer.from('\ufefftext', 'utf16le'),
      'ppt/embeddings/b.bin': Buffer.from('fff1f480', 'hex'), // no such sampling rate
      'ppt/embeddings/midi.txt': 'MTheory. FLV and fLaC',
      'ppt/embeddings/packets.txt': 'xxxxG'.padEnd(196, 'x') + 'G'.repeat(100),
    };
    const { found } = await packed({ ...gone, ...kept });
    expect(Object.keys(found)).toEqual(Object.keys(kept));
  });

  test('a picture that does not shrink stays as it is', async () => {
    let kept: Buffer | undefined;
    const { run } = fake({
      mogrify: (args) => {
        // Where the smaller one is looked for, or this proves nothing.
        put(join(args[args.indexOf('-path') + 1]!, basename(args.at(-1)!).replace('[0]', '')), 'half of a pict');
        return { code: null, signal: 'SIGKILL' };
      },
      zip: (args, { cwd }) => {
        kept = readFileSync(join(cwd, 'word/media/image1.jpeg'));
        put(args.at(-2)!, 'zip');
      },
    }, tools({ tree: { ...DECK, 'word/media/image1.jpeg': JPEG } }));
    await convert('docx', run);
    expect(kept).toEqual(JPEG);
    expect(result().ok).toBe(true);
  });

  test.skipIf(process.platform === 'win32')('a link in the archive is neither followed nor packed again (Windows needs a right to make links)', async () => {
    const secret = join(queue, 'secret.jpg');
    writeFileSync(secret, JPEG);
    mkdirSync(join(queue, 'secrets/media'), { recursive: true });
    writeFileSync(join(queue, 'secrets/media/other.jpg'), JPEG);
    let packed: string[] = [];
    const standard = tools();
    const { run, ran } = fake({
      unzip: (args) => {
        standard.unzip(args);
        const dir = args.at(-1)!;
        mkdirSync(join(dir, 'ppt/media'));
        symlinkSync(secret, join(dir, 'ppt/media/image1.jpg'));
        symlinkSync(join(queue, 'secrets'), join(dir, 'word'));
      },
      zip: (args, { cwd }) => {
        packed = readdirSync(cwd, { recursive: true }) as string[];
        put(args.at(-2)!, 'zip');
      },
    });
    await convert('pptx', run);
    expect(ran()).not.toContain('mogrify');
    expect(packed.sort()).toEqual(['[Content_Types].xml', 'docProps', 'docProps/core.xml', 'ppt', 'ppt/media', 'ppt/slides', 'ppt/slides/slide1.xml']);
    expect(readFileSync(secret)).toEqual(JPEG);
    expect(existsSync(join(queue, 'secrets/media/other.jpg'))).toBe(true);
  });
});

describe('a file that cannot be shown', () => {
  const refused = async (ext: string, reason: string, over: Record<string, Tool>, standard?: Record<string, Tool>) => {
    const { run, ran } = fake(over, standard);
    await convert(ext, run);
    expect(result()).toEqual({ ok: false, reason });
    expect(readdirSync(out())).toEqual(['result.json']);
    expect(existsSync(work())).toBe(false);
    return ran();
  };
  const listing = (bytes: number, files: number) => () => ({ stdout: `Archive:  x\n---------                     -------\n ${bytes}                     ${files} files\n` });

  test('too much to unpack, by its own account', async () => {
    expect(await refused('pptx', 'too_heavy', { 'unzip -l': listing(2_000_000_001, 9) })).toEqual(['unzip']);
    expect(await refused('docx', 'too_heavy', { 'unzip -l': listing(100, 5001) })).toEqual(['unzip']);
  });

  const counted = (directories: number, bytes: number): Tool => ([, script]) => ({ stdout: `${script!.includes('-Z1') ? directories : bytes}\n` });

  test('more in it than it says is found out before anything reaches the disk', async () => {
    expect(await refused('pptx', 'too_heavy', { sh: counted(31, 2_000_000_001) })).toEqual(['unzip', 'sh', 'sh']);
  });

  test('names that make more than 20000 directories are found out before that, too', async () => {
    expect(await refused('docx', 'too_heavy', { sh: counted(20_001, 9) })).toEqual(['unzip', 'sh']);
    const { run } = fake({ sh: counted(20_000, 9) });
    await convert('docx', run);
    expect(result().ok).toBe(true);
  });

  test('not an archive', async () => {
    expect(await refused('docx', 'broken', { 'unzip -l': () => ({ code: 9 }) })).toEqual(['unzip']);
    expect(await refused('docx', 'broken', { unzip: () => ({ code: 3 }) })).toEqual(['unzip', 'sh', 'sh', 'unzip']);
    await refused('docx', 'broken', { unzip: () => ({ code: null, signal: 'SIGSEGV' }) });
    await refused('docx', 'broken', { sh: () => ({ code: 1 }) });
  });

  test('LibreOffice killed for memory, seen as a signal or through its wrapper', async () => {
    await refused('ppt', 'too_heavy', { soffice: () => ({ code: null, signal: 'SIGKILL' }) });
    await refused('ppt', 'too_heavy', { soffice: () => ({ code: 137 }) });
  });

  test('no PDF', async () => {
    expect(await refused('ppt', 'broken', { soffice: () => ({}) })).toEqual(['soffice']);
  });

  test('a password to open it', async () => {
    const stderr = 'Command Line Error: Incorrect password\n';
    expect(await refused('pdf', 'locked', { pdfinfo: () => ({ code: 1, stderr }) })).toEqual(['pdfinfo']);
    expect(await refused('pdf', 'broken', { pdfinfo: () => ({ code: 1, stderr: 'Syntax Error' }) })).toEqual(['pdfinfo']);
  });

  test('over 400 pages, whatever the title of the file says', async () => {
    expect(await refused('pdf', 'too_many_pages', {}, tools({ pages: 401 }))).toEqual(['pdfinfo']);
    const stdout = 'Title:           x\nPages:           3\nProducer:        y\nPages:           401\nEncrypted:       no\n';
    await refused('pdf', 'too_many_pages', { pdfinfo: () => ({ stdout }) });
  });

  test('no pages, or fewer images than pages', async () => {
    await refused('pdf', 'broken', {}, tools({ pages: 0 }));
    await refused('pdf', 'broken', { pdfinfo: () => ({ stdout: 'Pages:           3\n' }) });
    await refused('pdf', 'broken', { pdftocairo: () => ({ code: 1 }) });
  });

  test('a tool that cannot be started', async () => {
    await refused('pdf', 'broken', { pdfinfo: () => Promise.reject(Object.assign(new Error('spawn pdfinfo ENOENT'), { code: 'ENOENT' })) });
    expect(log).toHaveBeenLastCalledWith(expect.stringContaining('ENOENT'));
  });

  test('ten minutes are for all steps together', async () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    const standard = tools();
    const slow = Object.fromEntries(
      Object.entries(standard).map(([name, tool]) => [name, (...call: Parameters<Tool>) => {
        vi.advanceTimersByTime(4 * 60_000);
        return (tool as Tool)(...call);
      }]),
    );
    const { run, calls } = fake(slow);
    await convert('ppt', run);
    expect(calls.map((c) => [c.cmd, c.timeoutMs / 60_000])).toEqual([['soffice', 10], ['pdfinfo', 6], ['pdftocairo', 2]]);
    expect(result()).toEqual({ ok: false, reason: 'too_slow' });
  });

  describe('while the unpacked files are gone through, between two tools,', () => {
    const wide = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`ppt/${i}/a.xml`, '<a/>']));

    test('the time limit counts', async () => {
      let minutes = 0;
      const now = vi.spyOn(performance, 'now').mockImplementation(() => (minutes += 0.1) * 60_000);
      try {
        expect(await refused('pptx', 'too_slow', {}, tools({ tree: wide }))).toEqual(['unzip', 'sh', 'sh', 'unzip']);
      } finally {
        now.mockRestore();
      }
    });

    test('a stop counts', async () => {
      let looks = 0;
      const stop = { get aborted() { return ++looks > 50; } } as AbortSignal;
      const { run, ran } = fake({}, tools({ tree: wide }));
      await expect(convertOne(input('pptx'), queue, run, stop)).rejects.toThrow(Stopped);
      expect(ran()).toEqual(['unzip', 'sh', 'sh', 'unzip']);
      expect(readdirSync(join(queue, 'work'))).toEqual([]);
    });

    test.each([
      ['for recordings', 0],
      ['for pictures', 1],
    ])('a stop counts while their starts are read %s', async (_, passes) => {
      const files = 200;
      const tree = Object.fromEntries(Array.from({ length: files }, (_, i) => [`ppt/media/${i}.jpg`, JPEG]));
      const handle = await open(import.meta.filename);
      const read = vi.spyOn(Object.getPrototypeOf(handle) as typeof handle, 'read');
      await handle.close();
      // Asked before each of the four tools, of each file and directory, and of each file again in every pass.
      let looks = 0;
      const stop = { get aborted() { return ++looks > 4 + files + 2 + passes * files + 10; } } as AbortSignal;
      const { run } = fake({}, tools({ tree }));
      try {
        await expect(convertOne(input('pptx'), queue, run, stop)).rejects.toThrow(Stopped);
        expect(read.mock.calls.length).toBeLessThanOrEqual(passes * files + 10);
      } finally {
        read.mockRestore();
      }
    });
  });

  test('a step cut off by the time limit', async () => {
    await refused('pdf', 'too_slow', { pdftocairo: () => Promise.reject(new Failed('too_slow')) });
    await refused('pdf', 'too_slow', { montage: () => Promise.reject(new Failed('too_slow')) });
  });
});

describe('a document inside the document (altChunk) does not reach LibreOffice', () => {
  const packed = async (tree: Record<string, string | Buffer>) => {
    const found: Record<string, Buffer> = {};
    const { run } = fake({
      zip: (args, { cwd }) => {
        for (const name of Object.keys(tree)) if (existsSync(join(cwd, name))) found[name] = readFileSync(join(cwd, name));
        put(args.at(-2)!, 'zip');
      },
    }, tools({ tree }));
    await convert('docx', run);
    expect(result().ok).toBe(true);
    return found;
  };
  const OURS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

  test('its element loses its name, under any prefix', async () => {
    const part = (name: string) => `<w:p/><${name} r:id="c1"/><w:${name}><w:${name}Pr/></w:${name}></${name}>`;
    const before = part('altChunk');
    const found = await packed({ 'word/document.xml': before, 'word/media/cover.jpg': before }); // any part can be the document
    expect(found['word/document.xml']!.toString()).toBe(OURS + part('altChunX'));
    expect(found['word/media/cover.jpg']!.toString()).toBe(OURS + part('altChunX'));
  });

  test.each([0, 1, 2, 3])('wherever it is in a long part, and the text around it stays (moved by %d)', async (by) => {
    const long = `${'x'.repeat(by)}<w:t>潮汐 é 🌊🌊🌊 altChunk, see /altChunk</w:t><w:altChunk/>`.repeat(60_000);
    const found = await packed({ 'word/document.xml': `<a>${long}</a>` });
    expect(found['word/document.xml']!.toString() === `${OURS}<a>${long.replaceAll('<w:altChunk/>', '<w:altChunX/>')}</a>`).toBe(true);
  });

  test('every XML part starts with a declaration of ours, whatever it had', async () => {
    const heads = {
      none: '',
      word: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      bare: `<?xml version='1.0'?>`,
      lxml: `<?xml version='1.0' encoding='ASCII'?>`,
      elementTree: `<?xml version='1.0' encoding='us-ascii'?>`,
      mark: '\ufeff<?xml version="1.0" encoding="utf-8" ?>',
    };
    const found = await packed(Object.fromEntries(Object.entries(heads).map(([name, head]) => [`word/${name}.xml`, `${head}<a>é</a>`])));
    expect(Object.keys(found)).toHaveLength(6);
    for (const [name, part] of Object.entries(found)) expect([name, part.toString()]).toEqual([name, `${OURS}<a>é</a>`]);
  });

  test('blanks and byte-order marks before the first tag do not make it something else than XML', async () => {
    const heads = ['\r\n\t ', ' '.repeat(5000), '\ufeff\ufeff', '\ufeff'.repeat(2000)];
    const found = await packed(Object.fromEntries(heads.map((head, i) => [`word/${i}.xml`, `${head}<altChunk/>`])));
    expect(Object.keys(found)).toHaveLength(4);
    for (const part of Object.values(found)) {
      expect(part.toString().startsWith(OURS)).toBe(true);
      expect(part.toString().endsWith('<altChunX/>')).toBe(true);
    }
  });

  test('a part in another encoding, or in one that is not what it says, is left out', async () => {
    const declared = (encoding: string) => `<?xml version="1.0" encoding="${encoding}" standalone="yes"?>\r\n<a/>`;
    const utf16 = Buffer.from(`\ufeff${declared('utf-16')}`, 'utf16le');
    const found = await packed({
      'word/a.xml': declared('UTF-8'),
      'word/utf7.xml': declared('UTF-7'),
      'word/latin1.xml': declared('ISO-8859-1'),
      'word/le.xml': utf16,
      'word/be.xml': Buffer.from(utf16).swap16(),
      'word/unmarked.xml': Buffer.from('<a/>', 'utf16le'),
      'word/far.xml': `<?xml version="1.0" ${' '.repeat(5000)}encoding="UTF-7"?><a/>`,
      'word/odd.xml': `<?xml version="encoding='utf-8'" encoding="UTF-7"?><a/>`,
      'word/open.xml': '<?xml version="1.0"',
      'word/ebcdic.xml': Buffer.from('4c6fa7949340', 'hex'), // <?xml
      'word/bytes.xml': Buffer.from('<a>\xe9</a>', 'latin1'),
      'word/late.xml': Buffer.concat([Buffer.from(`<a>${'é'.repeat(1_000_000)}`), Buffer.from([0xc3])]), // ends inside a letter
    });
    expect(Object.keys(found)).toEqual(['word/a.xml']);
  });

  test('what is not XML stays as it is', async () => {
    const tree = { 'word/embeddings/a.bin': Buffer.from('d0cf11e0a1b11ae1003c616c744368756e6b3e', 'hex'), 'word/media/a.wdp': '\0\0\0 other<altChunk>', 'word/empty.bin': '' };
    expect(await packed(tree)).toEqual(Object.fromEntries(Object.entries(tree).map(([name, content]) => [name, Buffer.from(content)])));
  });
});

describe('what the pages can do without', () => {
  test('text: it is empty when pdftotext refuses', async () => {
    const { run } = fake({
      pdftotext: (args) => {
        put(args.at(-1)!, 'half');
        return { code: 3, stderr: 'Copying of text from this document is not allowed.' };
      },
    });
    await convert('pdf', run);
    expect(result().ok).toBe(true);
    expect(readFileSync(out('text.txt'), 'utf8')).toBe('');
  });

  test('a contact sheet: it is missing when montage fails', async () => {
    const { run } = fake({
      montage: (args) => {
        put(args.at(-1)!, 'half');
        return args.at(-1)!.endsWith('s-001.jpg') ? { code: 1 } : {};
      },
    }, tools({ pages: 13 }));
    await convert('pdf', run);
    expect(result()).toMatchObject({ ok: true, pages: 13 });
    expect(readdirSync(out()).filter((n) => n.startsWith('s-'))).toEqual(['s-002.jpg']);
  });
});

describe('modifiedAt', () => {
  const ofPdf = async (line: string) => {
    await convert('pdf', fake({ pdfinfo: () => ({ stdout: `${line}\nPages:           2\n` }) }).run);
    return result().modifiedAt;
  };
  const ofDeck = async (tree: Record<string, string>) => {
    await convert('pptx', fake({}, tools({ tree: { 'ppt/presentation.xml': '<p/>', ...tree } })).run);
    return result().modifiedAt;
  };
  const core = (when: string) => ({ 'docProps/core.xml': `<a><dcterms:modified xsi:type="dcterms:W3CDTF">${when}</dcterms:modified></a>` });

  test('of a PDF is its ModDate, as pdfinfo writes it', async () => {
    expect(await ofPdf('ModDate:         2026-09-18T09:30:00-07')).toBe('2026-09-18T16:30:00.000Z');
    expect(await ofPdf('ModDate:         2026-09-18T09:30:00+05:30')).toBe('2026-09-18T04:00:00.000Z');
    expect(await ofPdf('ModDate:         2026-09-18T09:30:00Z')).toBe('2026-09-18T09:30:00.000Z');
  });

  test('is null when it is missing, unreadable or in the future', async () => {
    expect(await ofPdf('CreationDate:    2026-09-18T09:30:00Z')).toBeNull();
    expect(await ofPdf('ModDate:         last week')).toBeNull();
    expect(await ofPdf('ModDate:         2026-13-45T09:30:00Z')).toBeNull();
    expect(await ofPdf('ModDate:         2999-01-01T00:00:00Z')).toBeNull();
    expect(await ofDeck({})).toBeNull();
    expect(await ofDeck(core('5'))).toBeNull();
    expect(await ofDeck(core('2999-01-01T00:00:00Z'))).toBeNull();
  });

  test('of a deck never comes from the PDF made of it', async () => {
    const { run } = fake({ pdfinfo: () => ({ stdout: 'ModDate:         2026-09-18T09:30:00Z\nPages:           2\n' }) }, tools({ tree: { 'ppt/a.xml': '' } }));
    await convert('pptx', run);
    expect(result().modifiedAt).toBeNull();
  });
});

describe('the result', () => {
  test('appears whole: nothing is under its name until all of it is there', async () => {
    const seen: string[][] = [];
    const standard: Record<string, Tool> = tools();
    const watching = Object.fromEntries(
      Object.entries(standard).map(([name, tool]) => [name, async (...call: Parameters<Tool>) => {
        const ended = await tool(...call);
        seen.push(readdirSync(join(queue, 'out')));
        return ended;
      }]),
    );
    await convert('pptx', fake(watching).run);
    expect(seen).toHaveLength(10);
    for (const names of seen) expect(names).toEqual([`.${ID}.tmp`]);
    expect(readdirSync(join(queue, 'out'))).toEqual([ID]);
    expect(readdirSync(join(queue, 'work'))).toEqual([]);
  });

  test('replaces the one of a file that was queued twice', async () => {
    await convert('pdf', fake({}, tools({ pages: 13 })).run);
    await convert('pdf', fake({ pdftotext: () => ({ code: 1 }) }).run);
    expect(readdirSync(out()).sort()).toEqual(['p-0001.jpg', 'p-0002.jpg', 'result.json', 's-001.jpg', 'text.txt']);
    expect(result().pages).toBe(2);
    expect(readdirSync(join(queue, 'work'))).toEqual([]);
  });

  test('does not exist for a job that is stopped, and nothing of the job stays', async () => {
    const { run } = fake({ pdftocairo: (args) => {
      put(`${args.at(-1)}-1.jpg`, 'page');
      throw new Stopped();
    } });
    await expect(convert('pdf', run)).rejects.toThrow(Stopped);
    expect(readdirSync(join(queue, 'out'))).toEqual([]);
    expect(readdirSync(join(queue, 'work'))).toEqual([]);
  });

  test('leaves what a crash left behind for the same file out of it', async () => {
    put(join(queue, 'out', `.${ID}.tmp`, 'p-0099.jpg'), 'old');
    put(join(work(), 'p-3.jpg'), 'old');
    await convert('pdf', fake().run);
    expect(readdirSync(out()).sort()).toEqual(['p-0001.jpg', 'p-0002.jpg', 'result.json', 's-001.jpg', 'text.txt']);
  });

  test.skipIf(process.platform === 'win32')('can be read and taken by the server, another user of the same group (POSIX modes)', async () => {
    await convert('pdf', fake().run);
    expect(statSync(out()).mode & 0o7777).toBe(0o2770);
    for (const name of readdirSync(out())) expect(lstatSync(out(name)).mode & 0o777).toBe(0o660);
  });

  test('is logged in one line, without anything the file says', async () => {
    await convert('pdf', fake().run);
    await convert('pdf', fake({}, tools({ pages: 401 })).run);
    expect(log.mock.calls.map(([line]) => line)).toEqual([
      expect.stringMatching(new RegExp(`^${ID} pdf ok \\d+s$`)),
      expect.stringMatching(new RegExp(`^${ID} pdf too_many_pages \\d+s$`)),
    ]);
  });
});
