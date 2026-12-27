import { execFileSync } from 'node:child_process';
import { appendFileSync, chmodSync, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, truncateSync, utimesSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { Readable } from 'node:stream';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { GALLERY_LIMITS, type GalleryPlacement } from '@triton/shared';
import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';
import { createApp, type Deps } from '../app';
import { createSession } from '../auth/sessions';
import { createUser } from '../auth/users';
import { openDb } from '../db/db';
import { galleryDigestMail } from '../mail/templates';
import { jpegBytes, testDeps } from '../test-helpers';
import { openGalleryByAddress } from './access';
import { arrivalsOf } from './arriving';
import { galleryFiles } from './files';
import { knownCourses } from './known-courses';
import * as pipeline from './pipeline';
import { decide, startGallery, sweep, tick } from './pipeline';
import type { Review, ReviewInput, ReviewResult } from './review';
import { getFile, insertFile, listCourses, setPlacement, setState, type GalleryState } from './store';

/** Hears of every call to node:fs/promises before it is made. */
const watch = vi.hoisted(() => ({ fs: (_name: string, _path: string) => {}, rmSync: (_path: string) => {} }));
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>();
  const rmSync: typeof fs.rmSync = (path, options) => {
    watch.rmSync(String(path));
    fs.rmSync(path, options);
  };
  return { ...fs, rmSync };
});
vi.mock('node:fs/promises', async (original) => {
  const fs = await original<Record<string, unknown>>();
  const watched = (name: string, fn: (...args: unknown[]) => unknown) => (...args: unknown[]) => {
    watch.fs(name, String(args[0]));
    return fn(...args);
  };
  return Object.fromEntries(Object.entries(fs).map(([name, it]) => [name, typeof it === 'function' ? watched(name, it as () => unknown) : it]));
});

const start = new Date('2026-01-15T12:00:00.000Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const posixOnly = test.skipIf(process.platform === 'win32');

let dir: string;
let error: MockInstance<typeof console.error>;
let log: MockInstance<typeof console.log>;
let close: (() => void)[];
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tp-pipeline-'));
  close = [];
  error = vi.spyOn(console, 'error').mockImplementation(() => {});
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  watch.fs = () => {};
  watch.rmSync = () => {};
  error.mockRestore();
  log.mockRestore();
  for (const end of close) end(); // Windows does not delete a database that is open
  rmSync(dir, { recursive: true, force: true });
});

const jpeg = (note: string, bytes = 0) => jpegBytes(1700, 2200, Buffer.concat([Buffer.from(note), Buffer.alloc(bytes)]));
/** Each page of a conversion has a size of its own. */
const pageImage = (n: number) => jpegBytes(1000 + n, 2000 + n, `page ${n}`);
const words = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => `w${from + i}`).join(' ');
/** Names its instructor, and neither a course nor a quarter, so there is nothing to ask. */
const TEXT = `Professor Doe ${words(0, 398)}`;
/** Each a decision of its own. */
const advance = (deps: Deps, id: string, by?: 'owner') => decide(deps, (now) => pipeline.advance(deps, id, now, by));
const publish = (deps: Deps, id: string, by?: 'owner') => decide(deps, (now) => pipeline.publish(deps, id, now, by));
const pass = () => vi.fn<Review>(async () => ({ pass: true }));

interface Conversion {
  text?: string | Buffer;
  pages?: number;
  modifiedAt?: string | null;
  /** In place of the usual result.json. */
  result?: string;
  /** Files on top of the usual ones, or null to leave a usual one out. */
  files?: Record<string, Buffer | string | null>;
}

function setup(over: Partial<Deps> = {}) {
  const clock = { t: start };
  const base = testDeps();
  const filesDir = join(dir, 'files');
  const queueDir = join(dir, 'queue');
  const deps = testDeps({
    now: () => clock.t,
    config: { ...base.config, gallery: { ...base.config.gallery, filesDir, queueDir } },
    ...over,
  });
  close.push(() => deps.db.isOpen && deps.db.close());
  for (const made of [filesDir, ...['in', 'busy', 'out'].map((name) => join(queueDir, name))]) mkdirSync(made, { recursive: true });
  const files = galleryFiles(filesDir);
  const uploaderId = createUser(deps.db, { email: 'up@ucsd.edu', verified: true }, start).id;

  /** A file that has arrived and waits for the converter. Each is a second younger than the one before. */
  const arrive = (labels: Partial<GalleryPlacement> = {}, sha256?: string) => {
    clock.t = new Date(clock.t.getTime() + 1000);
    const id = insertFile(
      deps.db,
      { course: 'MATH 20D', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], title: null, ...labels, ext: 'pdf', bytes: 1000, uploaderId },
      clock.t,
    );
    setState(deps.db, id, ['uploading'], 'converting', {}, clock.t);
    deps.db.prepare('INSERT INTO gallery_prints (file_id, sha256) VALUES (?, ?)').run(id, sha256 ?? `sha of ${id}`);
    mkdirSync(join(filesDir, id));
    writeFileSync(files.original(id, 'pdf'), '%PDF-1.7 the original');
    return id;
  };
  /** Writes out/<id> the way the converter does. */
  const converted = (id: string, { text = TEXT, pages = 1, modifiedAt = null, result, files: more = {} }: Conversion = {}) => {
    const out = join(queueDir, 'out', id);
    mkdirSync(out);
    const all: Record<string, Buffer | string | null> = { 'result.json': result ?? JSON.stringify({ ok: true, pages, modifiedAt }), 'text.txt': text };
    for (let n = 1; n <= pages; n++) all[`p-${String(n).padStart(4, '0')}.jpg`] = pageImage(n);
    for (let n = 1; n <= Math.ceil(pages / 12); n++) all[`s-${String(n).padStart(3, '0')}.jpg`] = jpeg(`sheet ${n}`);
    for (const [name, content] of Object.entries({ ...all, ...more })) if (content !== null) writeFileSync(join(out, name), content);
  };
  /** Takes a file from its arrival to wherever it ends. */
  const add = async (conversion: Conversion = {}, labels: Partial<GalleryPlacement> = {}, sha256?: string) => {
    const id = arrive(labels, sha256);
    converted(id, conversion);
    await tick(deps, pass());
    return id;
  };
  const to = (id: string, state: GalleryState, reason: string | null = null) => {
    expect(setState(deps.db, id, [getFile(deps.db, id)!.state], state, { reason }, clock.t)).toBe(true);
  };
  const row = (id: string) => getFile(deps.db, id);
  const outcome = (id: string) => [row(id)?.state, row(id)?.reason];
  const onDisk = (id: string) => (existsSync(join(filesDir, id)) ? readdirSync(join(filesDir, id)).sort() : null);
  const queue = (name: string) => readdirSync(join(queueDir, name)).sort();
  const print = (id: string) => ({ ...deps.db.prepare('SELECT * FROM gallery_prints WHERE file_id = ?').get(id) }) as { sha256: string; words: number; shingles: Uint8Array | null };
  return { deps, clock, files, filesDir, queueDir, uploaderId, arrive, converted, add, to, row, outcome, onDisk, queue, print };
}

describe('a file that is fine', () => {
  test('is shown: its pages are served, and the original, the sheets and the conversion are gone', async () => {
    const { deps, clock, arrive, converted, row, onDisk, queue, print } = setup();
    const id = arrive();
    converted(id, { pages: 14, modifiedAt: '2025-12-01T10:00:00+02:00' });
    const review = vi.fn<Review>(async () => {
      expect(row(id)).toMatchObject({ state: 'checking', pages: 14, doc_modified_at: '2025-12-01T08:00:00.000Z' });
      expect(onDisk(id)).toEqual(['original.pdf', 'pages', 'sheets', 'text.txt']);
      expect(queue('out')).toEqual([]);
      return { pass: true };
    });
    await tick(deps, review);
    expect(review.mock.calls).toEqual([[{ sheets: [jpeg('sheet 1'), jpeg('sheet 2')], pages: 14, text: TEXT, course: 'MATH 20D', kind: 'syllabus', title: null, instructors: ['Jane Doe'] }]]);
    expect(row(id)).toMatchObject({ state: 'shown', reason: null, question: null, pages: 14 });
    expect(onDisk(id)).toEqual(['pages']);
    expect(print(id)).toMatchObject({ sha256: `sha of ${id}`, words: 400 });
    expect(JSON.parse(row(id)!.sizes!)).toEqual(Array.from({ length: 14 }, (_, i) => [1001 + i, 2001 + i]));

    const app = createApp(deps);
    const { id: reader, email } = createUser(deps.db, { email: 'reader@ucsd.edu', verified: true }, clock.t);
    openGalleryByAddress(deps.db, reader);
    const headers = { Cookie: `tp_session=${createSession(deps.db, reader, clock.t)}` };
    const page = await app.request(`/api/gallery/files/${id}/pages/14`, { headers });
    expect([page.status, Buffer.from(await page.arrayBuffer())]).toEqual([200, pageImage(14)]);
    expect(listCourses(deps.db)).toEqual([{ course: 'MATH 20D', syllabi: 1, slides: 0, quarters: ['WI26'] }]);
    expect(error).not.toHaveBeenCalled();
  });

  test('reaches the gallery although its uploader deletes the account on the way', async () => {
    const { deps, uploaderId, arrive, converted, row } = setup();
    const id = arrive();
    await tick(deps, pass());
    deps.db.prepare('DELETE FROM users WHERE id = ?').run(uploaderId);
    converted(id);
    await tick(deps, pass());
    expect(row(id)).toMatchObject({ state: 'shown', uploader_id: null });
  });

  test('a date of its own that is none is left out', async () => {
    const { add, row } = setup();
    expect(row(await add({ modifiedAt: 'yesterday' }))).toMatchObject({ state: 'shown', doc_modified_at: null });
  });
});

describe('a conversion without pages', () => {
  test.each(['locked', 'broken', 'too_many_pages', 'too_heavy', 'too_slow'])('%s: the file fails, and all of it goes but its print', async (reason) => {
    const { add, outcome, onDisk, queue, print } = setup();
    const id = await add({ result: JSON.stringify({ ok: false, reason }) });
    expect(outcome(id)).toEqual(['failed', reason]);
    expect(onDisk(id)).toBeNull();
    expect(queue('out')).toEqual([]);
    expect(print(id).sha256).toBe(`sha of ${id}`);
  });
});

describe('a result the converter would not write (Review Focus 3)', () => {
  const ok = (pages: unknown) => JSON.stringify({ ok: true, pages, modifiedAt: null });
  test.each<[string, Conversion]>([
    ['a page that holds HTML', { files: { 'p-0002.jpg': '<html>' } }],
    ['an empty page', { files: { 'p-0002.jpg': '' } }],
    ['a page over 10 MB', { files: { 'p-0002.jpg': jpeg('', 10_000_000) } }],
    ['a page missing', { files: { 'p-0002.jpg': null } }],
    ['a page under another name', { files: { 'p-0002.jpg': null, '..x.jpg': jpeg('x') } }],
    ['a page without a frame header', { files: { 'p-0002.jpg': Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 2]) } }],
    ['a page 0 pixels wide', { files: { 'p-0002.jpg': jpegBytes(0, 2200) } }],
    ['a page 0 pixels high', { files: { 'p-0002.jpg': jpegBytes(1700, 0) } }],
    ['a sheet that is no picture', { files: { 's-001.jpg': '<html>' } }],
    ['a sheet over 3 MB', { files: { 's-001.jpg': jpeg('', 3_000_000) } }],
    ['no text', { files: { 'text.txt': null } }],
    ['no result.json', { files: { 'result.json': null } }],
    ['a result.json over 10 KB', { result: ok(3) + ' '.repeat(10_000) }],
    ['a result.json that is no JSON', { result: '{"ok":true,' }],
    ['a result.json that says nothing', { result: 'null' }],
    ['no page', { result: ok(0) }],
    ['401 pages', { result: ok(401) }],
    ['half a page', { result: ok(1.5) }],
    ['pages in words', { result: ok('3') }],
    ['a reason of its own', { result: JSON.stringify({ ok: false, reason: '<b>x</b>' }) }],
  ])('%s: broken, and nothing of it is stored', async (_what, conversion) => {
    const { deps, arrive, converted, row, onDisk, queue } = setup();
    const id = arrive();
    converted(id, { pages: 3, ...conversion });
    const review = pass();
    await tick(deps, review);
    expect(row(id)).toMatchObject({ state: 'failed', reason: 'broken', pages: null, question: null });
    expect(onDisk(id)).toBeNull();
    expect(queue('out')).toEqual([]);
    expect(review).not.toHaveBeenCalled();
  });

  test('a page that grows while it is copied is cut off at the limit', async () => {
    const { deps, queueDir, files, arrive, converted, outcome } = setup();
    const id = arrive();
    converted(id, { pages: 3 });
    watch.fs = (name, path) => {
      if (name === 'open' && path === files.page(id, 2)) appendFileSync(join(queueDir, 'out', id, 'p-0002.jpg'), Buffer.alloc(10_000_000));
    };
    await tick(deps, pass());
    expect(outcome(id)).toEqual(['failed', 'broken']);
  });

  test('a file in the place of the directory is broken too', async () => {
    const { deps, queueDir, arrive, outcome, queue } = setup();
    const id = arrive();
    writeFileSync(join(queueDir, 'out', id), 'x');
    await tick(deps, pass());
    expect(outcome(id)).toEqual(['failed', 'broken']);
    expect(queue('out')).toEqual([]);
  });

  posixOnly.each(['p-0002.jpg', 's-001.jpg', 'text.txt', 'result.json'])('%s a link: broken, and what it leads to stays (symlinks)', async (name) => {
    const { deps, queueDir, arrive, converted, outcome, onDisk } = setup();
    const id = arrive();
    const target = join(dir, 'target');
    // What it leads to would pass for the file itself.
    writeFileSync(target, name === 'result.json' ? ok(3) : jpeg('secret'));
    converted(id, { pages: 3, files: { [name]: null } });
    symlinkSync(target, join(queueDir, 'out', id, name));
    await tick(deps, pass());
    expect(outcome(id)).toEqual(['failed', 'broken']);
    expect(onDisk(id)).toBeNull();
    expect(existsSync(target)).toBe(true);
  });

  posixOnly.each(['p-0002.jpg', 'text.txt', 'result.json'])('%s a named pipe: broken, without waiting for a writer (mkfifo)', async (name) => {
    const { deps, queueDir, arrive, converted, outcome, queue } = setup();
    const id = arrive();
    converted(id, { pages: 3, files: { [name]: null } });
    execFileSync('mkfifo', [join(queueDir, 'out', id, name)]);
    watch.fs = (call, path) => void (call === 'open' && expect(path).not.toContain(name));
    await tick(deps, pass());
    expect(error).not.toHaveBeenCalled();
    expect(outcome(id)).toEqual(['failed', 'broken']);
    expect(queue('out')).toEqual([]);
  });

  posixOnly('the directory a link: broken, and what it leads to stays (symlinks)', async () => {
    const { deps, queueDir, arrive, converted, add, outcome, onDisk, queue } = setup();
    const shown = await add();
    const id = arrive();
    converted(id);
    execFileSync('mv', [join(queueDir, 'out', id), join(dir, 'elsewhere')]);
    symlinkSync(join(dir, 'elsewhere'), join(queueDir, 'out', id));
    await tick(deps, pass());
    expect(outcome(id)).toEqual(['failed', 'broken']);
    expect(readdirSync(join(dir, 'elsewhere'))).toHaveLength(4);
    expect(queue('out')).toEqual([]);
    expect(onDisk(shown)).toEqual(['pages']);
  });

  posixOnly.each<[string, (path: string) => void]>([
    ['a link', (path) => symlinkSync(join(dir, 'target'), path)],
    ['a named pipe', (path) => void execFileSync('mkfifo', [path])],
  ])('a page that turns into %s after the look at it is broken as well (symlinks, mkfifo)', async (_what, swap) => {
    const { deps, queueDir, arrive, converted, outcome, onDisk } = setup();
    const id = arrive();
    converted(id, { pages: 3 });
    writeFileSync(join(dir, 'target'), jpeg('secret'));
    let swapped = false;
    watch.fs = (name, path) => {
      if (swapped || name !== 'open' || !path.endsWith('p-0002.jpg')) return;
      swapped = true;
      rmSync(join(queueDir, 'out', id, 'p-0002.jpg'));
      swap(join(queueDir, 'out', id, 'p-0002.jpg'));
    };
    await tick(deps, pass());
    expect(swapped).toBe(true);
    expect(outcome(id)).toEqual(['failed', 'broken']);
    expect(onDisk(id)).toBeNull();
  });

  posixOnly('a result that turns into a link while it is deleted takes nothing along (symlinks)', async () => {
    const { deps, queueDir, converted, queue } = setup();
    const id = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
    converted(id);
    const accounts = join(dir, 'accounts');
    mkdirSync(accounts);
    writeFileSync(join(accounts, 'tritonplan.db'), 'x');
    let lists = 0;
    watch.fs = (name) => {
      // The first list is of out/ itself, the second of what is in the result.
      if (name !== 'opendir' || ++lists !== 2) return;
      renameSync(join(queueDir, 'out', id), join(dir, 'moved'));
      symlinkSync(accounts, join(queueDir, 'out', id));
    };
    await sweep(deps);
    await sweep(deps);
    expect(lists).toBeGreaterThan(1);
    expect(readdirSync(accounts)).toEqual(['tritonplan.db']);
    expect(queue('out')).toEqual([]);
  });

  test('however many names the converter leaves, none of its directories is read whole, and a tick reads only what it waits for', async () => {
    const { deps, queueDir, filesDir, arrive, converted, outcome, queue } = setup();
    for (let n = 0; n < 50; n++) writeFileSync(join(queueDir, 'out', `junk ${n}`), '');
    const id = arrive();
    // Far more than a result has: what a tick does not get to is left to the sweep.
    converted(id, { files: Object.fromEntries(Array.from({ length: 1100 }, (_, n) => [`junk ${n}`, ''])) });
    const listed: [string, string][] = [];
    watch.fs = (name, path) => void (['readdir', 'opendir'].includes(name) && listed.push([name, path]));
    await tick(deps, pass());
    expect(outcome(id)).toEqual(['shown', null]);
    expect(listed).toHaveLength(1);
    expect(listed[0]![0]).toBe('opendir');
    expect(readdirSync(join(queueDir, 'out', id)).length).toBeGreaterThan(50);

    await sweep(deps);
    expect(listed.filter(([name]) => name === 'readdir')).toEqual([['readdir', filesDir]]);
    expect(queue('out')).toHaveLength(50);
    expect(error).not.toHaveBeenCalled();
  });

  test('leftovers that cannot be deleted make one line together', async () => {
    const { deps, queueDir, queue } = setup();
    for (const n of [1, 2, 3]) mkdirSync(join(queueDir, 'out', `1b4e28ba-2fa1-41d2-883f-00000000000${n}`, 'a directory'), { recursive: true });
    await sweep(deps);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0]![0]).toContain('3 ');
    expect(queue('out')).toHaveLength(3);
  });

  posixOnly.each([
    ['link', symlinkSync],
    ['hard link', linkSync],
  ])('a %s put under the name of a copy just before it is made is not written through (symlinks)', async (_what, plant) => {
    const { deps, clock, queueDir, arrive, queue } = setup();
    const name = `${arrive()}.pdf`;
    const accounts = join(dir, 'tritonplan.db');
    writeFileSync(accounts, 'accounts');
    let planted = false;
    watch.fs = (call, path) => {
      if (planted || !['open', 'copyFile'].includes(call) || !(path.endsWith('.part') || call === 'copyFile')) return;
      planted = true;
      plant(accounts, join(queueDir, 'in', `${name}.part`));
    };
    clock.t = new Date(clock.t.getTime() + 2 * MINUTE);
    await tick(deps, pass());
    expect(planted).toBe(true);
    expect(readFileSync(accounts, 'utf8')).toBe('accounts');
    expect(queue('in')).not.toContain(name);

    clock.t = new Date(clock.t.getTime() + 2 * MINUTE);
    await tick(deps, pass());
    expect([readFileSync(accounts, 'utf8'), queue('in')]).toEqual(['accounts', [name]]);
  });

  test.each(['in', 'busy', 'out'])('a link in the place of %s/: the queue is left alone with one line in the log, and the rest goes on', async (name) => {
    const { deps, clock, queueDir, arrive, converted, add, to, outcome, queue } = setup();
    const checking = await add();
    const [lost, finished] = [arrive({ quarter: 'WI25' }), arrive({ quarter: 'SP25' })];
    // What the link leads to looks like a queue as well, with an old leftover and a file that is none of ours.
    const elsewhere = join(dir, 'elsewhere');
    const unknown = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
    for (const made of [unknown, finished, `.${unknown}.tmp`]) {
      mkdirSync(join(elsewhere, made), { recursive: true });
      writeFileSync(join(elsewhere, made, 'result.json'), '{"ok":false,"reason":"locked"}');
      utimesSync(join(elsewhere, made), 1, 1);
    }
    writeFileSync(join(elsewhere, 'tritonplan.db'), 'accounts');
    utimesSync(join(elsewhere, 'tritonplan.db'), 1, 1);
    const before = readdirSync(elsewhere, { recursive: true }).sort();
    if (name !== 'out') converted(finished, { result: '{"ok":false,"reason":"locked"}' });
    rmSync(join(queueDir, name), { recursive: true });
    symlinkSync(elsewhere, join(queueDir, name), 'junction');

    clock.t = new Date(clock.t.getTime() + HOUR);
    mkdirSync(join(dir, 'files', checking, 'sheets'));
    writeFileSync(join(dir, 'files', checking, 'sheets', 's-001.jpg'), jpeg('sheet'));
    writeFileSync(join(dir, 'files', checking, 'text.txt'), TEXT);
    to(checking, 'checking');
    await tick(deps, pass());
    expect(error.mock.calls).toHaveLength(1);
    expect(error.mock.calls[0]![0]).toContain(`${name}/`);
    expect(outcome(checking)).toEqual(['shown', null]);
    await sweep(deps);
    for (let n = 0; n < 5; n++) {
      clock.t = new Date(clock.t.getTime() + 11 * MINUTE);
      await tick(deps, pass());
    }
    expect(error.mock.calls).toHaveLength(1);
    clock.t = new Date(clock.t.getTime() + 5 * MINUTE); // an hour after the first line
    await tick(deps, pass());
    expect(error.mock.calls).toHaveLength(2);

    expect([outcome(lost), outcome(finished)]).toEqual([['converting', null], ['converting', null]]);
    expect(readdirSync(elsewhere, { recursive: true }).sort()).toEqual(before);
    if (name !== 'in') expect(queue('in')).toEqual([]);
    if (name !== 'out') expect(queue('out')).toEqual([finished]);
  });
});

describe('a queue that cannot be used', () => {
  test('is looked at again after a minute, and what has finished is taken in then', async () => {
    const { deps, clock, queueDir, arrive, converted, outcome } = setup();
    const id = arrive();
    const away = join(dir, 'away');
    renameSync(join(queueDir, 'out'), away);
    writeFileSync(join(queueDir, 'out'), 'in the way');
    await tick(deps, pass());
    rmSync(join(queueDir, 'out'));
    renameSync(away, join(queueDir, 'out'));
    converted(id);
    clock.t = new Date(clock.t.getTime() + MINUTE - 1);
    await tick(deps, pass());
    expect(outcome(id)).toEqual(['converting', null]);
    clock.t = new Date(clock.t.getTime() + 1);
    await tick(deps, pass());
    expect(outcome(id)).toEqual(['shown', null]);
    expect(error).toHaveBeenCalledTimes(1);
  });

  posixOnly.each(['in', 'busy', 'out'])('because %s/ is closed to the server: one line an hour, and the reviews go on (POSIX modes)', async (name) => {
    const { deps, clock, queueDir, add, arrive, converted, to, outcome } = setup();
    const id = await add();
    mkdirSync(join(dir, 'files', id, 'sheets'));
    writeFileSync(join(dir, 'files', id, 'sheets', 's-001.jpg'), jpeg('sheet'));
    writeFileSync(join(dir, 'files', id, 'text.txt'), TEXT);
    to(id, 'checking');
    const finished = arrive({ quarter: 'SP25' });
    converted(finished);
    chmodSync(join(queueDir, name), 0);
    try {
      for (let n = 0; n < 3; n++) {
        await tick(deps, pass());
        clock.t = new Date(clock.t.getTime() + 2 * MINUTE);
      }
      expect(outcome(id)).toEqual(['shown', null]);
      expect(outcome(finished)).toEqual(['converting', null]);
      expect(error.mock.calls).toEqual([[expect.stringMatching(new RegExp(`${name}/.*EACCES`))]]);
    } finally {
      chmodSync(join(queueDir, name), 0o700);
    }
    await tick(deps, pass());
    expect(outcome(finished)).toEqual(['shown', null]);
  });
});

describe('room on the disk', () => {
  const FLOOR = GALLERY_LIMITS.minWorkingBytes;
  /** Pages of zeros after the signature, which take no room where the file system can leave holes. */
  const pagesOf = (out: string, count: number, bytes: number) => {
    for (let n = 1; n <= count; n++) truncateSync(join(out, `p-${String(n).padStart(4, '0')}.jpg`), bytes);
  };

  test('pages of 200 MB together are taken, a byte more is too heavy, and that is known before anything is copied', async () => {
    const { deps, queueDir, arrive, converted, outcome, onDisk, queue } = setup();
    const [full, over] = [arrive(), arrive({ quarter: 'WI25' })];
    converted(full, { pages: 20 });
    pagesOf(join(queueDir, 'out', full), 20, 10_000_000);
    await tick(deps, pass());
    expect(outcome(full)).toEqual(['shown', null]);

    converted(over, { pages: 21 });
    pagesOf(join(queueDir, 'out', over), 20, 10_000_000);
    truncateSync(join(queueDir, 'out', over, 'p-0021.jpg'), 1);
    const opened: string[] = [];
    watch.fs = (name, path) => void (name === 'open' && path.endsWith('.jpg') && opened.push(path));
    await tick(deps, pass());
    expect(outcome(over)).toEqual(['failed', 'too_heavy']);
    expect(opened).toEqual([]);
    // The converter has said "ok", and nobody else would know why the file failed.
    expect(error.mock.calls).toEqual([[expect.stringMatching(new RegExp(`^Gallery: ${over} .*200000001 bytes`))]]);
    expect([onDisk(over), queue('out')]).toEqual([null, []]);
  });

  test('pages that grow after they were weighed are too heavy as well', async () => {
    const { deps, queueDir, files, arrive, converted, outcome, onDisk } = setup();
    const id = arrive();
    converted(id, { pages: 21 });
    watch.fs = (name, path) => void (name === 'open' && path === files.page(id, 1) && pagesOf(join(queueDir, 'out', id), 21, 10_000_000));
    await tick(deps, pass());
    expect(outcome(id)).toEqual(['failed', 'too_heavy']);
    expect(onDisk(id)).toBeNull();
    expect(error.mock.calls).toEqual([[expect.stringMatching(new RegExp(`^Gallery: ${id} .*210000000 bytes`))]]);
  });

  test('with less than 4 GB free, results stay in out/ and nothing is queued again, while reviews go on', async () => {
    let free = FLOOR;
    const { deps, clock, arrive, converted, outcome, queue } = setup({ freeBytes: () => free });
    const [checking, finished, lost] = [arrive(), arrive({ quarter: 'WI25' }), arrive({ quarter: 'SP25' })];
    converted(checking);
    let reviews = 0;
    await tick(deps, async () => {
      reviews++;
      free = FLOOR - 1;
      converted(finished);
      clock.t = new Date(clock.t.getTime() + HOUR);
      return { pass: true };
    });
    await tick(deps, pass());
    expect(reviews).toBe(1);
    expect([checking, finished, lost].map((id) => outcome(id)[0])).toEqual(['shown', 'converting', 'converting']);
    expect([queue('out'), queue('in')]).toEqual([[finished], []]);
    expect(error).not.toHaveBeenCalled();
    await sweep(deps);
    expect(error.mock.calls.flat()).toEqual([expect.stringContaining('disk')]);
    expect(queue('out')).toEqual([finished]);

    free = FLOOR + 1000; // the lost one is 1000 bytes
    await tick(deps, pass());
    expect(outcome(finished)).toEqual(['shown', null]);
    expect(queue('in')).toEqual([`${lost}.pdf`]);
  });

  test('the owner is told once an hour from when nothing more is converted', async () => {
    let free = GALLERY_LIMITS.minConvertingBytes;
    const { deps } = setup({ freeBytes: () => free });
    await sweep(deps);
    expect(error).not.toHaveBeenCalled();
    free--;
    await sweep(deps);
    expect(error.mock.calls.flat()).toEqual([expect.stringContaining('disk')]);
  });

  test('it is looked at before each result', async () => {
    let free = FLOOR + 1; // asked for once before them
    const { deps, arrive, converted, outcome } = setup({ freeBytes: () => free-- });
    const [first, second] = [arrive(), arrive({ quarter: 'WI25' })];
    for (const id of [first, second]) converted(id);
    await tick(deps, pass());
    expect([outcome(first)[0], outcome(second)[0]]).toEqual(['shown', 'converting']);
  });
});

describe('the review', () => {
  const REASONS = ['unrelated', 'explicit', 'exam', 'personal', 'unsure', 'unavailable'] as const;
  test.each(REASONS)('%s: held for the owner, with everything it needs to go on', async (reason) => {
    const { deps, arrive, converted, outcome, onDisk } = setup();
    const id = arrive();
    converted(id);
    await tick(deps, async () => ({ pass: false, reason }));
    expect(outcome(id)).toEqual(['held', reason]);
    expect(onDisk(id)).toEqual(['original.pdf', 'pages', 'sheets', 'text.txt']);
    expect(listCourses(deps.db)).toEqual([]);
    advance(deps, id, 'owner');
    expect(outcome(id)).toEqual(['shown', null]);
    expect(onDisk(id)).toEqual(['pages']);
  });

  test('300 a day, by UTC, also across a restart; what comes after waits for the owner without a call', async () => {
    const path = join(dir, 'test.db');
    const { deps, clock, files, arrive, outcome } = setup({ db: openDb(path) });
    const checking = () => {
      const id = arrive();
      setState(deps.db, id, ['converting'], 'checking', { pages: 1 }, clock.t);
      mkdirSync(files.sheetsDir(id));
      writeFileSync(join(files.sheetsDir(id), 's-001.jpg'), jpeg('sheet'));
      writeFileSync(join(dir, 'files', id, 'text.txt'), 'x');
      return id;
    };
    const review = vi.fn<Review>(async () => ({ pass: false, reason: 'unsure' }));
    for (let n = 0; n < 300; n++) checking();
    await tick(deps, review);
    expect(review).toHaveBeenCalledTimes(300);

    deps.db.close();
    deps.db = openDb(path);
    clock.t = new Date('2026-01-15T23:59:50.000Z');
    const late = checking();
    await tick(deps, review);
    expect(review).toHaveBeenCalledTimes(300);
    expect(outcome(late)).toEqual(['held', 'unavailable']);

    clock.t = new Date('2026-01-16T00:00:00.000Z');
    const next = checking();
    await tick(deps, review);
    expect(review).toHaveBeenCalledTimes(301);
    expect(outcome(next)).toEqual(['held', 'unsure']);
  });

  test('one at a time, the oldest first, and a conversion that ends meanwhile does not wait for all of them', async () => {
    const { deps, arrive, converted, row } = setup();
    const [a, b, c, late] = [arrive({ quarter: 'WI25' }), arrive({ quarter: 'SP25' }), arrive({ quarter: 'FA25' }), arrive()];
    for (const id of [c, a, b]) converted(id);
    const seen: string[] = [];
    let running = 0;
    await tick(deps, async () => {
      expect(++running).toBe(1);
      // Told apart by who has left.
      const now = [a, b, c, late].find((id) => row(id)!.state === 'checking')!;
      seen.push(now);
      if (now === a) converted(late);
      if (now === b) expect(row(late)!.state).toBe('checking');
      await nextTurn();
      running--;
      return { pass: true };
    });
    expect(seen).toEqual([a, b, c, late]);
    expect([a, b, c, late].map((id) => row(id)!.state)).toEqual(['shown', 'shown', 'shown', 'shown']);
  });

  test('sheets of more than 12 MB together are not read: unsure, and the log says how much it was', async () => {
    const { deps, arrive, converted, outcome } = setup();
    const id = arrive();
    const heavy = Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`s-00${n}.jpg`, jpeg('', 2_500_000)]));
    converted(id, { pages: 60, files: heavy });
    const review = pass();
    const read: string[] = [];
    watch.fs = (name, path) => void (name === 'readFile' && read.push(path));
    await tick(deps, review);
    expect(review).not.toHaveBeenCalled();
    expect(read).toEqual([]);
    expect(outcome(id)).toEqual(['held', 'unsure']);
    expect(log.mock.calls.flat().join('\n')).toMatch(new RegExp(`${id}.*12500075`));
  });

  test('a sheet missing: unsure without a call, and the pages are kept', async () => {
    const { deps, arrive, converted, outcome, onDisk } = setup();
    const id = arrive();
    converted(id, { pages: 13, files: { 's-002.jpg': null } });
    const review = pass();
    await tick(deps, review);
    expect(review).not.toHaveBeenCalled();
    expect(outcome(id)).toEqual(['held', 'unsure']);
    expect(onDisk(id)).toContain('pages');
    expect(log.mock.calls.flat().join('\n')).toContain(id);
  });

  test('a file the owner took away during its review does not come back', async () => {
    const { deps, arrive, converted, to, outcome } = setup();
    const id = arrive();
    converted(id);
    await tick(deps, async () => {
      to(id, 'hidden');
      return { pass: true };
    });
    expect(outcome(id)).toEqual(['hidden', null]);
  });
});

describe('the question', () => {
  const WINTER_2024 = `Winter 2024 ${TEXT}`;

  test('a document that names another quarter is asked about, after its review', async () => {
    const { deps, arrive, converted, row, onDisk } = setup();
    const id = arrive();
    converted(id, { text: WINTER_2024 });
    await tick(deps, async () => {
      expect(row(id)!.state).toBe('checking');
      return { pass: true };
    });
    expect(row(id)).toMatchObject({ state: 'asking', reason: null });
    expect(JSON.parse(row(id)!.question!)).toEqual({ quarter: { said: 'WI24' } });
    expect(onDisk(id)).toContain('pages');
    expect(listCourses(deps.db)).toEqual([]);
    // Nobody has answered yet.
    advance(deps, id);
    expect(row(id)!.state).toBe('asking');

    setPlacement(deps.db, id, { course: 'MATH 20D', quarter: 'WI24', kind: 'syllabus', instructors: ['Jane Doe'], title: null }, deps.now());
    advance(deps, id);
    expect(row(id)).toMatchObject({ state: 'shown', quarter: 'WI24', question: null });
    expect(onDisk(id)).toEqual(['pages']);
  });

  test('an answer that was stored but not acted on is taken on by the next tick', async () => {
    const { deps, arrive, converted, row } = setup();
    const id = arrive();
    converted(id, { text: WINTER_2024 });
    await tick(deps, pass());
    expect(row(id)!.state).toBe('asking');
    await tick(deps, pass());
    expect(row(id)!.state).toBe('asking');

    // The process ends here, between the two transactions of an answer.
    setPlacement(deps.db, id, { course: 'MATH 20D', quarter: 'WI24', kind: 'syllabus', instructors: ['Jane Doe'], title: null }, deps.now(), 'asking');
    await tick(deps, pass());
    expect(row(id)).toMatchObject({ state: 'shown', quarter: 'WI24' });
  });

  test('confirmed labels are not asked about', async () => {
    const { deps, arrive, converted, row } = setup();
    const id = arrive();
    setPlacement(deps.db, id, { course: 'MATH 20D', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], title: null }, deps.now());
    converted(id, { text: WINTER_2024 });
    await tick(deps, async () => {
      expect(row(id)!.question).toBeNull();
      return { pass: true };
    });
    expect(row(id)!.state).toBe('shown');
  });

  test('a held file is asked about when the owner approves it', async () => {
    const { deps, arrive, converted, row } = setup();
    const id = arrive();
    converted(id, { text: WINTER_2024 });
    await tick(deps, async () => ({ pass: false, reason: 'unsure' }));
    expect(row(id)!.state).toBe('held');
    advance(deps, id, 'owner');
    expect(row(id)).toMatchObject({ state: 'asking', reason: null });
  });

  test('with nobody left to answer, the owner decides instead', async () => {
    const { deps, uploaderId, arrive, converted, row, outcome, onDisk } = setup();
    const id = arrive();
    converted(id, { text: WINTER_2024 });
    deps.db.prepare('DELETE FROM users WHERE id = ?').run(uploaderId);
    await tick(deps, pass());
    expect(outcome(id)).toEqual(['held', 'unsure']);
    expect(onDisk(id)).toContain('pages');
    advance(deps, id, 'owner');
    expect(row(id)).toMatchObject({ state: 'shown', reason: null, question: null, quarter: 'WI26' });
  });

  test('a question whose uploader leaves before the answer goes to the owner too, who has a month from then', async () => {
    const { deps, clock, uploaderId, add, row, outcome } = setup();
    const id = await add({ text: WINTER_2024 });
    const answerable = await add({ text: WINTER_2024 }, { quarter: 'SP25' });
    const other = createUser(deps.db, { email: 'other@ucsd.edu', verified: true }, clock.t).id;
    deps.db.prepare('UPDATE gallery_files SET uploader_id = ? WHERE id = ?').run(other, answerable);
    deps.db.prepare('DELETE FROM users WHERE id = ?').run(uploaderId);
    clock.t = new Date(clock.t.getTime() + 30 * DAY - HOUR);
    await sweep(deps);
    expect([outcome(id), outcome(answerable)]).toEqual([['held', 'unsure'], ['asking', null]]);
    clock.t = new Date(clock.t.getTime() + HOUR);
    await sweep(deps);
    expect([outcome(id), row(answerable)]).toEqual([['held', 'unsure'], null]);
    advance(deps, id, 'owner');
    expect(outcome(id)).toEqual(['shown', null]);
  });

  test('a course is recognised by the subjects in the pools, and by its own', async () => {
    const { deps, uploaderId, add, row } = setup();
    const pool = deps.db.prepare('INSERT INTO pool_courses (user_id, course_id, data, updated_at) VALUES (?, ?, ?, ?)');
    pool.run(uploaderId, 'c', JSON.stringify({ courseCode: 'CSE 100' }), start.toISOString());
    const other = await add({ text: `CSE 12 ROOM 101 ${TEXT}` });
    expect(JSON.parse(row(other)!.question!)).toEqual({ course: { said: 'CSE 12' } });
    const own = await add({ text: `MATH 20E ${TEXT}` });
    expect(JSON.parse(row(own)!.question!)).toEqual({ course: { said: 'MATH 20E' } });
  });
});

describe('near-copies', () => {
  const changedDate = TEXT.replace(' w200 ', ' tuesday ');
  const longer = `${TEXT} ${words(1000, 1060)}`;

  test('a changed date: one is shown, the newer document, with the title and the instructors of both', async () => {
    const { deps, clock, add, row, onDisk, print } = setup();
    const slides = { kind: 'slides' as const };
    const old = await add({ modifiedAt: '2026-01-02T00:00:00.000Z' }, { ...slides, title: 'Lecture 1', instructors: ['Jane Doe', 'Amy Adams'] });
    clock.t = new Date(start.getTime() + DAY);
    const fresh = await add({ text: changedDate, modifiedAt: '2026-01-03T00:00:00.000Z' }, { ...slides, title: 'lec1 final', instructors: ['Leo Porter', 'Jane Doe'] });
    expect(row(old)).toMatchObject({ state: 'merged', merged_into: fresh });
    expect(row(fresh)).toMatchObject({ state: 'shown', title: 'Lecture 1', merged_into: null });
    expect(row(fresh)!.instructors.map((i) => i.name)).toEqual(['Leo Porter', 'Jane Doe', 'Amy Adams']);
    expect(row(fresh)!.created_at > row(old)!.created_at).toBe(true);
    expect([onDisk(old), onDisk(fresh)]).toEqual([null, ['pages']]);
    expect(print(old).shingles).not.toBeNull();
    expect(listCourses(deps.db)).toMatchObject([{ slides: 1 }]);
  });

  test('an older document gives way to the one shown, which keeps its title and gains the instructor', async () => {
    const { add, row, onDisk } = setup();
    const slides = { kind: 'slides' as const };
    const shown = await add({ modifiedAt: '2026-01-03T00:00:00.000Z' }, { ...slides, title: 'Lecture 1' });
    const fresh = await add({ text: changedDate, modifiedAt: '2026-01-02T00:00:00.000Z' }, { ...slides, title: 'x', instructors: ['Jane Doe', 'Leo Porter'] });
    expect(row(shown)).toMatchObject({ state: 'shown', title: 'Lecture 1' });
    expect(row(shown)!.instructors.map((i) => i.name)).toEqual(['Jane Doe', 'Leo Porter']);
    expect(row(fresh)).toMatchObject({ state: 'merged', merged_into: shown });
    expect([onDisk(shown), onDisk(fresh)]).toEqual([['pages'], null]);
  });

  test('five more pages: the longer one is shown, however old', async () => {
    const { add, row } = setup();
    const short = await add({ modifiedAt: '2026-01-03T00:00:00.000Z' });
    const long = await add({ text: longer, pages: 6, modifiedAt: '2020-01-01T00:00:00.000Z' });
    expect(row(short)).toMatchObject({ state: 'merged', merged_into: long });
    expect(row(long)).toMatchObject({ state: 'shown', pages: 6 });
  });

  test.each<[string, Conversion, Partial<GalleryPlacement>]>([
    ['a rewritten section', { text: `Professor Doe ${words(0, 298)} ${words(2000, 2100)}` }, {}],
    ['the same document in another quarter', {}, { quarter: 'WI25' }],
    ['the same document for another course', {}, { course: 'MATH 20E' }],
    ['the same document as slides', {}, { kind: 'slides', title: 'Lecture 1' }],
    ['the same document from another instructor', { text: TEXT.replace('Doe', 'Doe Porter') }, { instructors: ['Leo Porter'] }],
  ])('%s: both are shown', async (_what, conversion, labels) => {
    const { add, outcome } = setup();
    const one = await add();
    const two = await add(conversion, labels);
    expect([outcome(one), outcome(two)]).toEqual([['shown', null], ['shown', null]]);
  });

  test('a scan without text is merged by its bytes alone', async () => {
    const { add, outcome, row } = setup();
    const scan = { text: '\f' };
    const [one, other, same] = [await add(scan, {}, 'a'), await add(scan, {}, 'b'), await add(scan, {}, 'a')];
    expect([outcome(one), outcome(other)]).toEqual([['shown', null], ['shown', null]]);
    expect(row(same)).toMatchObject({ state: 'merged', merged_into: one });
  });

  test('a third near-copy leaves one shown and two merged into it', async () => {
    const { add, row } = setup();
    const first = await add();
    const second = await add({ text: `${TEXT} ${words(1000, 1020)}` });
    const third = await add({ text: `${TEXT} ${words(1000, 1040)}` });
    expect([first, second, third].map((id) => [row(id)!.state, row(id)!.merged_into])).toEqual([
      ['merged', third],
      ['merged', third],
      ['shown', null],
    ]);
  });

  test('several shown files it matches all give way to the best', async () => {
    const { deps, add, row, onDisk } = setup();
    // Two that are not alike enough for each other, and one between them.
    const text = (from: number) => `Doe ${words(from, from + 400)}`;
    const labels = (title: string, name: string) => ({ kind: 'slides' as const, title, instructors: ['Jane Doe', name] });
    const left = await add({ text: text(0) }, labels('Left', 'Amy Adams'));
    const right = await add({ text: text(60), modifiedAt: '2026-01-05T00:00:00.000Z' }, labels('Right', 'Leo Porter'));
    expect([row(left)!.state, row(right)!.state]).toEqual(['shown', 'shown']);
    const middle = await add({ text: text(30) }, labels('Middle', 'Zed Young'));
    expect([left, right, middle].map((id) => [row(id)!.state, row(id)!.merged_into])).toEqual([
      ['merged', right],
      ['shown', null],
      ['merged', right],
    ]);
    expect(row(right)!.title).toBe('Left');
    expect(row(right)!.instructors.map((i) => i.name)).toEqual(['Jane Doe', 'Leo Porter', 'Amy Adams', 'Zed Young']);
    expect([onDisk(left), onDisk(right), onDisk(middle)]).toEqual([null, ['pages'], null]);
    expect(listCourses(deps.db)).toMatchObject([{ slides: 1 }]);
  });

  test('a file the owner moves is compared where it arrives, and never with itself', async () => {
    const { deps, add, row, outcome } = setup();
    const there = await add();
    const moved = await add({ text: longer }, { quarter: 'WI25' });
    publish(deps, moved, 'owner');
    expect(outcome(moved)).toEqual(['shown', null]);
    setPlacement(deps.db, moved, { course: 'MATH 20D', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], title: null }, deps.now());
    publish(deps, moved, 'owner');
    expect(outcome(moved)).toEqual(['shown', null]);
    expect(row(there)).toMatchObject({ state: 'merged', merged_into: moved });
  });

  test('text over 300 kB is cut before it is compared, so that a print stays small', async () => {
    const { add, row, print } = setup();
    const long = `Doe ${words(1_000_000, 1_040_000)}`.slice(0, 300_000);
    const one = await add({ text: long });
    const two = await add({ text: long + ` ${words(2_000_000, 2_250_000)}` });
    expect(print(two).words).toBe(print(one).words);
    expect(row(one)!.state === 'merged' || row(two)!.state === 'merged').toBe(true);
    // As many different runs of words as fit.
    let seed = 1;
    const letter = () => ((seed = (seed * 48271) % 2147483647) % 36).toString(36);
    const dense = await add({ text: Array.from({ length: 500_000 }, letter).join(' ') }, { quarter: 'SP25', kind: 'slides', title: 'x' });
    expect(print(dense).shingles!.byteLength).toBeGreaterThan(400_000);
    expect(print(dense).shingles!.byteLength).toBeLessThan(600_000);
  });
});

describe('near-copies of what was taken away', () => {
  const nearly = { text: TEXT.replace(' w200 ', ' tuesday ') };
  const elsewhere = { course: 'CHEM 114A', quarter: 'SP25', instructors: ['Leo Doe'] };

  test('of a hidden file, anywhere: held, and the gallery stays empty (Review Focus 1)', async () => {
    const { deps, add, to, outcome, onDisk } = setup();
    to(await add(), 'hidden');
    const same = await add(nearly);
    const other = await add(nearly, elsewhere);
    expect([outcome(same), outcome(other)]).toEqual([['held', 'like_hidden'], ['held', 'like_hidden']]);
    expect(onDisk(same)).toContain('pages');
    expect(listCourses(deps.db)).toEqual([]);
    // Only the owner gets past it.
    publish(deps, same);
    expect(outcome(same)).toEqual(['held', 'like_hidden']);
    advance(deps, same, 'owner');
    expect(outcome(same)).toEqual(['shown', null]);
  });

  test('of a blocked file, anywhere: refused, and everything but the print goes', async () => {
    const { add, to, outcome, onDisk, print } = setup();
    to(await add(), 'blocked');
    for (const id of [await add(nearly), await add(nearly, elsewhere)]) {
      expect(outcome(id)).toEqual(['refused', 'taken_down']);
      expect(onDisk(id)).toBeNull();
      expect(print(id).shingles).not.toBeNull();
    }
  });

  test('of a blocked file: refused also when the owner publishes it, and also when a hidden and a shown one match', async () => {
    const { deps, add, to, outcome } = setup();
    const shown = await add();
    const hidden = await add(nearly, { quarter: 'SP25' });
    const blocked = await add(nearly, { quarter: 'FA25' });
    const held = await add(nearly, { quarter: 'WI25' });
    to(hidden, 'hidden');
    to(blocked, 'blocked');
    to(held, 'held', 'like_hidden');
    publish(deps, held, 'owner');
    expect(outcome(held)).toEqual(['refused', 'taken_down']);
    const fresh = await add(nearly);
    expect(outcome(fresh)).toEqual(['refused', 'taken_down']);
    expect(outcome(shown)).toEqual(['shown', null]);
  });

  describe('of a blocked file, but not a copy of it', () => {
    // What a new year does to a syllabus: a few dates, a rewritten week, and more of everything.
    const nextYear = { text: `${TEXT.replace(' w200 ', ' tuesday ').replace(' w300 ', ' thursday ')} ${words(3000, 3090)}` };
    const page = (n: number) => words(n * 1000, n * 1000 + 100);
    const deck = (pages: number) => ({ text: Array.from({ length: pages }, (_, n) => page(n)).join(' ') });
    const slides = { kind: 'slides' as const, title: 'Lecture 1' };

    test("next year's syllabus is held for the owner, who can let it in", async () => {
      const { deps, add, to, outcome, onDisk } = setup();
      to(await add(), 'blocked');
      const next = await add(nextYear, { quarter: 'WI27' });
      expect(outcome(next)).toEqual(['held', 'like_blocked']);
      expect(onDisk(next)).toContain('pages');
      advance(deps, next);
      publish(deps, next);
      expect(outcome(next)).toEqual(['held', 'like_blocked']);
      advance(deps, next, 'owner');
      expect(outcome(next)).toEqual(['shown', null]);
    });

    test('ten pages more do not get a blocked deck in: it is held, not shown and not refused', async () => {
      const { deps, add, to, outcome } = setup();
      to(await add(deck(40), slides), 'blocked');
      expect(outcome(await add(deck(50), slides))).toEqual(['held', 'like_blocked']);
      expect(outcome(await add(deck(50), { ...elsewhere, ...slides }))).toEqual(['held', 'like_blocked']);
      // One date changed is still that deck, whoever publishes it; and so is one that repeats itself.
      const changed = { text: deck(40).text.replace(' w2050 ', ' tuesday ') };
      expect(outcome(await add(changed, slides))).toEqual(['refused', 'taken_down']);
      expect(outcome(await add({ text: `${changed.text} ${changed.text}` }, slides))).toEqual(['refused', 'taken_down']);
      const waiting = await add(changed, { ...slides, quarter: 'SP25' });
      expect(outcome(waiting)).toEqual(['refused', 'taken_down']);
      expect(listCourses(deps.db)).toEqual([]);
    });

    test('one the owner let in stays when it is moved or restored, and still merges on its shelf', async () => {
      const { deps, add, to, outcome, row } = setup();
      to(await add(deck(40), slides), 'blocked');
      const kept = await add(deck(50), slides);
      advance(deps, kept, 'owner');
      to(kept, 'hidden');
      publish(deps, kept, 'owner');
      expect(outcome(kept)).toEqual(['shown', null]);
      const more = await add(deck(52), slides);
      expect(outcome(more)).toEqual(['held', 'like_blocked']);
      advance(deps, more, 'owner');
      expect([outcome(more), row(kept)!.merged_into]).toEqual([['shown', null], more]);
    });

    test('40 pages and the same 40 with 5 more are one deck on one shelf, the longer', async () => {
      const { add, row, outcome } = setup();
      const [short, long] = [await add(deck(40), slides), await add(deck(45), slides)];
      expect([outcome(short), row(short)!.merged_into, outcome(long)]).toEqual([['merged', null], long, ['shown', null]]);
    });
  });

  describe('inside something much longer', () => {
    const lecture = (n: number) => words(n * 1000, n * 1000 + 400);
    const all = Array.from({ length: 10 }, (_, n) => lecture(n)).join(' ');
    const slides = (title: string) => ({ kind: 'slides' as const, title });

    test.each([
      ['blocked', 'like_blocked'],
      ['hidden', 'like_hidden'],
      ['refused', 'like_refused'],
    ] as const)('a lecture that is %s, in a file of ten: held for the owner, and so is one lecture out of ten that are', async (state, reason) => {
      const { deps, add, to, outcome } = setup();
      to(await add({ text: lecture(4) }, slides('Lecture 5')), state);
      const ten = await add({ text: all }, slides('All lectures'));
      const edited = await add({ text: all.replace(' w4200 ', ' tuesday ') }, { ...elsewhere, ...slides('All lectures') });
      expect([outcome(ten), outcome(edited)]).toEqual([['held', reason], ['held', reason]]);
      expect(outcome(await add({ text: lecture(3) }, slides('Lecture 4')))).toEqual(['shown', null]);
      advance(deps, ten, 'owner');
      expect(outcome(ten)).toEqual(['shown', null]);

      to(ten, state);
      expect(outcome(await add({ text: lecture(7) }, slides('Lecture 8')))).toEqual(['held', reason]);
    });

    test('on one shelf, one lecture and all ten in one file are two documents', async () => {
      const { add, outcome } = setup();
      const both = [await add({ text: lecture(4) }, slides('Lecture 5')), await add({ text: all }, slides('All lectures'))];
      expect(both.map(outcome)).toEqual([['shown', null], ['shown', null]]);
    });
  });

  test('of a hidden and a shown file: held, not merged', async () => {
    const { add, to, outcome } = setup();
    const shown = await add();
    to(await add(nearly, { quarter: 'SP25' }), 'hidden');
    expect(outcome(await add(nearly))).toEqual(['held', 'like_hidden']);
    expect(outcome(shown)).toEqual(['shown', null]);
  });

  test('the bytes of a blocked scan are recognised without text', async () => {
    const { add, to, outcome } = setup();
    to(await add({ text: '' }, {}, 'same'), 'blocked');
    expect(outcome(await add({ text: '' }, elsewhere, 'same'))).toEqual(['refused', 'taken_down']);
  });

  describe('through a chain of merges', () => {
    const v1 = `Professor Doe ${words(0, 400)}`;
    const v2 = `${v1} ${words(1000, 1150)}`;
    const v3 = `${v2} ${words(2000, 2230)}`;
    /** Each version replaces the one before; the last is too long to be the same document as the first. */
    async function versions() {
      const all = setup();
      const ids = [await all.add({ text: v1 }, {}, 'first'), await all.add({ text: v2 }), await all.add({ text: v3 })] as const;
      expect(ids.map((id) => [all.row(id)!.state, all.row(id)!.merged_into])).toEqual([['merged', ids[2]], ['merged', ids[2]], ['shown', null]]);
      return { ...all, last: ids[2] };
    }

    test.each([
      ['hidden', 'held', 'like_hidden'],
      ['blocked', 'refused', 'taken_down'],
    ] as const)('what was merged into a file that is now %s counts like it', async (state, to, reason) => {
      const { add, last, outcome, ...gallery } = await versions();
      gallery.to(last, state);
      expect(outcome(await add({ text: v1 }, {}, 'first'))).toEqual([to, reason]);
      expect(outcome(await add({ text: v1.replace(' w200 ', ' tuesday ') }, elsewhere))).toEqual([to, reason]);
      expect(outcome(await add({ text: '' }, elsewhere, 'first'))).toEqual([to, reason]);
      expect(listCourses(gallery.deps.db)).toEqual([]);
    });

    test('a file does not meet what was merged into itself', async () => {
      const { deps, to, last, outcome } = await versions();
      to(last, 'hidden');
      publish(deps, last);
      expect(outcome(last)).toEqual(['shown', null]);
    });

    test('what was merged into a file that is shown does not count', async () => {
      const { add, outcome } = await versions();
      expect(outcome(await add({ text: v1 }, { quarter: 'SP25' }, 'first'))).toEqual(['shown', null]);
    });
  });

  test('a copy the owner left shown stays when it is moved, or hidden and restored, although another one is blocked', async () => {
    const { deps, add, to, outcome, onDisk } = setup();
    const [blocked, restored, moved] = [await add(), await add({}, { quarter: 'SP25' }), await add({}, { quarter: 'FA25' })];
    to(blocked, 'blocked');
    to(restored, 'hidden');
    publish(deps, restored, 'owner');
    setPlacement(deps.db, moved, { course: 'MATH 20D', quarter: 'WI25', kind: 'syllabus', instructors: ['Jane Doe'], title: null }, deps.now());
    publish(deps, moved, 'owner');
    for (const id of [restored, moved]) expect([outcome(id), onDisk(id)]).toEqual([['shown', null], ['pages']]);
    // That is the owner's to say.
    publish(deps, moved);
    expect(outcome(moved)).toEqual(['refused', 'taken_down']);
  });

  test.each<GalleryState>(['checking', 'held', 'asking'])('a near-copy of a blocked file that is %s is refused, whoever publishes it', async (state) => {
    const { deps, add, to, outcome } = setup();
    const [blocked, one, two] = [await add(), await add({}, { quarter: 'SP25' }), await add({}, { quarter: 'FA25' })];
    to(blocked, 'blocked');
    for (const id of [one, two]) to(id, state);
    publish(deps, one, 'owner');
    advance(deps, two, 'owner');
    expect([outcome(one), outcome(two)]).toEqual([['refused', 'taken_down'], ['refused', 'taken_down']]);
  });

  test.each(['explicit', 'unsure', 'like_hidden'])('a file held as "%s" goes on only by the owner', async (reason) => {
    const { deps, add, to, outcome } = setup();
    const id = await add();
    to(id, 'held', reason);
    advance(deps, id);
    expect(outcome(id)).toEqual(['held', reason]);
    advance(deps, id, 'owner');
    expect(outcome(id)).toEqual(['shown', null]);
  });

  test.each<GalleryState>(['uploading', 'converting', 'merged', 'blocked', 'refused', 'failed'])('publish and advance leave a file alone that is %s', async (state) => {
    const { deps, add, to, outcome } = setup();
    const id = await add();
    to(id, state, 'why');
    publish(deps, id, 'owner');
    advance(deps, id, 'owner');
    expect(outcome(id)).toEqual([state, 'why']);
    expect(() => publish(deps, '1b4e28ba-2fa1-41d2-883f-0016d3cca427')).not.toThrow();
  });
});

describe('files whose pages are gone, as after a lost disk', () => {
  const nearly = { text: TEXT.replace(' w200 ', ' tuesday ') };
  const shorter = { text: TEXT.replace(/ w3[5-9]\d/g, '') };
  const lose = (filesDir: string, ...ids: string[]) => ids.forEach((id) => rmSync(join(filesDir, id), { recursive: true }));

  test('leave the listing with the sweep, together with what was merged into them, and what has its pages stays', async () => {
    const { deps, filesDir, add, row, outcome, onDisk } = setup();
    const merged = await add();
    const lost = await add({ text: `${TEXT} ${words(1000, 1060)}` });
    const kept = await add({}, { quarter: 'SP25' });
    expect(row(merged)!.merged_into).toBe(lost);
    lose(filesDir, lost);
    await sweep(deps);
    expect([merged, lost, kept].map(outcome)).toEqual([['failed', 'broken'], ['failed', 'broken'], ['shown', null]]);
    expect(onDisk(kept)).toEqual(['pages']);
    expect(listCourses(deps.db)).toEqual([{ course: 'MATH 20D', syllabi: 1, slides: 0, quarters: ['SP25'] }]);
    expect(error.mock.calls).toEqual([[expect.stringMatching(/^Gallery: 1 .*pages/)]]);
    await sweep(deps);
    expect(error).toHaveBeenCalledTimes(1);
  });

  test('do so when the server starts', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { deps, filesDir, add, outcome } = setup();
    const id = await add();
    lose(filesDir, id);
    const stop = startGallery(deps);
    await vi.waitFor(() => expect(outcome(id)).toEqual(['failed', 'broken']));
    stop();
  });

  test('when nothing else is left in the gallery either, which is what a lost disk is', async () => {
    const { deps, filesDir, add, outcome } = setup();
    const ids = [await add(), await add({}, { quarter: 'SP25' })];
    lose(filesDir, ...ids);
    await sweep(deps);
    expect(ids.map(outcome)).toEqual([['failed', 'broken'], ['failed', 'broken']]);
  });

  test('one that is blocked while the others are looked at stays blocked, although its pages are gone', async () => {
    const { deps, filesDir, add, to, outcome } = setup();
    const ids = [await add(), await add({}, { quarter: 'SP25' })] as const;
    const sweeping = sweep(deps); // has its list by now
    to(ids[1], 'blocked');
    lose(filesDir, ids[1]);
    await sweeping;
    expect(ids.map(outcome)).toEqual([['shown', null], ['blocked', null]]);
    expect(error).not.toHaveBeenCalled();
  });

  test('but nothing changes while the whole directory is missing, as on a disk that is mounted late; one line says so', async () => {
    const { deps, clock, filesDir, add, to, arrive, outcome } = setup();
    const ids = [await add(), await add({}, { quarter: 'SP25' })];
    const waiting = arrive({ quarter: 'FA25' });
    to(ids[1]!, 'hidden');
    renameSync(filesDir, join(dir, 'away'));
    clock.t = new Date(clock.t.getTime() + 3 * MINUTE);
    for (let n = 0; n < 5; n++) {
      await sweep(deps);
      await tick(deps, pass());
      clock.t = new Date(clock.t.getTime() + 5 * MINUTE);
    }
    expect([...ids, waiting].map(outcome)).toEqual([['shown', null], ['hidden', null], ['converting', null]]);
    expect(error.mock.calls).toEqual([[expect.stringMatching(/directory.*ENOENT/)]]);
    renameSync(join(dir, 'away'), filesDir);
    await sweep(deps);
    expect(outcome(ids[0]!)).toEqual(['shown', null]);
  });

  posixOnly('nor while it is closed to the server (POSIX modes)', async () => {
    const { deps, filesDir, add, outcome } = setup();
    const id = await add();
    chmodSync(filesDir, 0);
    try {
      await sweep(deps);
    } finally {
      chmodSync(filesDir, 0o700);
    }
    expect(outcome(id)).toEqual(['shown', null]);
    expect(error).toHaveBeenCalledTimes(1);
  });

  test.each<[string, Conversion]>([
    ['the same document', {}],
    ['one with another date', nearly],
    ['a shorter one', shorter],
  ])('%s sent again takes their place, with the title and the names people know', async (_what, conversion) => {
    const { deps, filesDir, add, row, onDisk } = setup();
    const slides = { kind: 'slides' as const };
    const lost = await add({ modifiedAt: '2026-01-10T00:00:00.000Z' }, { ...slides, title: 'Lecture 1', instructors: ['Jane Doe', 'Amy Adams'] }, 'same');
    lose(filesDir, lost);
    const again = await add(conversion, { ...slides, title: 'x' }, 'same');
    expect(row(again)).toMatchObject({ state: 'shown', title: 'Lecture 1' });
    expect(row(again)!.instructors.map((i) => i.name)).toEqual(['Jane Doe', 'Amy Adams']);
    expect(row(lost)).toMatchObject({ state: 'merged', merged_into: again });
    expect(onDisk(again)).toEqual(['pages']);
    expect(listCourses(deps.db)).toMatchObject([{ slides: 1 }]);
  });

  test('a hidden one stays hidden, or the document could come in again; restored or approved without its pages it has failed', async () => {
    const { deps, filesDir, add, to, outcome } = setup();
    const [hidden, held] = [await add(), await add({ text: `Doe ${words(5000, 5400)}` }, { quarter: 'SP25' })];
    to(hidden, 'hidden');
    to(held, 'held', 'unsure');
    lose(filesDir, hidden, held);
    await sweep(deps);
    expect(outcome(hidden)).toEqual(['hidden', null]);
    expect(outcome(await add(nearly))).toEqual(['held', 'like_hidden']);
    publish(deps, hidden, 'owner');
    advance(deps, held, 'owner');
    expect([hidden, held].map(outcome)).toEqual([['failed', 'broken'], ['failed', 'broken']]);
  });
});

describe('after a restart', () => {
  const later = (clock: { t: Date }, ms: number) => void (clock.t = new Date(clock.t.getTime() + ms));

  test('a file the queue has lost is queued again from its original after two minutes', async () => {
    const { deps, clock, arrive, outcome, queue } = setup();
    const id = arrive();
    later(clock, 2 * MINUTE - 1);
    await tick(deps, pass());
    expect(queue('in')).toEqual([]);
    later(clock, 1);
    await tick(deps, pass());
    expect(queue('in')).toEqual([`${id}.pdf`]);
    expect(outcome(id)).toEqual(['converting', null]);
  });

  test.each(['in', 'busy'])('a file still in %s/ is left there', async (where) => {
    const { deps, clock, queueDir, arrive, queue } = setup();
    const name = `${arrive()}.pdf`;
    writeFileSync(join(queueDir, where, name), 'x');
    later(clock, HOUR);
    await tick(deps, pass());
    expect([...queue('in'), ...queue('busy')]).toEqual([name]);
    expect(readFileSync(join(queueDir, where, name), 'utf8')).toBe('x');
  });

  test('without room on the disk it waits', async () => {
    let free = GALLERY_LIMITS.minWorkingBytes + 999;
    const { deps, clock, arrive, outcome, queue } = setup({ freeBytes: () => free });
    const id = arrive();
    later(clock, HOUR);
    await tick(deps, pass());
    expect([outcome(id), queue('in')]).toEqual([['converting', null], []]);
    free++;
    await tick(deps, pass());
    expect(queue('in')).toEqual([`${id}.pdf`]);
  });

  test('a copy that fails is tried again after two minutes, not with every tick', async () => {
    const { deps, clock, files, arrive, outcome } = setup();
    const id = arrive();
    rmSync(files.original(id, 'pdf'));
    mkdirSync(files.original(id, 'pdf')); // cannot be copied
    later(clock, 2 * MINUTE);
    await tick(deps, pass());
    await tick(deps, pass());
    expect(error.mock.calls).toHaveLength(1);
    later(clock, 2 * MINUTE);
    await tick(deps, pass());
    expect(error.mock.calls).toHaveLength(2);
    expect(outcome(id)).toEqual(['converting', null]);
  });

  test('when its original is gone too it has failed', async () => {
    const { deps, clock, files, arrive, outcome, onDisk } = setup();
    const id = arrive();
    rmSync(files.original(id, 'pdf'));
    later(clock, HOUR);
    await tick(deps, pass());
    expect(outcome(id)).toEqual(['failed', 'broken']);
    expect(onDisk(id)).toBeNull();
  });

  test('a file that was decided on while others were queued keeps what it has', async () => {
    const { deps, clock, files, arrive, to, outcome, onDisk, queue } = setup();
    const [first, second, third] = [arrive(), arrive({ quarter: 'WI25' }), arrive({ quarter: 'SP25' })];
    rmSync(files.original(second, 'pdf'));
    mkdirSync(files.pagesDir(second));
    later(clock, HOUR);
    watch.fs = (name, path) => {
      if (name !== 'rename' || !path.includes(first)) return;
      to(second, 'shown');
      to(third, 'blocked');
    };
    await tick(deps, pass());
    expect([outcome(second), onDisk(second)]).toEqual([['shown', null], ['pages']]);
    expect([outcome(third)[0], queue('in')]).toEqual(['blocked', [`${first}.pdf`]]);
  });

  test('an import cut short is done again and ends the same', async () => {
    const { deps, files, arrive, converted, outcome } = setup();
    const id = arrive();
    mkdirSync(files.pagesDir(id));
    writeFileSync(files.page(id, 1), 'half a pa');
    writeFileSync(files.page(id, 9), jpeg('left over'));
    converted(id, { pages: 2 });
    await tick(deps, pass());
    expect(outcome(id)).toEqual(['shown', null]);
    expect(readdirSync(files.pagesDir(id))).toEqual(['p-0001.jpg', 'p-0002.jpg']);
    expect(readFileSync(files.page(id, 1))).toEqual(pageImage(1));
  });

  test('results nobody waits for are deleted', async () => {
    const { deps, converted, add, queue, outcome, onDisk } = setup();
    const shown = await add();
    converted(shown);
    converted('1b4e28ba-2fa1-41d2-883f-0016d3cca427');
    await sweep(deps);
    expect(queue('out')).toEqual([]);
    expect([outcome(shown), onDisk(shown)]).toEqual([['shown', null], ['pages']]);
  });

  test('before the first upload and without a converter there is nothing to do', async () => {
    const { deps, queueDir } = setup();
    rmSync(queueDir, { recursive: true });
    await tick(deps, pass());
    await sweep(deps);
    expect(error).not.toHaveBeenCalled();
  });
});

describe('when something goes wrong', () => {
  test('one file that cannot be imported is logged by its id, keeps its turn, and does not stop the others', async () => {
    const { deps, clock, filesDir, arrive, converted, outcome, queue } = setup();
    const [bad, good] = [arrive({ quarter: 'WI25' }), arrive()];
    // An error of ours, not of the converter: the file is not to blame.
    rmSync(join(filesDir, bad), { recursive: true });
    writeFileSync(join(filesDir, bad), 'in the way');
    for (const id of [bad, good]) converted(id, { text: `SECRET ${TEXT}` });
    await tick(deps, pass());
    expect([outcome(bad), outcome(good)]).toEqual([['converting', null], ['shown', null]]);
    expect(queue('out')).toEqual([bad]);
    const said = error.mock.calls.flat().join('\n');
    expect(said).toContain(bad);
    expect(said).not.toMatch(new RegExp(`${good}|SECRET|MATH|Doe|${dir.replaceAll('\\', '.')}`));

    // Trying it can mean to copy 200 MB of pages again, so not with every tick.
    rmSync(join(filesDir, bad));
    clock.t = new Date(clock.t.getTime() + MINUTE - 1);
    await tick(deps, pass());
    expect(outcome(bad)).toEqual(['converting', null]);
    clock.t = new Date(clock.t.getTime() + 1);
    await tick(deps, pass());
    expect(outcome(bad)).toEqual(['shown', null]);
  });

  test('one that goes on failing makes one line an hour', async () => {
    const { deps, clock, filesDir, arrive, converted } = setup();
    const id = arrive();
    rmSync(join(filesDir, id), { recursive: true });
    writeFileSync(join(filesDir, id), 'in the way');
    converted(id);
    let tries = 0;
    watch.fs = (name, path) => void (name === 'rm' && path.includes(id) && tries++);
    for (let n = 0; n <= 60 * 30; n++) {
      await tick(deps, pass());
      if (n === 60 * 30 - 1) expect([tries, error.mock.calls.length]).toEqual([60, 1]);
      clock.t = new Date(clock.t.getTime() + 2000);
    }
    expect([tries, error.mock.calls.length]).toEqual([61, 2]);
  });

  test('the pages are on the disk itself before the original goes: a power cut could leave neither', async () => {
    const { deps, files, arrive, converted, outcome, onDisk } = setup();
    const id = arrive();
    converted(id, { pages: 3 });
    const handle = await open(files.original(id, 'pdf'));
    const sync = vi.spyOn(Object.getPrototypeOf(handle) as typeof handle, 'sync');
    await handle.close();
    let opened = '';
    const synced: string[] = [];
    watch.fs = (name, path) => void (name === 'open' && (opened = path));
    sync.mockImplementation(async () => void synced.push(basename(opened)));
    try {
      await tick(deps, async () => {
        expect(synced).toEqual(['p-0001.jpg', 'p-0002.jpg', 'p-0003.jpg', ...(process.platform === 'win32' ? [] : ['pages'])]);
        expect(onDisk(id)).toContain('original.pdf');
        return { pass: true };
      });
    } finally {
      sync.mockRestore();
    }
    expect([outcome(id), onDisk(id)]).toEqual([['shown', null], ['pages']]);
  });

  test('free space that cannot be asked for stops the imports, with one line an hour, and not the reviews', async () => {
    let broken = false;
    const { deps, clock, arrive, converted, outcome } = setup({
      freeBytes: () => {
        if (broken) throw Object.assign(new Error('SECRET'), { code: 'EIO' });
        return 40e9;
      },
    });
    const [imported, finished, lost] = [arrive(), arrive({ quarter: 'SP25' }), arrive({ quarter: 'FA25' })];
    converted(imported);
    let reviews = 0;
    await tick(deps, async () => {
      if (!reviews++) broken = true;
      return { pass: true };
    });
    deps.db.prepare("UPDATE gallery_files SET state = 'checking' WHERE id = ?").run(imported);
    for (const [name, content] of [['text.txt', TEXT], ['sheets/s-001.jpg', jpeg('sheet')]] as const) {
      mkdirSync(join(dir, 'files', imported, 'sheets'), { recursive: true });
      writeFileSync(join(dir, 'files', imported, name), content);
    }
    converted(finished);
    const review = pass();
    for (let n = 0; n < 10; n++) {
      await tick(deps, review);
      clock.t = new Date(clock.t.getTime() + 5 * MINUTE);
    }
    expect(review).toHaveBeenCalledTimes(1);
    expect([imported, finished, lost].map((id) => outcome(id)[0])).toEqual(['shown', 'converting', 'converting']);
    expect(error.mock.calls).toEqual([[expect.stringMatching(/^Gallery: .*EIO/)]]);
    broken = false;
    await tick(deps, review);
    expect(outcome(finished)).toEqual(['shown', null]);
  });

  test('one whose review throws waits for the owner, so that it is not paid for again and again', async () => {
    const { deps, arrive, converted, outcome } = setup();
    const [bad, good] = [arrive({ quarter: 'WI25' }), arrive()];
    for (const id of [bad, good]) converted(id);
    let calls = 0;
    const review: Review = async () => {
      if (++calls === 1) throw new Error('SECRET');
      return { pass: true };
    };
    await tick(deps, review);
    await tick(deps, review);
    expect(calls).toBe(2);
    expect([outcome(bad), outcome(good)]).toEqual([['held', 'unavailable'], ['shown', null]]);
    const said = error.mock.calls.flat().join('\n');
    expect(said).toContain(bad);
    expect(said).not.toContain('SECRET');
  });
});

/** The uploader's own request to take a file back. */
const takeBack = (deps: Deps, uploaderId: string, id: string) =>
  createApp(deps).request(`/api/gallery/uploads/${id}`, {
    method: 'DELETE',
    headers: { Origin: 'https://tritonplan.cn', 'Content-Type': 'application/json', Cookie: `tp_session=${createSession(deps.db, uploaderId, deps.now())}` },
  });

describe('a file its uploader has taken back', () => {
  test.each([
    ['the same bytes', 'sha', 'sha'],
    ['a near-copy', 'sha', 'another sha'],
  ])('is no decision about the document: %s come into the gallery', async (_, first, second) => {
    const { deps, uploaderId, add, to, outcome } = setup();
    const id = await add({}, {}, first);
    to(id, 'asking');
    expect((await takeBack(deps, uploaderId, id)).status).toBe(200);
    expect(outcome(await add({}, {}, second))).toEqual(['shown', null]);
  });

  test('stays taken back when its files cannot be deleted at once, which is logged without their path', async () => {
    const { deps, uploaderId, add, to, outcome, filesDir } = setup();
    const id = await add();
    to(id, 'asking');
    watch.rmSync = (path) => {
      if (path.includes(id)) throw Object.assign(new Error(`locked: ${path}`), { code: 'EPERM' });
    };
    expect((await takeBack(deps, uploaderId, id)).status).toBe(200);
    expect(outcome(id)).toEqual(['failed', 'withdrawn']);
    const lines = error.mock.calls.map(String).join('\n');
    expect(lines).toContain(id);
    expect(lines).not.toContain(filesDir);
  });
});

describe('the sweep', () => {
  const at = (clock: { t: Date }, ms: number) => void (clock.t = new Date(clock.t.getTime() + ms));

  test('files nobody has decided on for 30 days are deleted, except explicit ones; so are failed and refused rows; blocked ones stay', async () => {
    const { deps, clock, add, to, row, outcome, onDisk, files } = setup();
    const quarters = ['WI25', 'SP25', 'S125', 'S225', 'FA25', 'WI24', 'SP24', 'FA24', 'WI23'];
    const ids: string[] = [];
    for (const quarter of quarters) ids.push(await add({}, { quarter }));
    const [asking, held, explicit, unexplained, failed, refused, blocked, merged, shown] = ids as [string, string, string, string, string, string, string, string, string];
    to(asking, 'asking');
    to(held, 'held', 'unsure');
    to(explicit, 'held', 'explicit');
    to(unexplained, 'held');
    to(failed, 'failed', 'broken');
    to(refused, 'refused', 'taken_down');
    to(blocked, 'blocked');
    to(merged, 'merged');
    at(clock, 30 * DAY - 1);
    await sweep(deps);
    expect(ids.every((id) => row(id))).toBe(true);
    expect([onDisk(asking), onDisk(held)]).toEqual([['pages'], ['pages']]);

    at(clock, 1);
    // Touched a moment ago.
    to(held, 'held', 'exam');
    await sweep(deps);
    expect([asking, unexplained, failed, refused].map(row)).toEqual([null, null, null, null]);
    expect([asking, unexplained].map(onDisk)).toEqual([null, null]);
    expect([held, explicit, blocked, merged, shown].map((id) => outcome(id)[0])).toEqual(['held', 'held', 'blocked', 'merged', 'shown']);
    expect(existsSync(files.page(explicit, 1))).toBe(true);
    expect(deps.db.prepare('SELECT COUNT(*) AS n FROM gallery_prints').get()).toEqual({ n: 5 });
  });

  test('a file its uploader has taken back is forgotten 30 days later', async () => {
    const { deps, clock, uploaderId, add, to, row, outcome } = setup();
    const id = await add();
    to(id, 'asking');
    expect((await takeBack(deps, uploaderId, id)).status).toBe(200);
    at(clock, 30 * DAY - 1);
    await sweep(deps);
    expect(outcome(id)).toEqual(['failed', 'withdrawn']);
    at(clock, 1);
    await sweep(deps);
    expect(row(id)).toBeNull();
  });

  test('while one file is deleted others get their turn, and one that is decided on meanwhile stays', async () => {
    const { deps, clock, add, to, outcome, row, onDisk } = setup();
    const [first, second, third] = [await add(), await add({}, { quarter: 'SP25' }), await add({}, { quarter: 'FA25' })];
    for (const id of [first, second, third]) to(id, 'held', 'unsure');
    at(clock, 30 * DAY);
    let approved = false;
    watch.fs = (name, path) => {
      if (name !== 'rm' || !path.includes(first)) return;
      // Nobody can decide on this one any more.
      expect(row(first)).toBeNull();
      advance(deps, second, 'owner');
      approved = true;
    };
    await sweep(deps);
    expect(approved).toBe(true);
    expect([outcome(second), onDisk(second)]).toEqual([['shown', null], ['pages']]);
    expect([row(third), onDisk(first), onDisk(third)]).toEqual([null, null, null]);
  });

  test('a file hidden before it was ever shown keeps all it has for as long as it is hidden; restored, it has a month again', async () => {
    const { deps, clock, arrive, converted, row, outcome, onDisk } = setup();
    const id = arrive();
    converted(id);
    await tick(deps, async () => ({ pass: false, reason: 'unsure' }));
    setState(deps.db, id, ['held'], 'hidden', {}, clock.t);
    at(clock, 400 * DAY);
    await sweep(deps);
    expect([outcome(id), onDisk(id)]).toEqual([['hidden', 'unsure'], ['original.pdf', 'pages', 'sheets', 'text.txt']]);
    publish(deps, id, 'owner');
    expect(outcome(id)).toEqual(['held', 'unsure']);
    at(clock, 30 * DAY - 1);
    await sweep(deps);
    expect(outcome(id)).toEqual(['held', 'unsure']);
    at(clock, 1);
    await sweep(deps);
    expect([row(id), onDisk(id)]).toEqual([null, null]);
  });

  test('a report is deleted 30 days after it was closed, whatever became of its file; an open one stays', async () => {
    const { deps, clock, add, to } = setup();
    const id = await add();
    to(id, 'blocked');
    const report = deps.db.prepare("INSERT INTO gallery_reports (id, file_id, reason, message, contact, created_at, closed_at) VALUES (?, ?, 'other', 'x', 'a@b.c', ?, ?)");
    const then = clock.t.toISOString();
    at(clock, 1000);
    report.run('open', id, then, null);
    report.run('first', id, then, then);
    report.run('second', id, then, clock.t.toISOString());
    const left = () => deps.db.prepare('SELECT id FROM gallery_reports ORDER BY rowid').all().map((r) => r.id);
    at(clock, 30 * DAY - 1001);
    await sweep(deps);
    expect(left()).toEqual(['open', 'first', 'second']);
    at(clock, 1);
    await sweep(deps);
    expect(left()).toEqual(['open', 'second']);
    at(clock, 1000);
    await sweep(deps);
    expect(left()).toEqual(['open']);
  });

  test('an upload that is arriving now is never forgotten, however long ago it was announced', async () => {
    const { deps, clock, arrive, to, row, onDisk } = setup();
    const id = arrive();
    to(id, 'uploading');
    arrivalsOf(deps.db).set(id, { body: Readable.from([]), bytes: 1, userId: 'u' });
    at(clock, 5 * HOUR);
    await sweep(deps);
    expect([row(id)?.state, onDisk(id)]).toEqual(['uploading', ['original.pdf']]);
    arrivalsOf(deps.db).delete(id);
    await sweep(deps);
    expect([row(id), onDisk(id)]).toEqual([null, null]);
  });

  test('an upload announced two hours ago that never came is forgotten', async () => {
    const { deps, clock, arrive, to, row, onDisk } = setup();
    const id = arrive();
    to(id, 'uploading');
    at(clock, 2 * HOUR - 1);
    await sweep(deps);
    expect([row(id)!.state, onDisk(id)]).toEqual(['uploading', ['original.pdf']]);
    at(clock, 1);
    await sweep(deps);
    expect([row(id), onDisk(id)]).toEqual([null, null]);
  });

  test('what a crash left behind goes, and what is in use stays', async () => {
    const { deps, files, filesDir, add, arrive, converted, to, onDisk } = setup();
    const quarters = ['WI25', 'SP25', 'FA25', 'WI24', 'SP24'];
    const states: GalleryState[] = ['shown', 'hidden', 'merged', 'refused', 'blocked'];
    const ids: string[] = [];
    for (const quarter of quarters) ids.push(await add({}, { quarter }));
    ids.forEach((id, i) => {
      if (states[i] !== 'shown') to(id, states[i]!);
      writeFileSync(files.original(id, 'pdf'), 'x');
      writeFileSync(`${files.original(id, 'pdf')}.part`, 'x');
      writeFileSync(join(filesDir, id, 'text.txt'), 'x');
      mkdirSync(files.sheetsDir(id));
    });
    const waiting = arrive();
    const held = arrive({ quarter: 'FA24' });
    converted(held);
    await tick(deps, async () => ({ pass: false, reason: 'unsure' }));
    const orphan = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
    mkdirSync(files.pagesDir(orphan), { recursive: true });
    mkdirSync(join(filesDir, 'lost+found'));
    writeFileSync(join(filesDir, 'tritonplan.db'), 'x');
    // An id for a name, but no directory of ours.
    const [plain, link] = ['1b4e28ba-2fa1-41d2-883f-000000000001', '1b4e28ba-2fa1-41d2-883f-000000000002'];
    writeFileSync(join(filesDir, plain), 'x');
    mkdirSync(join(dir, 'elsewhere'));
    writeFileSync(join(dir, 'elsewhere', 'x'), 'x');
    symlinkSync(join(dir, 'elsewhere'), join(filesDir, link), 'junction');

    await sweep(deps);
    expect(ids.map(onDisk)).toEqual([['pages'], ['pages'], null, null, null]);
    expect(onDisk(orphan)).toBeNull();
    expect(onDisk(waiting)).toEqual(['original.pdf']);
    expect(onDisk(held)).toEqual(['original.pdf', 'pages', 'sheets', 'text.txt']);
    for (const name of ['lost+found', 'tritonplan.db', plain, link, join(link, 'x')]) expect(existsSync(join(filesDir, name))).toBe(true);
    expect(error).not.toHaveBeenCalled();
  });

  test('out/ is cleared of what no conversion left there lately', async () => {
    const { deps, clock, queueDir, arrive, converted, queue } = setup();
    const id = arrive();
    converted(id);
    const temp = (name: string, minutesOld: number) => {
      const path = join(queueDir, 'out', name);
      mkdirSync(path);
      writeFileSync(join(path, 'p-0001.jpg'), 'x');
      const then = new Date(clock.t.getTime() - minutesOld * MINUTE);
      utimesSync(path, then, then);
    };
    const [underWay, crashed] = ['.1b4e28ba-2fa1-41d2-883f-000000000001.tmp', '.1b4e28ba-2fa1-41d2-883f-000000000002.tmp'];
    temp(underWay, 59);
    temp(crashed, 61);
    // Names the converter does not give: not ours to delete.
    for (const name of ['other', '.other.tmp', `${underWay}.tmp`]) temp(name, 100_000);
    writeFileSync(join(queueDir, 'out', 'note'), 'x');
    utimesSync(join(queueDir, 'out', 'note'), 1, 1);
    await sweep(deps);
    expect(queue('out')).toEqual([underWay, `${underWay}.tmp`, '.other.tmp', id, 'note', 'other'].sort());
  });
});

describe('stopping', () => {
  /** Stops `work` during its nth call to the file system, and has it touch nothing afterwards. False when it was over before. */
  async function stopAt(n: number, deps: Deps, work: (stop: AbortSignal) => Promise<void>): Promise<boolean> {
    const { db } = deps;
    const stop = new AbortController();
    const touched: string[] = [];
    let calls = 0;
    watch.fs = (name, path) => {
      // A copy cut short is taken back.
      if (stop.signal.aborted && !(name === 'unlink' && path.endsWith('.part'))) touched.push(name);
      if (++calls === n) stop.abort();
    };
    deps.db = new Proxy(db, {
      get(target, name) {
        if (stop.signal.aborted) touched.push(`db.${String(name)}`);
        const value = Reflect.get(target, name) as unknown;
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    await work(stop.signal);
    deps.db = db;
    watch.fs = () => {};
    expect(touched).toEqual([]);
    expect(error).not.toHaveBeenCalled();
    return stop.signal.aborted;
  }

  test('whenever it comes, nothing is touched afterwards, and the next start ends the same', async () => {
    const { deps, files, arrive, converted, outcome, onDisk, queue } = setup();
    const seen = new Set<string>();
    for (let n = 1, stopped = true; stopped; n++) {
      const id = arrive({ course: `MATH ${n}` });
      converted(id, { pages: 2 });
      stopped = await stopAt(n, deps, (stop) => tick(deps, pass(), stop));
      seen.add(outcome(id)[0]!);
      await tick(deps, pass());
      await sweep(deps); // for a result that was stored and not deleted yet
      expect(outcome(id)).toEqual(['shown', null]);
      expect([onDisk(id), readdirSync(files.pagesDir(id)).length, queue('out')]).toEqual([['pages'], 2, []]);
    }
    expect([...seen]).toEqual(['converting', 'checking', 'shown']);
  });

  test('while a lost file is queued again, no part of it stays, and the next start queues it', async () => {
    const { deps, clock, arrive, queue } = setup();
    const name = `${arrive()}.pdf`;
    let n = 0;
    while (!queue('in').includes(name)) {
      expect(queue('in')).toEqual([]);
      clock.t = new Date(clock.t.getTime() + 2 * MINUTE);
      await stopAt(++n, deps, (stop) => tick(deps, pass(), stop));
    }
    expect(n).toBeGreaterThan(5);
    expect(queue('in')).toEqual([name]);
  });

  test('during a sweep, the next one does the rest', async () => {
    const { deps, clock, files, filesDir, queueDir, queue } = setup();
    for (const n of [1, 2]) {
      const id = `1b4e28ba-2fa1-41d2-883f-0016d3cca42${n}`;
      mkdirSync(files.pagesDir(id), { recursive: true });
      mkdirSync(join(queueDir, 'out', `.${id}.tmp`));
      writeFileSync(join(queueDir, 'out', `.${id}.tmp`, 'x'), 'x');
    }
    clock.t = new Date(Date.now() + DAY);
    let n = 1;
    while (await stopAt(n, deps, (stop) => sweep(deps, stop))) n++;
    expect(n).toBeGreaterThan(5);
    expect([readdirSync(filesDir), queue('out')]).toEqual([[], []]);
  });

  test('while the pools are read for their courses', async () => {
    const { deps, uploaderId } = setup();
    const pool = deps.db.prepare('INSERT INTO pool_courses (user_id, course_id, data, updated_at) VALUES (?, ?, ?, ?)');
    for (let n = 0; n < 250; n++) pool.run(uploaderId, `c${n}`, '{}', start.toISOString());
    const stop = new AbortController();
    const read = knownCourses(deps, stop.signal);
    stop.abort();
    deps.db.close();
    await expect(read).rejects.toThrow('aborted');
  });

  test('during a review it leaves the file to the next start, which finishes it', async () => {
    const { deps, arrive, converted, outcome, onDisk } = setup();
    const id = arrive();
    converted(id);
    const stop = new AbortController();
    let answer!: (result: ReviewResult) => void;
    let ended!: Promise<void>;
    await new Promise<ReviewInput>((asked) => {
      ended = tick(deps, (input) => (asked(input), new Promise((resolve) => (answer = resolve))), stop.signal);
    });
    stop.abort();
    answer({ pass: true });
    await ended;
    expect(error).not.toHaveBeenCalled();
    expect(outcome(id)).toEqual(['checking', null]);
    expect(onDisk(id)).toContain('original.pdf');
    await tick(deps, pass());
    expect(outcome(id)).toEqual(['shown', null]);
  });
});

describe('startGallery', () => {
  const key = (deps: Deps, anthropicKey: string) => void (deps.config = { ...deps.config, gallery: { ...deps.config.gallery, anthropicKey } });
  const timers = () => vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });

  test('looks every two seconds; without a key every file waits for the owner', async () => {
    timers();
    const { deps, arrive, converted, outcome } = setup();
    const stop = startGallery(deps);
    const id = arrive();
    converted(id);
    vi.advanceTimersByTime(1999);
    await nextTurn();
    expect(outcome(id)).toEqual(['converting', null]);
    vi.advanceTimersByTime(1);
    await vi.waitFor(() => expect(outcome(id)).toEqual(['held', 'unavailable']));
    stop();
  });

  test('sweeps every hour', async () => {
    timers();
    const { deps, clock, arrive, to, row } = setup();
    const stop = startGallery(deps);
    const id = arrive();
    to(id, 'uploading');
    clock.t = new Date(clock.t.getTime() + 3 * HOUR);
    vi.advanceTimersByTime(HOUR);
    await vi.waitFor(() => expect(row(id)).toBeNull());
    stop();
  });

  test('stop() returns at once in the middle of a review, ends the timers and may be called twice', async () => {
    timers();
    let fail!: (e: Error) => void;
    const fetch = vi.fn(() => new Promise<Response>((_resolve, reject) => (fail = reject)));
    vi.stubGlobal('fetch', fetch);
    const path = join(dir, 'test.db');
    const { deps, arrive, converted, outcome } = setup({ db: openDb(path) });
    key(deps, 'test-key');
    const stop = startGallery(deps);
    const id = arrive();
    converted(id);
    vi.advanceTimersByTime(2000);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    // The next ticks do not start beside the one under way.
    vi.advanceTimersByTime(60_000);
    for (let n = 0; n < 20; n++) await nextTurn();
    expect(fetch).toHaveBeenCalledTimes(1);

    stop();
    stop();
    expect(vi.getTimerCount()).toBe(0);
    deps.db.close();
    fail(Object.assign(new Error('gone'), { name: 'AbortError' }));
    vi.advanceTimersByTime(HOUR);
    for (let n = 0; n < 20; n++) await nextTurn();
    deps.db = openDb(path);
    expect(outcome(id)).toEqual(['checking', null]);
  });

  describe('the daily mail to the owner', () => {
    const hours = async (clock: { t: Date }, n: number) => {
      for (; n > 0; n--) {
        clock.t = new Date(clock.t.getTime() + HOUR);
        vi.advanceTimersByTime(HOUR);
        await nextTurn();
      }
    };

    test('comes once a day by UTC while files are held or reports open, and says how many and where', async () => {
      timers();
      const { deps, clock, add, to } = setup();
      const ids = [await add(), await add({}, { quarter: 'SP25' }), await add({}, { quarter: 'FA25' })];
      const report = deps.db.prepare("INSERT INTO gallery_reports (id, file_id, reason, message, created_at, closed_at) VALUES (?, ?, 'other', 'SECRET', ?, ?)");
      report.run('open', ids[2]!, start.toISOString(), null);
      report.run('closed', ids[2]!, start.toISOString(), start.toISOString());
      clock.t = start;
      let stop = startGallery(deps);
      const mail = (held: number, reports: number) => ({
        to: 'owner@ucsd.edu',
        ...galleryDigestMail({ held, reports, unconverted: 0, diskFull: false }, 'https://tritonplan.cn/gallery/review'),
      });
      await hours(clock, 2);
      // A report alone too: it may be one of those that got no mail of their own.
      expect(deps.mailer.sent).toEqual([mail(0, 1)]);

      to(ids[0]!, 'held', 'unsure');
      to(ids[1]!, 'held', 'exam');
      await hours(clock, 9); // 23:00
      stop();
      stop = startGallery(deps);
      expect(deps.mailer.sent).toHaveLength(1);
      await hours(clock, 1); // the next day
      expect(deps.mailer.sent.slice(1)).toEqual([mail(2, 1)]);
      deps.db.exec("UPDATE gallery_reports SET closed_at = 'now' WHERE id = 'open'");
      await hours(clock, 24);
      expect(deps.mailer.sent.slice(2)).toEqual([mail(2, 0)]);
      for (const id of ids.slice(0, 2)) to(id, 'shown');
      await hours(clock, 24);
      expect(deps.mailer.sent).toHaveLength(3);
      stop();
    });

    test('comes as well when the converter stands still, or the disk is too full for uploads', async () => {
      timers();
      let free = 40e9;
      const { deps, clock, arrive, files, queueDir, to } = setup({ freeBytes: () => free });
      const id = arrive();
      copyFileSync(files.original(id, 'pdf'), join(queueDir, 'in', `${id}.pdf`));
      const stop = startGallery(deps);
      await hours(clock, 1);
      expect(deps.mailer.sent).toEqual([]); // an hour, and not more
      await hours(clock, 1);
      expect(deps.mailer.sent.map((m) => m.text)).toEqual([expect.stringContaining('\nFiles waiting more than an hour for the converter: 1\n')]);
      expect(deps.mailer.sent[0]!.text).not.toContain('disk');

      to(id, 'shown');
      mkdirSync(files.pagesDir(id));
      writeFileSync(files.page(id, 1), jpeg('page'));
      await hours(clock, 24);
      expect(deps.mailer.sent).toHaveLength(1);
      free = GALLERY_LIMITS.minFreeBytes;
      await hours(clock, 24);
      expect(deps.mailer.sent).toHaveLength(1);
      free--;
      await hours(clock, 5);
      expect(deps.mailer.sent).toHaveLength(2);
      expect(deps.mailer.sent[1]!.text).toContain('\nUploads are off: the disk is nearly full.\n');
      expect(deps.mailer.sent[1]!.text).not.toContain('converter');
      stop();
    });

    test('counts a file as waiting although it is queued again and again', async () => {
      timers();
      const { deps, clock, files, arrive } = setup();
      const id = arrive();
      rmSync(files.original(id, 'pdf'));
      mkdirSync(files.original(id, 'pdf')); // cannot be copied, which is tried every two minutes
      const stop = startGallery(deps);
      for (let n = 0; n < 5; n++) {
        await tick(deps, pass());
        await hours(clock, 1);
      }
      expect(deps.mailer.sent.map((m) => m.text)).toEqual([expect.stringContaining('for the converter: 1\n')]);
      stop();
    });

    test('one that fails is logged without its text and not sent again that day', async () => {
      timers();
      const send = vi.fn(async (m: { text: string }) => Promise.reject(new Error(m.text)));
      const { deps, clock, add, to } = setup({ mailer: { send } });
      to(await add(), 'held', 'unsure');
      const stop = startGallery(deps);
      await hours(clock, 5);
      expect(send).toHaveBeenCalledTimes(1);
      expect(error).toHaveBeenCalledTimes(1);
      expect(error.mock.calls.flat().join('\n')).not.toMatch(/decision|https/);
      stop();
    });

    test('is not sent without an owner, nor after a stop', async () => {
      timers();
      const { deps, clock, add, to } = setup();
      to(await add(), 'held', 'unsure');
      deps.config.gallery.ownerEmail = '';
      const stop = startGallery(deps);
      await hours(clock, 1);
      deps.config.gallery.ownerEmail = 'owner@ucsd.edu';
      stop();
      deps.db.close();
      await hours(clock, 2);
      expect(deps.mailer.sent).toEqual([]);
      expect(error).not.toHaveBeenCalled();
    });
  });

  test('does nothing while the gallery is off', () => {
    timers();
    const { deps } = setup();
    deps.config = { ...deps.config, gallery: { ...deps.config.gallery, enabled: false } };
    const stop = startGallery(deps);
    expect(vi.getTimerCount()).toBe(0);
    stop();
  });

  test('a tick that fails as a whole is logged without its message, and the next one runs', async () => {
    timers();
    const { deps, arrive, converted, outcome } = setup();
    const id = arrive();
    converted(id);
    const { db } = deps;
    let broken = true;
    deps.db = new Proxy(db, {
      get(target, name) {
        if (broken) throw new Error('SECRET');
        const value = Reflect.get(target, name) as unknown;
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    const stop = startGallery(deps);
    vi.advanceTimersByTime(2000);
    await vi.waitFor(() => expect(error).toHaveBeenCalled());
    expect(error.mock.calls.flat().join('\n')).not.toContain('SECRET');
    broken = false;
    await nextTurn();
    vi.advanceTimersByTime(2000);
    await vi.waitFor(() => expect(outcome(id)[0]).toBe('held'));
    stop();
  });
});
