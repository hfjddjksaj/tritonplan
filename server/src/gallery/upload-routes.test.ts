import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { open as openFile } from 'node:fs/promises';
import { Agent, request, type IncomingMessage, type Server } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { serve } from '@hono/node-server';
import { GALLERY_LIMITS } from '@triton/shared';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp, type Deps } from '../app';
import { createSession } from '../auth/sessions';
import { sha256Hex } from '../auth/tokens';
import { whoByEmail, whoByGoogle } from '../auth/who';
import { createUser } from '../auth/users';
import { openDb } from '../db/db';
import { testDeps } from '../test-helpers';
import { openGallery, openGalleryByAddress } from './access';
import { galleryFiles } from './files';
import { sweep, tick } from './pipeline';
import { getFile, setState, type GalleryState } from './store';
import { uploadStatus } from './upload-routes';

const ORIGIN = 'https://tritonplan.cn';
const start = new Date('2026-01-15T12:00:00.000Z');
const HOUR = 3_600_000;

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tp-upload-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const MAGIC = { pdf: '%PDF-1.7\n', docx: 'PK\x03\x04', pptx: 'PK\x03\x04', doc: '\xD0\xCF\x11\xE0', ppt: '\xD0\xCF\x11\xE0' };
/** A file of `bytes` bytes that starts the way its kind does. */
const fileOf = (ext: keyof typeof MAGIC, bytes = 5000, fill = 'a') => {
  const file = Buffer.alloc(bytes, fill);
  file.write(MAGIC[ext], 'latin1');
  return file;
};

function setup(over: Partial<Deps> = {}) {
  const clock = { t: start };
  const base = testDeps();
  const queueDir = join(dir, 'queue');
  const filesDir = join(dir, 'files');
  const deps = testDeps({
    now: () => clock.t,
    config: { ...base.config, gallery: { ...base.config.gallery, filesDir, queueDir } },
    ...over,
  });
  const app = createApp(deps);
  const signIn = (email: string) => {
    const { id } = createUser(deps.db, { email, verified: true }, clock.t);
    openGalleryByAddress(deps.db, id);
    return { id, email, cookie: `tp_session=${createSession(deps.db, id, clock.t)}` };
  };
  const me = signIn('me@ucsd.edu');
  const form = {
    course: 'math-020d', quarter: 'WI26', kind: 'syllabus', instructors: ['Doe, Jane'], title: null,
    fileName: 'My name - Syllabus.PDF', bytes: 5000, newCourse: true,
  };
  const create = (fields: object | string = {}, who: { cookie: string } | null = me) =>
    app.request('/api/gallery/uploads', {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json', ...(who && { Cookie: who.cookie }) },
      body: typeof fields === 'string' ? fields : JSON.stringify({ ...form, ...fields }),
    });
  const created = async (fields: object = {}, who = me) => {
    const res = await create(fields, who);
    expect(res.status).toBe(200);
    return ((await res.json()) as { id: string }).id;
  };
  const put = (id: string, body: Buffer | ReadableStream | null, who = me, headers: Record<string, string> = {}) =>
    app.request(`/api/gallery/uploads/${id}/file`, {
      method: 'PUT',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/octet-stream', Cookie: who.cookie, ...headers },
      body,
      duplex: 'half',
    } as RequestInit);
  const remove = (id: string, who = me) =>
    app.request(`/api/gallery/uploads/${id}`, {
      method: 'DELETE',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Cookie: who.cookie },
    });
  const files = galleryFiles(filesDir);
  /** Uploads a file and puts it straight into `state` with a page, as the pipeline would later. */
  const stored = async (state: GalleryState, body: Buffer, fields: object = {}, who = me) => {
    const id = await created({ bytes: body.length, ...fields }, who);
    expect((await put(id, body, who)).status).toBe(200);
    expect(setState(deps.db, id, ['converting'], state, { pages: 1 }, clock.t)).toBe(true);
    mkdirSync(files.pagesDir(id), { recursive: true });
    writeFileSync(files.page(id, 1), 'a page');
    return id;
  };
  const row = (id: string) => getFile(deps.db, id);
  const onDisk = (id: string) => (existsSync(join(filesDir, id)) ? readdirSync(join(filesDir, id)) : []);
  const queued = () => (existsSync(join(queueDir, 'in')) ? readdirSync(join(queueDir, 'in')) : []);
  const print = (id: string) => (deps.db.prepare('SELECT sha256 FROM gallery_prints WHERE file_id = ?').get(id) as { sha256: string } | undefined)?.sha256;
  return { deps, app, clock, signIn, me, create, created, put, remove, stored, row, onDisk, queued, print, files, queueDir };
}

const answer = async (res: Response | Promise<Response>) => [(await res).status, await (await res).json()];

/** A request body handed over by hand, a piece at a time. */
function byHand() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
  return {
    body,
    push: (piece: Buffer) => controller.enqueue(piece),
    end: () => controller.close(),
    fail: () => controller.error(new Error('connection lost')),
  };
}

function ban(db: Deps['db'], who: string) {
  db.prepare('INSERT INTO gallery_banned (who_sha256, created_at) VALUES (?, ?)').run(sha256Hex(who), start.toISOString());
}

function pool(db: Deps['db'], userId: string, courseId: string, data: string) {
  db.prepare('INSERT INTO pool_courses (user_id, course_id, data, updated_at) VALUES (?, ?, ?, ?)').run(userId, courseId, data, start.toISOString());
}

describe('announcing an upload', () => {
  test('stores the cleaned labels and answers with the id alone', async () => {
    const { create, row, me } = setup();
    const res = await create({ kind: 'slides', title: '  Week 1 \t Intro ', fileName: 'x.pptx', instructors: ['Doe, Jane', 'Jane Q. Doe', 'Leo Porter'] });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { id: string };
    expect(Object.keys(body)).toEqual(['id']);
    expect(row(body.id)).toMatchObject({
      course: 'MATH 20D', quarter: 'WI26', kind: 'slides', title: 'Week 1 Intro', state: 'uploading', ext: 'pptx', bytes: 5000,
      uploader_id: me.id, instructors: [{ key: 'jane doe', name: 'Jane Doe' }, { key: 'leo porter', name: 'Leo Porter' }],
    });
  });

  test('a title and a name are stored without what cannot be seen in them', async () => {
    const { created, row } = setup();
    const id = await created({ kind: 'slides', title: `${'\u202e'.repeat(80)}Week\u200b 1`, fileName: 'x.pptx', instructors: ['Jane\u200b Doe\u202c'] });
    expect(row(id)).toMatchObject({ title: 'Week 1', instructors: [{ key: 'jane doe', name: 'Jane Doe' }] });
  });

  test('the file name is not kept anywhere', async () => {
    const { deps, created } = setup();
    await created();
    expect(JSON.stringify(deps.db.prepare('SELECT * FROM gallery_files').all())).not.toContain('My name');
  });

  test('needs a session, then UCSD access; the owner needs no more than being the owner', async () => {
    const { deps, create, signIn } = setup();
    expect(await answer(create({}, null))).toEqual([401, { error: 'unauthorized' }]);
    const gmail = signIn('someone@gmail.com');
    expect(await answer(create({}, gmail))).toEqual([403, { error: 'ucsd_only' }]);
    deps.config.gallery.ownerEmail = gmail.email;
    expect((await create({}, gmail)).status).toBe(200);
  });

  test.each(['email:me@ucsd.edu', 'google:11', 'google:22'])('%s on the banned list turns uploads off, also for the account made again', async (who) => {
    const { deps, create, signIn, me } = setup();
    const link = (id: string) => {
      deps.db.prepare("UPDATE users SET google_sub = '11' WHERE id = ?").run(id);
      openGallery(deps.db, id, [whoByGoogle('22')]);
    };
    link(me.id);
    expect((await create()).status).toBe(200);
    ban(deps.db, who);
    // Before the body is looked at.
    expect(await answer(create('not json'))).toEqual([403, { error: 'uploads_off' }]);
    deps.db.prepare('DELETE FROM users WHERE id = ?').run(me.id);
    const again = signIn('me@ucsd.edu');
    link(again.id);
    expect(await answer(create({}, again))).toEqual([403, { error: 'uploads_off' }]);
    expect((await create({}, signIn('other@ucsd.edu'))).status).toBe(200);
  });

  test.each<[string, object | string, number, string]>([
    ['a course that is none', { course: 'nonsense' }, 400, 'bad_course'],
    ['a quarter that is none', { quarter: 'WI2026' }, 400, 'bad_quarter'],
    ['a quarter too far ahead', { quarter: 'WI28' }, 400, 'bad_quarter'],
    ['no instructor', { instructors: [] }, 400, 'bad_instructor'],
    ['five instructors', { instructors: ['A Aa', 'B Bb', 'C Cc', 'D Dd', 'E Ee'] }, 400, 'bad_instructor'],
    ['an instructor that is no name', { instructors: ['Jane Doe', 'http://x'] }, 400, 'bad_instructor'],
    ['slides without a title', { kind: 'slides' }, 400, 'title_required'],
    ['slides with a blank title', { kind: 'slides', title: ' \t ' }, 400, 'title_required'],
    ['slides with a title nobody can see', { kind: 'slides', title: '\u200b\u3164\u202e' }, 400, 'title_required'],
    ['an instructor nobody can see', { instructors: ['\u3164'] }, 400, 'bad_instructor'],
    ['a title over 80 characters', { kind: 'slides', title: 'x'.repeat(81) }, 400, 'bad_title'],
    ['a title with a control character', { kind: 'slides', title: 'Week\u00001' }, 400, 'bad_title'],
    ['a Keynote file', { fileName: 'x.key' }, 400, 'bad_type'],
    ['a deck with macros', { fileName: 'x.pptm' }, 400, 'bad_type'],
    ['a name without an extension', { fileName: 'syllabus' }, 400, 'bad_type'],
    ['a file over the cap', { bytes: 500_000_001 }, 413, 'too_large'],
    ['an unknown course', { newCourse: false }, 409, 'unknown_course'],
    ['no course field', { course: undefined }, 400, 'invalid_request'],
    ['a kind that does not exist', { kind: 'exam' }, 400, 'invalid_request'],
    ['instructors that are no list', { instructors: 'Jane Doe' }, 400, 'invalid_request'],
    ['an empty file', { bytes: 0 }, 400, 'invalid_request'],
    ['half a byte', { bytes: 1.5 }, 400, 'invalid_request'],
    ['a body that is no object', '[]', 400, 'invalid_request'],
    ['a body that is no JSON', '{', 400, 'invalid_request'],
    ['a body over 16 KB', { pad: 'x'.repeat(16 * 1024) }, 413, 'too_large'],
  ])('refuses %s', async (_, fields, status, error) => {
    const { deps, create } = setup();
    expect(await answer(create(fields))).toEqual([status, { error }]);
    expect(deps.db.prepare('SELECT COUNT(*) AS n FROM gallery_files').get()).toEqual({ n: 0 });
  });

  test('says the first thing that is wrong, in the order of the form', async () => {
    const { create } = setup({ freeBytes: () => 0 });
    const wrong: [string, object][] = [
      ['bad_course', { course: '' }],
      ['bad_quarter', { quarter: '' }],
      ['bad_instructor', { instructors: [''] }],
      ['title_required', { kind: 'slides', title: '' }],
      ['bad_type', { fileName: '' }],
      ['too_large', { bytes: 1e9 }],
      ['unknown_course', { newCourse: false }],
      ['full', {}],
    ];
    for (let i = 0; i < wrong.length; i++) {
      const fields = Object.assign({}, ...wrong.slice(i).map(([, f]) => f));
      expect(await (await create(fields)).json()).toEqual({ error: wrong[i]![0] });
    }
  });

  test('five spellings of four people are four people', async () => {
    const { created, row } = setup();
    const id = await created({ instructors: ['Jane Doe', 'Amy Adams', 'DOE, JANE', 'Leo Porter', 'Zed Young'] });
    expect(row(id)!.instructors.map((i) => i.name)).toEqual(['Jane Doe', 'Amy Adams', 'Leo Porter', 'Zed Young']);
  });

  test('a syllabus never has a title, whatever was sent', async () => {
    const { created, row } = setup();
    for (const title of ['My title', 'x'.repeat(500), undefined]) expect(row(await created({ title }))!.title).toBeNull();
  });

  test('takes 60 files in 24 hours from one account', async () => {
    const { clock, create, created, signIn } = setup();
    for (let i = 0; i < 60; i++) await created();
    expect(await answer(create())).toEqual([429, { error: 'daily_limit' }]);
    expect((await create({}, signIn('other@ucsd.edu'))).status).toBe(200);
    clock.t = new Date(start.getTime() + 24 * HOUR - 1);
    expect((await create()).status).toBe(429);
    clock.t = new Date(start.getTime() + 24 * HOUR);
    expect((await create()).status).toBe(200);
  });

  test('counts what one person sends from all accounts that their UCSD account has confirmed', async () => {
    const { deps, create, created, signIn, me } = setup();
    for (let i = 0; i < 60; i++) await created();
    const second = signIn('me@gmail.com');
    openGallery(deps.db, second.id, [whoByGoogle('11'), whoByEmail(me.email)]);
    expect(await answer(create({}, second))).toEqual([429, { error: 'daily_limit' }]);
    openGallery(deps.db, second.id, [whoByGoogle('somebody else')]);
    expect((await create({}, second)).status).toBe(429); // theirs all the same
    openGallery(deps.db, signIn('other@gmail.com').id, [whoByGoogle('other')]);
    expect((await create({}, signIn('other@ucsd.edu'))).status).toBe(200);
  });

  test('takes 6 GB in 24 hours from one account, and says so before saying the disk is full', async () => {
    const free = { bytes: 40e9 };
    const { create, created } = setup({ freeBytes: () => free.bytes });
    for (let i = 0; i < 20; i++) await created({ bytes: 299_999_999 });
    expect((await create({ bytes: 21 })).status).toBe(429);
    await created({ bytes: 20 });
    free.bytes = 0;
    expect(await answer(create({ bytes: 1 }))).toEqual([429, { error: 'daily_limit' }]);
  });

  test('takes nothing that would leave the disk with less than the minimum free, counted twice for the queue copy', async () => {
    const free = { bytes: GALLERY_LIMITS.minFreeBytes + 2 * 5000 - 1 };
    const { create } = setup({ freeBytes: () => free.bytes });
    expect(await answer(create())).toEqual([503, { error: 'full' }]);
    free.bytes += 1;
    expect((await create()).status).toBe(200);
  });
});

describe('which courses are known', () => {
  const asked = { newCourse: undefined };

  test("a course in anybody's pool is, however its code is written", async () => {
    const { deps, create, signIn } = setup();
    pool(deps.db, signIn('other@ucsd.edu').id, 'a', JSON.stringify({ courseCode: 'MATH-020D' }));
    expect((await create(asked)).status).toBe(200);
    expect(await answer(create({ ...asked, course: 'MATH 20E' }))).toEqual([409, { error: 'unknown_course' }]);
    expect((await create({ course: 'MATH 20E', newCourse: true })).status).toBe(200);
  });

  test('the course of a shown file is, that of any other file is not', async () => {
    const { create, stored } = setup();
    await stored('held', fileOf('pdf'), { course: 'CSE 12' });
    await stored('shown', fileOf('pdf', 5001), { course: 'CSE 15L' });
    expect((await create({ ...asked, course: 'CSE 12' })).status).toBe(409);
    expect((await create({ ...asked, course: 'CSE 15L' })).status).toBe(200);
  });

  test('a document no JSON function can read does not hide the others', async () => {
    const { deps, create, signIn } = setup();
    const other = signIn('other@ucsd.edu').id;
    const hostile = [
      `{"courseCode":"MATH 1","x":${'['.repeat(100_000)}${']'.repeat(100_000)}}`, 'not json', '', 'null', '[]', '"MATH 1"',
      '{"courseCode":5}', '{"courseCode":9007199254740992}', '{"courseCode":{"a":1}}', '{"courseCode":null}', `{"courseCode":"${'x'.repeat(100_000)}"}`,
    ];
    hostile.forEach((data, i) => pool(deps.db, other, `a${i}`, data));
    // More than one page of documents, with the one that counts at the end.
    for (let i = 0; i < 500; i++) pool(deps.db, other, `b${i}`, JSON.stringify({ courseCode: `CSE-${i + 1}` }));
    pool(deps.db, other, 'z', JSON.stringify({ courseCode: 'MATH-020D' }));
    expect((await create(asked)).status).toBe(200);
    expect((await create({ ...asked, course: 'CSE 500' })).status).toBe(200);
    expect((await create({ ...asked, course: 'CSE 501' })).status).toBe(409);
  });

  test('the list is read once an hour', async () => {
    const { deps, clock, create, me } = setup();
    expect((await create(asked)).status).toBe(409);
    pool(deps.db, me.id, 'a', JSON.stringify({ courseCode: 'MATH-020D' }));
    clock.t = new Date(start.getTime() + HOUR - 1);
    expect((await create(asked)).status).toBe(409);
    clock.t = new Date(start.getTime() + HOUR);
    expect((await create(asked)).status).toBe(200);
  });
});

describe('sending the file', () => {
  test.each(['pdf', 'doc', 'docx', 'ppt', 'pptx'] as const)('a .%s is stored, printed and handed to the converter', async (ext) => {
    const { created, put, row, onDisk, queued, print, files, queueDir } = setup();
    const file = fileOf(ext, 200_000);
    const id = await created({ fileName: `x.${ext}`, bytes: file.length });
    expect(await answer(put(id, file))).toEqual([200, { status: 'working' }]);
    expect(row(id)).toMatchObject({ state: 'converting', ext, bytes: file.length });
    expect(onDisk(id)).toEqual([`original.${ext}`]);
    expect(readFileSync(files.original(id, ext)).equals(file)).toBe(true);
    expect(print(id)).toBe(createHash('sha256').update(file).digest('hex'));
    expect(queued()).toEqual([`${id}.${ext}`]);
    expect(readFileSync(join(queueDir, 'in', `${id}.${ext}`)).equals(file)).toBe(true);
  });

  test('to an id of another account, or to none, is 404', async () => {
    const { created, put, remove, signIn, row } = setup();
    const id = await created();
    const other = signIn('other@ucsd.edu');
    expect(await answer(put(id, fileOf('pdf'), other))).toEqual([404, { error: 'not_found' }]);
    expect(await answer(remove(id, other))).toEqual([404, { error: 'not_found' }]);
    expect(await answer(put('1b4e28ba-2fa1-41d2-883f-0016d3cca427', fileOf('pdf')))).toEqual([404, { error: 'not_found' }]);
    expect(await answer(remove('nonsense'))).toEqual([404, { error: 'not_found' }]);
    expect(row(id)!.state).toBe('uploading');
  });

  test('a body longer than announced is 413 at the byte too many, one shorter is 400; both leave nothing and may be sent again', async () => {
    const { created, put, row, onDisk } = setup();
    const id = await created();
    const long = byHand();
    const refused = put(id, long.body);
    long.push(fileOf('pdf', 5000));
    long.push(Buffer.from('x')); // and never ends
    expect(await answer(refused)).toEqual([413, { error: 'too_large' }]);
    expect(onDisk(id)).toEqual([]);
    // Said before a byte is read when the length is known.
    expect(await answer(put(id, byHand().body, undefined, { 'Content-Length': '5001' }))).toEqual([413, { error: 'too_large' }]);
    for (const body of [fileOf('pdf', 4999), Buffer.alloc(0), null]) {
      expect(await answer(put(id, body))).toEqual([400, { error: 'incomplete' }]);
      expect(onDisk(id)).toEqual([]);
    }
    expect(row(id)!.state).toBe('uploading');
    expect((await put(id, fileOf('pdf', 5000))).status).toBe(200);
  });

  test('a connection that breaks leaves nothing and the file may be sent again', async () => {
    const { created, put, row, onDisk } = setup();
    const id = await created();
    const sending = byHand();
    const res = put(id, sending.body);
    sending.push(fileOf('pdf', 4000));
    await vi.waitFor(() => expect(onDisk(id)).toEqual(['original.pdf.part']));
    sending.fail();
    expect(await answer(res)).toEqual([400, { error: 'incomplete' }]);
    expect([onDisk(id), row(id)!.state]).toEqual([[], 'uploading']);
    expect((await put(id, fileOf('pdf'))).status).toBe(200);
  });

  test('content that is not what the extension says is 400', async () => {
    const { created, put, onDisk, row } = setup();
    for (const [ext, body] of [
      ['pdf', fileOf('docx')], ['pdf', Buffer.alloc(5000, 'x')], ['docx', fileOf('pdf')], ['pptx', fileOf('ppt')],
      ['doc', fileOf('docx')], ['ppt', fileOf('pdf')], ['docx', Buffer.concat([Buffer.from(' '), fileOf('docx', 4999)])], ['pdf', Buffer.from('tiny')],
    ] as const) {
      const id = await created({ fileName: `x.${ext}`, bytes: body.length });
      expect(await answer(put(id, body)), ext).toEqual([400, { error: 'bad_type' }]);
      expect([onDisk(id), row(id)!.state]).toEqual([[], 'uploading']);
    }
  });

  test('a PDF may start anywhere in the first 1024 bytes, also when they come one at a time', async () => {
    const { created, put } = setup();
    const at = (n: number) => {
      const file = Buffer.alloc(5000, 'x');
      file.write('%PDF-', n);
      return file;
    };
    expect((await put(await created(), at(1019))).status).toBe(200);
    expect((await put(await created(), at(1020))).status).toBe(400);
    const bytewise = byHand();
    const res = put(await created(), bytewise.body);
    for (const byte of at(1019)) bytewise.push(Buffer.from([byte]));
    bytewise.end();
    expect((await res).status).toBe(200);
  });

  test('wrong content is refused on its first bytes, not at the end', async () => {
    const { created, put } = setup();
    const sending = byHand();
    const res = put(await created({ bytes: 500_000_000 }), sending.body);
    sending.push(Buffer.alloc(1024, 'x')); // and never ends
    expect((await res).status).toBe(400);
  });

  test('is not cut off by the hourly sweep, however long after its announcement it comes', async () => {
    const { deps, clock, created, put, row, onDisk } = setup();
    const id = await created();
    clock.t = new Date(start.getTime() + 3 * HOUR);
    const sending = byHand();
    const res = put(id, sending.body);
    sending.push(fileOf('pdf', 4000));
    await vi.waitFor(() => expect(onDisk(id)).toEqual(['original.pdf.part']));
    await sweep(deps);
    expect(row(id)!.state).toBe('uploading');
    sending.push(Buffer.alloc(1000));
    sending.end();
    expect(await answer(res)).toEqual([200, { status: 'working' }]);
    expect(onDisk(id)).toEqual(['original.pdf']);
  });

  test('one file is received once: 409 while it arrives and after', async () => {
    const { created, put, row } = setup();
    const id = await created();
    const sending = byHand();
    const first = put(id, sending.body);
    expect(await answer(put(id, fileOf('pdf')))).toEqual([409, { error: 'already_uploading' }]);
    sending.push(fileOf('pdf'));
    sending.end();
    expect((await first).status).toBe(200);
    expect(await answer(put(id, fileOf('pdf')))).toEqual([409, { error: 'already_uploaded' }]);
    expect(row(id)!.state).toBe('converting');
  });

  test('three files of one account arrive at once, a fourth is refused unread until one of them is done', async () => {
    const { created, put, signIn, row } = setup();
    const three = [byHand(), byHand(), byHand()];
    const sending: Promise<Response>[] = [];
    for (const one of three) sending.push(put(await created(), one.body) as Promise<Response>);
    const fourth = await created();
    const pulled = vi.fn();
    const untouched = new ReadableStream({ pull: pulled }, { highWaterMark: 0 });
    expect(await answer(put(fourth, untouched))).toEqual([429, { error: 'too_many_open' }]);
    expect(pulled).not.toHaveBeenCalled();
    expect(row(fourth)!.state).toBe('uploading');
    // Each account has its own three.
    const other = signIn('other@ucsd.edu');
    expect((await put(await created({}, other), fileOf('pdf'), other)).status).toBe(200);

    three[0]!.fail();
    expect((await sending[0]!).status).toBe(400);
    expect((await put(fourth, fileOf('pdf'))).status).toBe(200);
    for (const one of three.slice(1)) {
      one.push(fileOf('pdf'));
      one.end();
    }
    expect((await Promise.all(sending.slice(1))).map((res) => res.status)).toEqual([200, 200]);
  });

  test('free space is looked at again', async () => {
    const free = { bytes: 40e9 };
    const { created, put, row } = setup({ freeBytes: () => free.bytes });
    const id = await created();
    free.bytes = GALLERY_LIMITS.minFreeBytes + 2 * 5000 - 1;
    expect(await answer(put(id, fileOf('pdf')))).toEqual([503, { error: 'full' }]);
    expect(row(id)!.state).toBe('uploading');
    free.bytes += 1;
    expect((await put(id, fileOf('pdf'))).status).toBe(200);
  });

  describe('with room for one file of 5000 bytes and its copy, but not for two', () => {
    const freeBytes = () => GALLERY_LIMITS.minFreeBytes + 4 * 5000 - 1;

    test.each<[string, (first: ReturnType<typeof byHand>) => void, number]>([
      ['is queued', (first) => { first.push(fileOf('pdf')); first.end(); }, 200],
      ['is refused', (first) => first.push(Buffer.alloc(1024, 'x')), 400],
      ['is cut off', (first) => { first.push(fileOf('pdf', 4000)); first.fail(); }, 400],
    ])('a second upload is refused unread until the first %s', async (_, finish, status) => {
      const { create, created, put, onDisk } = setup({ freeBytes });
      const [id, other] = [await created(), await created()];
      const first = byHand();
      const res = put(id, first.body);
      await vi.waitFor(() => expect(onDisk(id)).toEqual(['original.pdf.part']));
      const pulled = vi.fn();
      const untouched = new ReadableStream({ pull: pulled }, { highWaterMark: 0 });
      expect(await answer(put(other, untouched))).toEqual([503, { error: 'full' }]);
      expect(pulled).not.toHaveBeenCalled();
      expect(await answer(create())).toEqual([503, { error: 'full' }]);
      finish(first);
      expect((await res).status).toBe(status);
      expect((await create()).status).toBe(200);
      expect((await put(other, fileOf('pdf'))).status).toBe(200);
    });

    test('a file that has arrived counts until its copy is in the queue', async () => {
      let second: Promise<Response> | undefined;
      let send: (() => Promise<Response>) | undefined;
      const s = setup({
        freeBytes,
        // Asked for the time when the first file is about to be recorded, which is before it is copied.
        now: () => {
          if (send && s.onDisk(id).includes('original.pdf')) {
            const once = send;
            send = undefined; // sending asks for the time too
            second = once();
          }
          return start;
        },
      });
      const [id, other] = [await s.created(), await s.created()];
      send = async () => s.put(other, fileOf('pdf'));
      expect((await s.put(id, fileOf('pdf'))).status).toBe(200);
      expect(await answer(second!)).toEqual([503, { error: 'full' }]);
      expect((await s.put(other, fileOf('pdf'))).status).toBe(200);
    });
  });

  test('needs what announcing it needed: UCSD access, then no ban, before the body is read', async () => {
    const { deps, created, put, onDisk, row, signIn, me } = setup();
    const id = await created();
    const pulled = vi.fn();
    const untouched = () => new ReadableStream({ pull: pulled }, { highWaterMark: 0 });
    ban(deps.db, 'email:me@ucsd.edu');
    // Their UCSD account has confirmed another account since.
    openGallery(deps.db, signIn('me@gmail.com').id, [whoByEmail(me.email)]);
    expect(await answer(put(id, untouched()))).toEqual([403, { error: 'ucsd_only' }]);
    openGalleryByAddress(deps.db, me.id);
    expect(await answer(put(id, untouched()))).toEqual([403, { error: 'uploads_off' }]);
    expect(pulled).not.toHaveBeenCalled();
    expect([onDisk(id), row(id)!.state]).toEqual([[], 'uploading']);
  });

  test.each([false, true])('a ban while the file arrives stops it at the end, account deleted after it: %s', async (deleted) => {
    const { deps, created, put, onDisk, queued, print, row, me } = setup();
    const id = await created();
    const sending = byHand();
    const res = put(id, sending.body);
    sending.push(fileOf('pdf', 4000));
    await vi.waitFor(() => expect(onDisk(id)).toEqual(['original.pdf.part']));
    ban(deps.db, 'email:me@ucsd.edu');
    if (deleted) deps.db.prepare('DELETE FROM users WHERE id = ?').run(me.id);
    sending.push(Buffer.alloc(1000));
    sending.end();
    expect(await answer(res)).toEqual([403, { error: 'uploads_off' }]);
    expect([onDisk(id), queued(), print(id), row(id)!.state]).toEqual([[], [], undefined, 'uploading']);
  });

  test('an account deleted meanwhile does not stop its file', async () => {
    const { deps, created, put, me, row, queued } = setup();
    const id = await created();
    const sending = byHand();
    const res = put(id, sending.body);
    sending.push(fileOf('pdf', 4000));
    deps.db.prepare('DELETE FROM users WHERE id = ?').run(me.id);
    sending.push(Buffer.alloc(1000));
    sending.end();
    expect(await answer(res)).toEqual([200, { status: 'working' }]);
    expect(row(id)).toMatchObject({ state: 'converting', uploader_id: null });
    expect(queued()).toEqual([`${id}.pdf`]);
  });

  test('a queue that cannot take the file is logged by id, and the upload stands', async () => {
    const { created, put, row, onDisk, queueDir, me } = setup();
    writeFileSync(queueDir, 'a file where the directory should be');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const id = await created();
    expect(await answer(put(id, fileOf('pdf')))).toEqual([200, { status: 'working' }]);
    expect(row(id)!.state).toBe('converting');
    expect(onDisk(id)).toEqual(['original.pdf']);
    expect(log).toHaveBeenCalledTimes(1);
    const line = String(log.mock.calls[0]);
    expect(line).toContain(id);
    for (const secret of [me.id, me.email, 'My name', dir]) expect(line).not.toContain(secret);
    log.mockRestore();
  });
});

describe('a file whose bytes are already here', () => {
  test('in the same place, with no new name: merged at once', async () => {
    const { created, put, stored, row, onDisk, queued, print } = setup();
    const file = fileOf('pdf');
    const shown = await stored('shown', file, { kind: 'slides', title: 'Lecture 1', instructors: ['Jane Doe', 'Leo Porter'] });
    const queuedBefore = queued();
    const id = await created({ kind: 'slides', title: 'Another title', instructors: ['Jane Q. Doe'] });
    expect(await answer(put(id, file))).toEqual([200, { status: 'working' }]);
    expect(row(id)).toMatchObject({ state: 'merged', merged_into: shown, reason: null });
    expect(row(shown)).toMatchObject({ title: 'Lecture 1', instructors: [{ name: 'Jane Doe' }, { name: 'Leo Porter' }] });
    expect(onDisk(id)).toEqual([]);
    expect(print(id)).toBe(print(shown));
    expect(queued()).toEqual(queuedBefore);
    expect(onDisk(shown)).toEqual(['original.pdf', 'pages']);
  });

  test.each<[string, GalleryState, object]>([
    ['another quarter', 'shown', { quarter: 'FA25' }],
    ['another course', 'shown', { course: 'CSE 12' }],
    ['another kind', 'shown', { kind: 'slides', title: 'Week 1' }],
    ['nobody in common', 'shown', { instructors: ['Leo Porter'] }],
    ['a file that is not shown', 'held', {}],
    ['a file that has failed', 'failed', {}],
  ])('%s: a file of its own', async (_, state, fields) => {
    const { created, put, stored, row } = setup();
    const file = fileOf('pdf');
    const first = await stored(state, file);
    const id = await created(fields);
    expect(await answer(put(id, file))).toEqual([200, { status: 'working' }]);
    expect(row(id)).toMatchObject({ state: 'converting', merged_into: null });
    expect(row(first)!.instructors).toHaveLength(1);
  });

  test.each<[string, GalleryState, string | null, GalleryState]>([
    ['is hidden', 'hidden', null, 'converting'],
    ['was refused by the owner', 'refused', null, 'converting'],
    ['was refused as a copy of a blocked one', 'refused', 'taken_down', 'merged'],
  ])('shown in this place, while one elsewhere %s', async (_, state, reason, expected) => {
    const { deps, clock, created, put, stored, row } = setup();
    const file = fileOf('pdf');
    const elsewhere = await stored('held', file, { course: 'CSE 12' });
    const shown = await stored('shown', file);
    setState(deps.db, elsewhere, ['held'], state, { reason }, clock.t);
    const id = await created();
    expect((await put(id, file)).status).toBe(200);
    expect(row(id)).toMatchObject({ state: expected, merged_into: expected === 'merged' ? shown : null });
  });

  test('in the same place, with a name the shown one does not have: it goes the whole way, as nobody has looked at that name', async () => {
    const { created, put, stored, row, queued } = setup();
    const file = fileOf('pdf');
    const shown = await stored('shown', file);
    const id = await created({ instructors: ['Jane Doe', 'Total Moron'] });
    expect(await answer(put(id, file))).toEqual([200, { status: 'working' }]);
    expect(row(id)).toMatchObject({ state: 'converting', merged_into: null });
    expect(queued()).toContain(`${id}.pdf`);
    expect(row(shown)!.instructors.map((i) => i.name)).toEqual(['Jane Doe']);
  });

  test('in the same place, but its pages are gone: a file of its own, which goes the whole way', async () => {
    const { created, put, stored, row, queued, files } = setup();
    const file = fileOf('pdf');
    const lost = await stored('shown', file);
    rmSync(files.pagesDir(lost), { recursive: true });
    const id = await created();
    expect(await answer(put(id, file))).toEqual([200, { status: 'working' }]);
    expect(row(id)).toMatchObject({ state: 'converting', merged_into: null });
    expect(queued()).toContain(`${id}.pdf`);
  });

  test('taken down anywhere: refused, even when it is also shown in this place', async () => {
    const { created, put, stored, row, onDisk, print } = setup();
    const file = fileOf('pdf');
    const shown = await stored('shown', file);
    await stored('blocked', file, { course: 'CSE 12', instructors: ['Leo Porter'] });
    const id = await created({ instructors: ['Jane Doe', 'Amy Adams'] });
    expect(await answer(put(id, file))).toEqual([200, { status: 'refused' }]);
    expect(row(id)).toMatchObject({ state: 'refused', reason: 'taken_down', merged_into: null });
    expect(onDisk(id)).toEqual([]);
    expect(print(id)).toBe(print(shown));
    expect(row(shown)!.instructors).toHaveLength(1);
  });
});

test.each<[GalleryState, string, object]>([
  ['blocked', 'refused', { state: 'refused', reason: 'taken_down' }],
  ['hidden', 'working', { state: 'converting' }],
  ['shown', 'working', { state: 'converting' }],
])('bytes merged into another file that is now %s: %s', async (state, status, expected) => {
  const { deps, clock, created, put, stored, row, onDisk } = setup();
  const file = fileOf('pdf');
  const last = await stored(state, fileOf('pdf', 5000, 'b'));
  const first = await stored('shown', file);
  setState(deps.db, first, ['shown'], 'merged', { merged_into: last }, clock.t);
  const id = await created({ course: 'CSE 12' });
  expect(await answer(put(id, file))).toEqual([200, { status }]);
  expect(row(id)).toMatchObject(expected);
  expect(onDisk(id)).toEqual(state === 'blocked' ? [] : ['original.pdf']);
});

describe('giving an upload up', () => {
  test('removes a file that has not arrived, and only such a one', async () => {
    const { created, put, remove, row, onDisk } = setup();
    const id = await created();
    expect(await answer(remove(id))).toEqual([200, { ok: true }]);
    expect(row(id)).toBeNull();
    expect((await put(id, fileOf('pdf'))).status).toBe(404);
    const sent = await created();
    await put(sent, fileOf('pdf'));
    expect(await answer(remove(sent))).toEqual([409, { error: 'already_uploaded' }]);
    expect(onDisk(sent)).toEqual(['original.pdf']);
  });

  test('takes along what a crash left of it on the disk', async () => {
    const { created, remove, row, onDisk, files } = setup();
    const id = await created();
    mkdirSync(join(files.original(id, 'pdf'), '..'), { recursive: true });
    writeFileSync(`${files.original(id, 'pdf')}.part`, 'half of it');
    expect(await answer(remove(id))).toEqual([200, { ok: true }]);
    expect([row(id), onDisk(id)]).toEqual([null, []]);
  });

  test('stops the file that is arriving', async () => {
    const { created, put, remove, row, onDisk, queued } = setup();
    const id = await created();
    const sending = byHand();
    const res = put(id, sending.body);
    sending.push(fileOf('pdf', 4000)); // and then stalls
    await vi.waitFor(() => expect(onDisk(id)).toEqual(['original.pdf.part']));
    expect((await remove(id)).status).toBe(200);
    expect((await res).status).toBe(400);
    expect([row(id), onDisk(id), queued()]).toEqual([null, [], []]);
  });
});

test('with the gallery off there is nothing to upload to', async () => {
  const { deps, create, created, put, remove } = setup();
  const id = await created();
  deps.config.gallery.enabled = false;
  for (const res of [create(), put(id, fileOf('pdf')), remove(id)]) expect(await answer(res)).toEqual([404, { error: 'not_found' }]);
});

test('uploadStatus names every state the uploader can meet', () => {
  const states: GalleryState[] = ['uploading', 'converting', 'checking', 'held', 'asking', 'shown', 'merged', 'hidden', 'blocked', 'refused', 'failed'];
  expect(states.map(uploadStatus)).toEqual([
    'working', 'working', 'working', 'review', 'question', 'done', 'done', 'removed', 'removed', 'refused', 'failed',
  ]);
});

describe('over a real connection', () => {
  let server: Server | undefined;
  afterEach(() => {
    server?.closeAllConnections();
    server?.close();
  });

  async function listening(over?: Partial<Deps>) {
    const s = setup(over);
    server = serve({ fetch: s.app.fetch, port: 0, hostname: '127.0.0.1' }) as Server;
    await once(server, 'listening');
    const port = (server.address() as AddressInfo).port;
    const open = (id: string, headers: Record<string, string | number> = {}, agent?: Agent) =>
      request({
        port, method: 'PUT', path: `/api/gallery/uploads/${id}/file`, agent: agent ?? false,
        headers: { Origin: ORIGIN, 'Content-Type': 'application/octet-stream', Cookie: s.me.cookie, ...headers },
      });
    return { ...s, open, port };
  }

  async function read(res: IncomingMessage): Promise<unknown> {
    let text = '';
    for await (const d of res) text += d;
    return JSON.parse(text);
  }

  test('a refusal reaches a client that is still sending, and the connection ends', async () => {
    const { created, me, port } = await listening();
    const chunked = (piece: Buffer) => Buffer.concat([Buffer.from(`${piece.length.toString(16)}\r\n`), piece, Buffer.from('\r\n')]);
    const cases: [string, string, { cookie?: string; origin?: string; length?: number; first?: Buffer }][] = [
      ['413 Payload Too Large', 'too_large', {}], // found out on the way
      ['413 Payload Too Large', 'too_large', { length: 100_000_000 }],
      ['400 Bad Request', 'bad_type', { first: Buffer.alloc(64_000, 'x') }],
      ['403 Forbidden', 'forbidden', { origin: 'https://evil.com' }],
      ['401 Unauthorized', 'unauthorized', { cookie: 'x=1' }],
    ];
    await Promise.all(cases.map(async ([status, error, { cookie = me.cookie, origin = ORIGIN, length, first = fileOf('pdf', 64_000) }]) => {
      const id = await created({ bytes: 100_000 });
      // A bare socket, which goes on sending whatever it is told.
      const socket = connect(port, '127.0.0.1');
      let answered = '';
      let sentAfter = 0;
      socket.on('error', () => {}).on('data', (d) => (answered += d));
      const closed = new Promise((done) => socket.on('close', done));
      const frame = length ? (piece: Buffer) => piece : chunked;
      socket.write(
        `PUT /api/gallery/uploads/${id}/file HTTP/1.1\r\nHost: x\r\nOrigin: ${origin}\r\nCookie: ${cookie}\r\n` +
          `Content-Type: application/octet-stream\r\n${length ? `Content-Length: ${length}` : 'Transfer-Encoding: chunked'}\r\n\r\n`,
      );
      socket.write(frame(first));
      const sending = setInterval(() => {
        if (answered) sentAfter++;
        socket.write(frame(Buffer.alloc(64_000)));
      }, 10);
      await closed;
      clearInterval(sending);
      expect(answered, error).toMatch(new RegExp(`^HTTP/1.1 ${status}\r\n`));
      expect(answered.endsWith(`{"error":"${error}"}`), error).toBe(true);
      expect(sentAfter, error).toBeGreaterThan(0);
    }));
  });

  test('after a small refused file the same connection takes the next request', async () => {
    const { created, open } = await listening();
    const agent = new Agent({ keepAlive: true, maxSockets: 1 });
    const send = async (id: string, body: Buffer) => {
      const req = open(id, { 'Content-Length': body.length }, agent);
      req.end(body);
      const [res] = (await once(req, 'response')) as [IncomingMessage];
      return [res.statusCode, await read(res), req.reusedSocket];
    };
    const size = 500_000;
    const id = await created({ bytes: size });
    expect(await send(id, Buffer.alloc(size, 'x'))).toEqual([400, { error: 'bad_type' }, false]);
    expect(await send(id, fileOf('pdf', size))).toEqual([200, { status: 'working' }, true]);
    agent.destroy();
  });

  test('a body that ends early is incomplete, and giving the upload up ends the one still arriving', async () => {
    const { created, open, remove, onDisk, row } = await listening();
    const id = await created();
    const short = open(id);
    short.end(fileOf('pdf', 4999));
    const [res] = (await once(short, 'response')) as [IncomingMessage];
    expect([res.statusCode, await read(res)]).toEqual([400, { error: 'incomplete' }]);

    const stalled = open(id);
    const ended = new Promise((done) => stalled.on('error', () => {}).on('close', done));
    stalled.write(fileOf('pdf', 4000));
    await vi.waitFor(() => expect(onDisk(id)).toEqual(['original.pdf.part']));
    expect((await remove(id)).status).toBe(200);
    await ended;
    await vi.waitFor(() => expect(onDisk(id)).toEqual([]));
    expect(row(id)).toBeNull();
  });

  test('a connection that is gone before the first byte is read does not keep the file taken', async () => {
    let incoming: IncomingMessage | undefined;
    // The last thing asked before the body: the connection goes while the partial file is being opened.
    const { created, open, put } = await listening({
      freeBytes: () => {
        queueMicrotask(() => incoming?.destroy());
        return 40e9;
      },
    });
    const id = await created();
    server!.on('request', (req) => void (incoming = req));
    const req = open(id);
    const ended = new Promise((done) => req.on('error', () => {}).on('close', done));
    req.write(fileOf('pdf', 4000));
    await ended;
    await vi.waitFor(async () => expect((await put(id, fileOf('pdf'))).status).toBe(200));
  });

  test.each(['while the file is written', 'before its first byte'])('a disk that fails %s is no fault of the client: 500, logged by id, and the file may be sent again', async (when) => {
    const { created, open, put, onDisk, row, files } = await listening();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const id = await created();
    const handles = await openFile(import.meta.filename);
    const append = vi.spyOn(Object.getPrototypeOf(handles) as typeof handles, 'appendFile');
    await handles.close();
    if (when.startsWith('while')) {
      append.mockImplementation(async () => {
        await sleep(30); // by now the body has been read to its end
        throw Object.assign(new Error('SECRET'), { code: 'ENOSPC' });
      });
    } else writeFileSync(join(files.original(id, 'pdf'), '../..'), 'a file where the directory should be');
    try {
      const req = open(id, { 'Content-Length': 5000 });
      req.end(fileOf('pdf'));
      const [res] = (await once(req, 'response')) as [IncomingMessage];
      expect([res.statusCode, await read(res)]).toEqual([500, { error: 'server' }]);
      expect(log.mock.calls).toEqual([[expect.stringMatching(new RegExp(`^Gallery: ${id} failed: E[A-Z]+$`))]]);
    } finally {
      append.mockRestore();
      log.mockRestore();
    }
    if (!when.startsWith('while')) return;
    expect([onDisk(id), row(id)!.state]).toEqual([[], 'uploading']);
    expect((await put(id, fileOf('pdf'))).status).toBe(200);
  });

  test('a client that hangs up leaves nothing, and may send the file again', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { created, open, put, onDisk, row } = await listening();
    const id = await created();
    const req = open(id, { 'Content-Length': 5000 });
    req.on('error', () => {});
    req.write(fileOf('pdf', 4000));
    await vi.waitFor(() => expect(onDisk(id)).toEqual(['original.pdf.part']));
    req.destroy();
    await vi.waitFor(() => expect(onDisk(id)).toEqual([]));
    expect(row(id)!.state).toBe('uploading');
    expect((await put(id, fileOf('pdf'))).status).toBe(200);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});

test('50 MB pass through the server in under 30 MB of memory', async () => {
  // In a process of its own: the memory of the one running the tests moves by more than that by itself.
  const dbPath = join(dir, 'test.db');
  const db = openDb(dbPath);
  const now = new Date();
  const { id: userId, email } = createUser(db, { email: 'me@ucsd.edu', verified: true }, now);
  openGalleryByAddress(db, userId);
  const cookie = `tp_session=${createSession(db, userId, now)}`;
  db.close();
  const child = fork(join(import.meta.dirname, 'upload-memory.fixture.ts'), {
    cwd: join(import.meta.dirname, '../..'),
    execArgv: ['--import', 'tsx'],
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    env: {
      ...process.env, TP_ORIGIN: ORIGIN, TP_DB_PATH: dbPath, TP_MAIL_TRANSPORT: 'memory', TP_RMP_REFRESH: 'off', TP_PORT: '0',
      TP_GALLERY: 'on', TP_GALLERY_DIR: join(dir, 'files'), TP_GALLERY_QUEUE: join(dir, 'queue'),
    },
  });
  try {
    const [{ port }] = (await once(child, 'message')) as [{ port: number }];
    const base = `http://127.0.0.1:${port}/api/gallery/uploads`;
    const headers = { Origin: ORIGIN, Cookie: cookie };
    const bytes = 50_000_000;
    const res = await fetch(base, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ course: 'MATH 20D', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], fileName: 'x.pdf', bytes, newCourse: true }),
    });
    const { id } = (await res.json()) as { id: string };

    child.send('watch');
    const req = request({ port, method: 'PUT', path: `/api/gallery/uploads/${id}/file`, headers: { ...headers, 'Content-Type': 'application/octet-stream' } });
    const response = once(req, 'response') as Promise<[IncomingMessage]>;
    for (let sent = 0; sent < bytes; sent += 100_000) {
      if (!req.write(sent ? Buffer.alloc(100_000) : fileOf('pdf', 100_000))) await once(req, 'drain');
    }
    req.end();
    const [answered] = await response;
    expect(answered.statusCode).toBe(200);
    answered.resume();
    child.send('report');
    const [{ grownBy }] = (await once(child, 'message')) as [{ grownBy: number }];
    expect(grownBy).toBeLessThan(30_000_000);
  } finally {
    child.kill();
    await once(child, 'exit');
  }
}, 30_000);

const listOf = async (s: ReturnType<typeof setup>, who = s.me) => {
  const res = await s.app.request('/api/gallery/uploads', { headers: { Cookie: who.cookie } });
  expect(res.status).toBe(200);
  return ((await res.json()) as { uploads: Record<string, unknown>[] }).uploads;
};
const questionsOf = async (s: ReturnType<typeof setup>) => {
  const res = await s.app.request('/api/gallery/access', { headers: { Cookie: s.me.cookie } });
  return ((await res.json()) as { questions: number }).questions;
};
const answerTo = (s: ReturnType<typeof setup>, id: string) =>
  s.app.request(`/api/gallery/uploads/${id}/answer`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Cookie: s.me.cookie },
    body: JSON.stringify({ course: 'MATH 20D', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], newCourse: true }),
  });
/** A file that waits for its uploader to answer. */
async function inQuestion(s: ReturnType<typeof setup>, fill = 'a', who = s.me) {
  const id = await s.stored('asking', fileOf('pdf', 5000, fill), {}, who);
  s.deps.db.prepare('UPDATE gallery_files SET question = ? WHERE id = ?').run('{"quarter":{"said":"FA25"}}', id);
  return id;
}

describe('taking back a file that is asked about', () => {
  test('ends it, deletes what is on the disk, and stops listing and counting the question', async () => {
    const s = setup();
    const id = await inQuestion(s);
    const other = await inQuestion(s, 'b');
    expect(await questionsOf(s)).toBe(2);
    expect(await answer(s.remove(id))).toEqual([200, { ok: true }]);
    expect(s.row(id)).toMatchObject({ state: 'failed', reason: 'withdrawn', question: null });
    expect(s.onDisk(id)).toEqual([]);
    expect((await listOf(s)).map((u) => u.id)).toEqual([other]);
    expect(await questionsOf(s)).toBe(1);
    expect(await answer(answerTo(s, id))).toEqual([409, { error: 'not_asking' }]);
    expect(await answer(s.remove(id))).toEqual([409, { error: 'already_uploaded' }]);
  });

  test("somebody else's is not there, and goes on being asked about", async () => {
    const s = setup();
    const id = await inQuestion(s);
    const before = s.row(id);
    expect(await answer(s.remove(id, s.signIn('other@ucsd.edu')))).toEqual([404, { error: 'not_found' }]);
    expect(s.row(id)).toEqual(before);
    expect(s.onDisk(id)).toEqual(['original.pdf', 'pages']);
  });

  test('of taking it back and answering at once, one counts', async () => {
    const s = setup();
    const id = await inQuestion(s);
    const replies = await Promise.all([answerTo(s, id), s.remove(id)]);
    expect(replies.map((r) => r.status).sort()).toEqual([200, 409]);
    const took = replies[1]!.status === 200;
    expect(s.row(id)!.state).toBe(took ? 'failed' : 'shown');
    expect(s.onDisk(id).includes('pages')).toBe(!took);
  });

  test('it still counts against the day', async () => {
    const s = setup();
    const id = await inQuestion(s);
    for (let i = 1; i < 60; i++) await s.created();
    expect((await s.remove(id)).status).toBe(200);
    expect(await answer(s.create())).toEqual([429, { error: 'daily_limit' }]);
  });

  test.each<GalleryState>(['converting', 'checking', 'held', 'shown', 'merged', 'hidden', 'blocked', 'refused', 'failed'])(
    'a file that is %s stays as it is',
    async (state) => {
      const s = setup();
      const id = await s.created();
      await s.put(id, fileOf('pdf'));
      if (state !== 'converting') setState(s.deps.db, id, ['converting'], state, {}, s.clock.t);
      const before = s.row(id);
      expect(await answer(s.remove(id))).toEqual([409, { error: 'already_uploaded' }]);
      expect(s.row(id)).toEqual(before);
      expect(s.onDisk(id)).toEqual(['original.pdf']);
    },
  );
});

describe('a copy that was merged on arrival', () => {
  const at = (s: ReturnType<typeof setup>, ms: number) => (s.clock.t = new Date(start.getTime() + ms));
  const statusOf = async (s: ReturnType<typeof setup>, id: string) => (await listOf(s)).find((u) => u.id === id)!.status;
  async function copy(s: ReturnType<typeof setup>) {
    const shown = await s.stored('shown', fileOf('pdf'), {}, s.signIn('other@ucsd.edu'));
    const id = await s.created();
    return { shown, id };
  }
  const whole = async (res: Response | Promise<Response>) => {
    const it = await res;
    return { status: it.status, headers: Object.fromEntries(it.headers), body: await it.text() };
  };

  test('takes a minute from the merge, not from the start of the upload', async () => {
    const s = setup();
    const { id } = await copy(s);
    at(s, HOUR); // a large file, long in arriving
    expect(await answer(s.put(id, fileOf('pdf')))).toEqual([200, { status: 'working' }]);
    expect(s.row(id)!.state).toBe('merged');
    at(s, HOUR + 59_000);
    expect(await statusOf(s, id)).toBe('working');
    at(s, HOUR + 61_000);
    expect(await statusOf(s, id)).toBe('done');
  });

  test('goes on reading done when the file that stands is replaced', async () => {
    const s = setup();
    const { shown, id } = await copy(s);
    await s.put(id, fileOf('pdf'));
    const better = await s.stored('shown', fileOf('pdf', 5000, 'b'), { quarter: 'FA25' });
    at(s, HOUR);
    // As a publication does it.
    s.deps.db.prepare('UPDATE gallery_files SET merged_into = ? WHERE merged_into = ?').run(better, shown);
    setState(s.deps.db, shown, ['shown'], 'merged', { merged_into: better }, s.clock.t);
    expect(await statusOf(s, id)).toBe('done');
  });

  test('one that was converted before it was merged reads done at once', async () => {
    const s = setup();
    const shown = await s.stored('shown', fileOf('pdf'));
    const id = await s.stored('checking', fileOf('pdf', 5000, 'b'));
    setState(s.deps.db, id, ['checking'], 'merged', { merged_into: shown }, s.clock.t);
    expect(await statusOf(s, id)).toBe('done');
  });

  test.each(['shown', 'hidden'] as const)('answers its uploader as a file in converting does, the one it went into %s', async (then) => {
    const s = setup();
    const { shown, id } = await copy(s);
    const fresh = await s.created({ quarter: 'FA25' });
    expect(await whole(s.put(id, fileOf('pdf')))).toEqual(await whole(s.put(fresh, fileOf('pdf', 5000, 'b'))));
    expect([s.row(id)!.state, s.row(fresh)!.state]).toEqual(['merged', 'converting']);
    if (then === 'hidden') setState(s.deps.db, shown, ['shown'], 'hidden', {}, s.clock.t);

    for (const ask of [
      (file: string) => s.put(file, fileOf('pdf')),
      (file: string) => s.remove(file),
      (file: string) => answerTo(s, file),
      (file: string) => s.app.request(`/api/gallery/files/${file}`, { headers: { Cookie: s.me.cookie } }),
    ]) {
      expect(await whole(ask(id))).toEqual(await whole(ask(fresh)));
    }
    const listed = await listOf(s);
    const of = (file: string) => ({ ...listed.find((u) => u.id === file)!, id: 0, quarter: 0 });
    expect(of(id)).toEqual(of(fresh));
    expect(await questionsOf(s)).toBe(0);
  });
});

describe('what became of the uploads', () => {
  const list = listOf;

  test('a merged upload reads like a shown one, also once the file it went into is hidden', async () => {
    const s = setup();
    const other = s.signIn('other@ucsd.edu');
    const theirs = await s.stored('shown', fileOf('pdf'), {}, other);
    const merged = await s.created();
    await s.put(merged, fileOf('pdf'));
    expect(s.row(merged)!.state).toBe('merged');
    s.clock.t = new Date(start.getTime() + 61_000);
    const shown = await s.stored('shown', fileOf('pdf', 5000, 'b'), { quarter: 'FA25' });

    const uploads = await list(s);
    const of = (id: string) => uploads.find((u) => u.id === id)!;
    const labels = { course: 'MATH 20D', kind: 'syllabus', title: null, instructors: ['Jane Doe'], format: 'pdf', status: 'done' };
    expect(of(merged)).toEqual({ id: merged, quarter: 'WI26', ...labels });
    expect(of(shown)).toEqual({ id: shown, quarter: 'FA25', ...labels });
    expect(uploads).toHaveLength(2);

    setState(s.deps.db, theirs, ['shown'], 'hidden', {}, s.clock.t);
    expect((await list(s)).find((u) => u.id === merged)).toEqual({ ...of(merged), status: 'removed' });
  });

  test('says which format each file had, by which the page can advise another', async () => {
    const s = setup();
    for (const ext of ['doc', 'ppt', 'pptx'] as const) await s.stored('failed', fileOf(ext), { fileName: `My secret name.${ext.toUpperCase()}` });
    const uploads = await list(s);
    expect(uploads.map((u) => u.format)).toEqual(['pptx', 'ppt', 'doc']);
    expect(JSON.stringify(uploads)).not.toContain('secret');
  });

  test('gives a reason only for what was decided against, and a question only while it is open', async () => {
    const s = setup();
    const question = { quarter: { said: 'FA25' } };
    const states: GalleryState[] = ['held', 'refused', 'failed', 'asking', 'shown'];
    const ids: string[] = [];
    for (const [i, state] of states.entries()) {
      const id = await s.stored(state, fileOf('pdf', 5000, String(i)));
      s.deps.db.prepare("UPDATE gallery_files SET reason = 'why', question = ? WHERE id = ?").run(JSON.stringify(question), id);
      ids.push(id);
    }
    const uploads = await list(s);
    const told = ids.map((id) => {
      const { status, reason, question } = uploads.find((u) => u.id === id)!;
      return { status, reason, question };
    });
    expect(told).toStrictEqual([
      { status: 'review', reason: undefined, question: undefined },
      { status: 'refused', reason: 'why', question: undefined },
      { status: 'failed', reason: 'why', question: undefined },
      { status: 'question', reason: undefined, question },
      { status: 'done', reason: undefined, question: undefined },
    ]);
  });

  test('lists the own files of the last 30 days that have arrived, newest first', async () => {
    const s = setup();
    const at = (daysAgo: number) => (s.clock.t = new Date(start.getTime() - daysAgo * 24 * HOUR));
    at(31);
    await s.stored('shown', fileOf('pdf', 5000, 'a'));
    at(29);
    const older = await s.stored('shown', fileOf('pdf', 5000, 'b'));
    at(1);
    const newer = await s.stored('checking', fileOf('pdf', 5000, 'c'));
    at(0);
    await s.created();
    expect((await list(s)).map((u) => [u.id, u.status])).toEqual([[newer, 'working'], [older, 'done']]);
    expect(await list(s, s.signIn('other@ucsd.edu'))).toEqual([]);
  });

  test('needs a session and UCSD access', async () => {
    const s = setup();
    expect(await answer(s.app.request('/api/gallery/uploads'))).toEqual([401, { error: 'unauthorized' }]);
    const gmail = s.signIn('someone@gmail.com');
    expect(await answer(s.app.request('/api/gallery/uploads', { headers: { Cookie: gmail.cookie } }))).toEqual([403, { error: 'ucsd_only' }]);
  });
});

describe('answering the question', () => {
  const placement = { course: 'cse 12', quarter: 'FA25', kind: 'slides', instructors: ['Porter, Leo'], title: ' Week  1 ', newCourse: true };

  async function asking(over?: Partial<Deps>, fields: object = { kind: 'slides', title: 'Week 1', instructors: ['Leo Porter'] }) {
    const s = setup(over);
    const id = await s.stored('asking', fileOf('pdf'), fields);
    s.deps.db.prepare('UPDATE gallery_files SET question = ? WHERE id = ?').run('{"quarter":{"said":"FA25"}}', id);
    const reply = (fields: object | string = {}, who: { cookie: string } | null = s.me, file = id) =>
      s.app.request(`/api/gallery/uploads/${file}/answer`, {
        method: 'POST',
        headers: { Origin: ORIGIN, 'Content-Type': 'application/json', ...(who && { Cookie: who.cookie }) },
        body: typeof fields === 'string' ? fields : JSON.stringify({ ...placement, ...fields }),
      });
    return { ...s, id, reply };
  }

  test('publishes the file under the new labels and does not ask again', async () => {
    const s = await asking();
    expect(await answer(s.reply())).toEqual([200, { status: 'done' }]);
    expect(s.row(s.id)).toMatchObject({
      course: 'CSE 12', quarter: 'FA25', kind: 'slides', title: 'Week 1', state: 'shown', confirmed: 1, question: null,
      instructors: [{ key: 'leo porter', name: 'Leo Porter' }],
    });
    expect(await answer(s.reply())).toEqual([409, { error: 'not_asking' }]);
  });

  test.each<[string, object, object]>([
    ['another title', { title: 'Professor Doe takes bribes' }, { title: 'Professor Doe takes bribes' }],
    ['another name', { instructors: ['Total Moron'] }, { instructors: [{ key: 'total moron', name: 'Total Moron' }] }],
    ['one name more', { instructors: ['Leo Porter', 'Amy Adams'] }, {}],
    ['a name with other initials', { instructors: ['Leo F. U. Porter'] }, {}],
  ])('with %s sends the file through the review again, and does not ask again', async (_, fields, stored) => {
    const s = await asking();
    expect(await answer(s.reply(fields))).toEqual([200, { status: 'working' }]);
    expect(s.row(s.id)).toMatchObject({ state: 'checking', course: 'CSE 12', quarter: 'FA25', confirmed: 1, question: null, ...stored });
    expect(await answer(s.reply())).toEqual([409, { error: 'not_asking' }]);

    // As the converter had left it.
    for (const [path, content] of [[s.files.sheet(s.id, 1), 'sheet'], [s.files.text(s.id), 'text']] as const) {
      mkdirSync(join(path, '..'), { recursive: true });
      writeFileSync(path, content);
    }
    const review = vi.fn(async () => ({ pass: true }) as const);
    await tick(s.deps, review);
    const { title, instructors } = s.row(s.id)!;
    expect(review.mock.calls).toEqual([[expect.objectContaining({ course: 'CSE 12', kind: 'slides', title, instructors: instructors.map((i) => i.name) })]]);
    expect(s.row(s.id)!.state).toBe('shown');
  });

  test('that turns slides into a syllabus loses the title, which nobody has to look at', async () => {
    const s = await asking();
    expect(await answer(s.reply({ kind: 'syllabus' }))).toEqual([200, { status: 'done' }]);
    expect(s.row(s.id)).toMatchObject({ state: 'shown', kind: 'syllabus', title: null });
    const other = await asking(undefined, { instructors: ['Leo Porter'] });
    expect(await answer(other.reply())).toEqual([200, { status: 'working' }]); // the other way round it has a new one
  });

  test('of two answers at once, one counts', async () => {
    const s = await asking();
    const replies = await Promise.all([s.reply(), s.reply({ quarter: 'WI25' })]);
    expect(replies.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(s.row(s.id)!.quarter).toBe(replies[0]!.status === 200 ? 'FA25' : 'WI25');
  });

  test.each<[string, object | string, number, string]>([
    ['a course that is none', { course: 'nonsense' }, 400, 'bad_course'],
    ['a quarter that is none', { quarter: 'x' }, 400, 'bad_quarter'],
    ['no instructor', { instructors: [] }, 400, 'bad_instructor'],
    ['slides without a title', { title: '' }, 400, 'title_required'],
    ['an unknown course', { newCourse: false }, 409, 'unknown_course'],
    ['a body that is no JSON', '{', 400, 'invalid_request'],
    ['a body over 16 KB', { pad: 'x'.repeat(16 * 1024) }, 413, 'too_large'],
  ])('refuses %s and keeps asking', async (_, fields, status, error) => {
    const s = await asking();
    const before = s.row(s.id);
    expect(await answer(s.reply(fields))).toEqual([status, { error }]);
    expect(s.row(s.id)).toEqual(before);
  });

  test('says so when the file ends elsewhere than in the gallery', async () => {
    const s = await asking();
    // The same bytes, hidden by the owner while the question was open.
    await s.stored('hidden', fileOf('pdf'), { course: 'MATH 20E' });
    expect(await answer(s.reply())).toEqual([200, { status: 'review' }]);
    expect(s.row(s.id)).toMatchObject({ state: 'held', reason: 'like_hidden', course: 'CSE 12', confirmed: 1 });
    expect(await answer(s.reply())).toEqual([409, { error: 'not_asking' }]);
  });

  test("needs a session and UCSD access; somebody else's file is not there, and a banned account cannot answer", async () => {
    const s = await asking();
    const before = s.row(s.id);
    expect(await answer(s.reply({}, null))).toEqual([401, { error: 'unauthorized' }]);
    // The uploader's own account, which has lost its access since.
    openGallery(s.deps.db, s.signIn('me@gmail.com').id, [whoByEmail(s.me.email)]);
    expect(await answer(s.reply())).toEqual([403, { error: 'ucsd_only' }]);
    openGalleryByAddress(s.deps.db, s.me.id);
    expect(await answer(s.reply({}, s.signIn('other@ucsd.edu')))).toEqual([404, { error: 'not_found' }]);
    expect(await answer(s.reply({}, s.me, 'nonsense'))).toEqual([404, { error: 'not_found' }]);
    ban(s.deps.db, 'email:me@ucsd.edu');
    expect(await answer(s.reply())).toEqual([403, { error: 'uploads_off' }]);
    expect(s.row(s.id)).toEqual(before);
  });
});
