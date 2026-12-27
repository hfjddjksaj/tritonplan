import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';
import { createApp, type Deps } from '../app';
import { createSession } from '../auth/sessions';
import { sha256Hex } from '../auth/tokens';
import { whoByGoogle } from '../auth/who';
import { createUser } from '../auth/users';
import { openDb, type Db } from '../db/db';
import { jpegBytes, testDeps } from '../test-helpers';
import { forgetUcsd, openGallery, openGalleryByAddress } from './access';
import { countToday } from './daily';
import { galleryFiles } from './files';
import { sweep, tick } from './pipeline';
import type { Review, ReviewResult } from './review';
import { putOff } from './setbacks';
import { getFile, insertFile, setState, type GalleryState } from './store';

const ORIGIN = 'https://tritonplan.cn';
const start = new Date('2026-01-15T12:00:00.000Z');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const UNKNOWN = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
const STATES: GalleryState[] = ['uploading', 'converting', 'checking', 'held', 'asking', 'shown', 'merged', 'hidden', 'blocked', 'refused', 'failed'];
const ACTIONS = ['hide', 'restore', 'block', 'remove', 'approve', 'refuse', 'refuse_ban', 'move'] as const;

let dir: string;
let error: MockInstance<typeof console.error>;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tp-owner-'));
  error = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  error.mockRestore();
  rmSync(dir, { recursive: true, force: true });
});

const words = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => `w${from + i}`).join(' ');
/** Names its instructor, and neither a course nor a quarter, so there is nothing to ask. */
const TEXT = `Professor Doe ${words(0, 398)}`;
/** The same document with another date in it. */
const NEARLY = TEXT.replace(' w200 ', ' tuesday ');
const elsewhere = { course: 'CHEM 114A', quarter: 'SP25', instructors: ['Leo Doe'] };
const placement = { course: 'math-020e', quarter: 'FA25', kind: 'slides', instructors: ['Porter, Leo'], title: ' Lecture  2 ' };

type Who = { id: string; email: string; cookie: string };
type Like = { state: string; course: string; quarter: string; kind: string; title: string | null };
interface Ask {
  who?: Who;
  body?: unknown;
  ip?: string;
  origin?: string;
}

type People = readonly [me: Who, reader: Who, owner: Who];

/** With `people`, on a database that has them already. */
function setup(over: Partial<Deps> = {}, people?: People) {
  const clock = { t: start };
  const base = testDeps();
  const filesDir = join(dir, 'files');
  const queueDir = join(dir, 'queue');
  const deps = testDeps({
    now: () => clock.t,
    config: { ...base.config, gallery: { ...base.config.gallery, filesDir, queueDir } },
    ...over,
  });
  const { db } = deps;
  for (const made of [filesDir, ...['in', 'busy', 'out'].map((name) => join(queueDir, name))]) mkdirSync(made, { recursive: true });
  const app = createApp(deps);
  const signIn = (email: string): Who => {
    const { id } = createUser(db, { email, verified: true }, clock.t);
    openGalleryByAddress(db, id);
    return { id, email, cookie: `tp_session=${createSession(db, id, clock.t)}` };
  };
  const [me, reader, owner] = people ?? [signIn('me@ucsd.edu'), signIn('reader@ucsd.edu'), signIn('owner@ucsd.edu')];

  const get = (path: string, who?: Who) => app.request(`/api/gallery${path}`, { headers: { ...(who && { Cookie: who.cookie }) } });
  const post = (path: string, { who, body = {}, ip, origin = ORIGIN }: Ask = {}) =>
    app.request(`/api/gallery${path}`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json', ...(who && { Cookie: who.cookie }), ...(ip && { 'X-Real-IP': ip }) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  /** Announces and sends a document. */
  const send = async (text: string, labels: object = {}, who = me) => {
    clock.t = new Date(clock.t.getTime() + 1000);
    const file = Buffer.from(`%PDF-1.7 ${text}`);
    const form = { course: 'MATH 20D', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], fileName: 'x.pdf', newCourse: true, ...labels };
    const { id } = (await (await post('/uploads', { who, body: { ...form, bytes: file.length } })).json()) as { id: string };
    const put = await app.request(`/api/gallery/uploads/${id}/file`, {
      method: 'PUT',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/octet-stream', Cookie: who.cookie },
      body: file,
    });
    expect(put.status).toBe(200);
    return id;
  };
  /** Sends a document and takes it as far as it goes by itself: through the conversion, the review and the comparison. */
  const upload = async (text: string, labels: object = {}, { who = me, result = { pass: true } as ReviewResult } = {}) => {
    const id = await send(text, labels, who);
    if (row(id)!.state === 'converting') {
      const out = join(queueDir, 'out', id);
      mkdirSync(out);
      writeFileSync(join(out, 'result.json'), JSON.stringify({ ok: true, pages: 1, modifiedAt: null }));
      writeFileSync(join(out, 'text.txt'), text);
      for (const name of ['p-0001.jpg', 's-001.jpg']) writeFileSync(join(out, name), jpegBytes());
      await tick(deps, async () => result);
    }
    return id;
  };
  const row = (id: string) => getFile(db, id);
  const outcome = (id: string) => [row(id)?.state, row(id)?.reason];
  const to = (id: string, state: GalleryState, reason: string | null = null) => {
    expect(setState(db, id, [row(id)!.state], state, { reason }, clock.t)).toBe(true);
  };
  const act = (id: string, action: string, more: object = {}) => post(`/owner/files/${id}`, { who: owner, body: { action, ...more } });
  /** Does something to a file that is expected to work, and answers with the new state. */
  const acted = async (id: string, action: string, more: object = {}) => {
    const res = await act(id, action, more);
    expect(res.status).toBe(200);
    return ((await res.json()) as { state: GalleryState | null }).state;
  };
  const report = (id: string, body: object | string = {}, ask: Ask = {}) =>
    post(`/files/${id}/report`, { ...ask, body: typeof body === 'string' ? body : { reason: 'other', message: 'Please look.', ...body } });
  const queue = async () =>
    (await (await get('/owner/queue', owner)).json()) as {
      held: { id: string; reason: string | null; like: Like | null; fromSame: number; question?: object }[];
      heldTotal: number;
      reports: { id: string; fileId: string; message: string }[];
      reportsTotal: number;
    };
  /** The files in a state, as the owner reads them. */
  const filesIn = async (state: string) =>
    (await (await get(`/owner/files?state=${state}`, owner)).json()) as {
      files: { id: string; reason: string | null; addedOn: string; changedOn: string }[];
      totals: Record<string, number>;
    };
  const listed = async () => ((await (await get('/courses')).json()) as { courses: { course: string }[] }).courses.map((c) => c.course);
  const statuses = async (who = me) =>
    Object.fromEntries(((await (await get('/uploads', who)).json()) as { uploads: { id: string; status: string }[] }).uploads.map((u) => [u.id, u.status]));
  const onDisk = (id: string) => (existsSync(join(filesDir, id)) ? readdirSync(join(filesDir, id)).sort() : null);
  const print = (id: string) => db.prepare('SELECT sha256, words, shingles FROM gallery_prints WHERE file_id = ?').get(id) as { sha256: string; shingles: Uint8Array | null } | undefined;
  const all = (table: string) => db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all().map((r) => ({ ...r }));
  const banned = () => all('gallery_banned').map((r) => r.who_sha256);
  return { deps, db, clock, app, signIn, me, reader, owner, get, post, send, upload, row, outcome, to, act, acted, report, queue, filesIn, listed, statuses, onDisk, print, all, banned };
}

const answer = async (res: Response | Promise<Response>) => [(await res).status, await (await res).json()];
const NOT_FOUND = [404, { error: 'not_found' }];
const WRONG_STATE = [409, { error: 'wrong_state' }];

/** Three versions, each replacing the one before. The last is too long to be the same document as the first. */
const v1 = `Professor Doe ${words(0, 400)}`;
const v2 = `${v1} ${words(1000, 1150)}`;
const v3 = `${v2} ${words(2000, 2230)}`;
async function versions() {
  const all = setup();
  const other = all.signIn('other@ucsd.edu');
  const ids = [await all.upload(v1), await all.upload(v2, {}, { who: other }), await all.upload(v3)] as const;
  expect(ids.map((id) => [all.row(id)!.state, all.row(id)!.merged_into])).toEqual([['merged', ids[2]], ['merged', ids[2]], ['shown', null]]);
  return { ...all, other, ids, last: ids[2] };
}

describe('an old link to a file merged away', () => {
  const longer = `${TEXT} ${words(1000, 1060)}`;
  /** Whom each id answers: the id it gives, or the status. */
  const opens = async (s: ReturnType<typeof setup>, id: string, who: Who) => {
    const res = await s.get(`/files/${id}`, who);
    return res.status === 200 ? ((await res.json()) as { id: string }).id : res.status;
  };

  test('leads on when the file was in the gallery', async () => {
    const s = setup();
    const old = await s.upload(TEXT);
    const better = await s.upload(longer);
    expect(s.row(old)).toMatchObject({ state: 'merged', merged_into: better });
    expect(await opens(s, old, s.reader)).toBe(better);
    for (const who of [undefined, s.reader]) expect(await answer(s.report(old, {}, { who }))).toEqual([200, { ok: true }]);
    expect(s.all('gallery_reports').map((r) => r.file_id)).toEqual([better, better]);
  });

  test('leads on when the file was hidden in between', async () => {
    const s = setup();
    const old = await s.upload(TEXT);
    await s.acted(old, 'hide');
    await s.acted(old, 'restore');
    const better = await s.upload(longer);
    expect(s.row(old)).toMatchObject({ state: 'merged', merged_into: better });
    expect(await opens(s, old, s.reader)).toBe(better);
  });

  test.each([
    ['on arrival', TEXT],
    ['after its conversion', NEARLY],
  ])('leads only the owner on from a copy merged %s, which was never shown', async (_when, text) => {
    const s = setup();
    const other = s.signIn('other@ucsd.edu');
    const there = await s.upload(text === TEXT ? TEXT : longer);
    const copy = await s.upload(text, {}, { who: other });
    expect(s.row(copy)).toMatchObject({ state: 'merged', merged_into: there, shown_at: null });
    // Still being worked on, as far as anybody else can tell.
    const working = await s.send(`Doe ${words(3000, 3400)}`, { quarter: 'WI25' });
    /** All of an answer, to a session old enough to be renewed: a header must not tell the two apart either. */
    const whole = async (ask: () => Response | Promise<Response>) => {
      s.clock.t = new Date(s.clock.t.getTime() + 2 * 24 * HOUR);
      const res = await ask();
      return [res.status, Object.fromEntries(res.headers), await res.json()];
    };
    for (const ask of [
      (id: string) => s.get(`/files/${id}`, other),
      (id: string) => s.report(id, {}, { who: other }),
      (id: string) => s.report(id, {}, { who: s.owner }),
      (id: string) => s.report(id),
    ]) {
      const still = await whole(() => ask(working));
      expect([still[0], still[2]]).toEqual(NOT_FOUND);
      expect(await whole(() => ask(copy))).toEqual(still);
    }
    for (const id of [copy, working]) expect(await answer(s.get(`/files/${id}`, s.reader))).toEqual(NOT_FOUND);
    expect(s.all('gallery_reports')).toEqual([]);
    expect(await opens(s, copy, s.owner)).toBe(there);
  });
});

describe('a report', () => {
  test.each(['instructor', 'wrong', 'exam', 'other'])('for the reason "%s" is taken from anyone, tells the owner and leaves the file as it is', async (reason) => {
    const { deps, upload, report, row, get, reader, onDisk, all } = setup();
    const id = await upload(TEXT);
    const before = [row(id), await (await get('/courses/MATH-20D')).json()];
    for (const who of [undefined, reader]) expect(await answer(report(id, { reason }, { who }))).toEqual([200, { ok: true }]);
    expect([row(id), await (await get('/courses/MATH-20D')).json()]).toEqual(before);
    expect((await get(`/files/${id}/pages/1`, reader)).status).toBe(200);
    expect(onDisk(id)).toEqual(['pages']);
    expect(deps.mailer.sent.map((m) => m.to)).toEqual(['owner@ucsd.edu', 'owner@ucsd.edu']);
    expect(all('gallery_reports')).toHaveLength(2);
  });

  test('is stored as it was typed, without anything else about who sent it', async () => {
    const { upload, report, all, reader } = setup();
    const id = await upload(TEXT);
    await report(id, { reason: 'instructor', message: '  My slides.\nPlease remove them. ', contact: ' jdoe@ucsd.edu ', name: 'x' }, { who: reader, ip: '1.2.3.4' });
    await report(id, { contact: '  ' });
    const at = expect.any(String);
    expect(all('gallery_reports')).toEqual([
      { id: at, file_id: id, reason: 'instructor', message: 'My slides.\nPlease remove them.', contact: 'jdoe@ucsd.edu', created_at: at, closed_at: null },
      { id: at, file_id: id, reason: 'other', message: 'Please look.', contact: null, created_at: at, closed_at: null },
    ]);
  });

  test('is mailed with what the owner needs, and never with the uploader', async () => {
    const { deps, upload, report, me } = setup();
    const id = await upload(TEXT, { kind: 'slides', title: 'Lecture 1' });
    await report(id, { reason: 'instructor', message: 'Mine.\r\nReason given: none\u2028\u202e\u0007!', contact: 'a@b.c\nhttps://evil.example' });
    const { subject, text } = deps.mailer.sent[0]!;
    expect(subject).toBe('A file in the TritonPlan gallery was reported');
    expect(text).toContain('MATH 20D, 2026 Winter, slides: Lecture 1\n');
    expect(text).toContain(`\nhttps://tritonplan.cn/gallery/review/reports/${id}\n`);
    expect(text).toContain('\nMessage: Mine. Reason given: none !\n');
    expect(text).toContain('\nContact: a@b.c https://evil.example\n');
    for (const secret of [me.id, me.email]) expect(text).not.toContain(secret);
  });

  test('is mailed ten times a day by UTC, also across a restart; what comes after waits in the queue', async () => {
    const { deps, clock, upload, report, queue } = setup();
    const id = await upload(TEXT);
    clock.t = new Date('2026-01-15T23:00:00.000Z');
    for (let n = 0; n < 12; n++) expect(await answer(report(id, {}, { ip: `10.0.0.${n}` }))).toEqual([200, { ok: true }]);
    expect(deps.mailer.sent).toHaveLength(10);
    const again = createApp(deps);
    const body = JSON.stringify({ reason: 'other', message: 'x' });
    const send = () => again.request(`/api/gallery/files/${id}/report`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body });
    expect((await send()).status).toBe(200);
    expect(deps.mailer.sent).toHaveLength(10);
    clock.t = new Date('2026-01-16T00:00:00.000Z');
    expect((await send()).status).toBe(200);
    expect(deps.mailer.sent).toHaveLength(11);
    expect((await queue()).reports).toHaveLength(14);
  });

  test('is kept when the mail fails, which the log says without a word of it', async () => {
    const send = vi.fn(async (m: { text: string }) => Promise.reject(new Error(m.text)));
    const { upload, report, queue } = setup({ mailer: { send } });
    expect(await answer(report(await upload(TEXT), { message: 'SECRET' }))).toEqual([200, { ok: true }]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls.flat().join('\n')).not.toMatch(/SECRET|MATH/);
    expect((await queue()).reports).toHaveLength(1);
  });

  test('without an owner nothing is sent, and it is kept', async () => {
    const { deps, upload, report, all } = setup();
    deps.config.gallery.ownerEmail = ' ';
    expect((await report(await upload(TEXT))).status).toBe(200);
    expect(deps.mailer.sent).toEqual([]);
    expect(all('gallery_reports')).toHaveLength(1);
  });

  test('is taken five times an hour from one address; one that was turned away is not counted', async () => {
    const { clock, upload, report, all } = setup();
    const id = await upload(TEXT);
    const from = { ip: '1.2.3.4' };
    expect((await report(id, { message: '' }, from)).status).toBe(400);
    expect((await report(UNKNOWN, {}, from)).status).toBe(404);
    for (let n = 0; n < 5; n++) expect((await report(id, {}, from)).status).toBe(200);
    expect(await answer(report(id, {}, from))).toEqual([429, { error: 'rate_limited', retryAfter: 3600 }]);
    expect((await report(id, {}, { ip: '5.6.7.8' })).status).toBe(200);
    expect(all('gallery_reports')).toHaveLength(6);
    clock.t = new Date(clock.t.getTime() + HOUR);
    expect((await report(id, {}, from)).status).toBe(200);
  });

  test.each<[string, object | string, number, string]>([
    ['no message', { message: undefined }, 400, 'invalid_request'],
    ['a blank message', { message: ' \n ' }, 400, 'invalid_request'],
    ['a message over 2000 characters', { message: 'x'.repeat(2001) }, 400, 'invalid_request'],
    ['a contact over 200 characters', { contact: 'x'.repeat(201) }, 400, 'invalid_request'],
    ['a contact that is no text', { contact: ['x'] }, 400, 'invalid_request'],
    ['a reason that does not exist', { reason: 'spam' }, 400, 'invalid_request'],
    ['a body that is no JSON', '{', 400, 'invalid_request'],
    ['a body over 16 KB', { pad: 'x'.repeat(16 * 1024) }, 413, 'too_large'],
  ])('with %s is refused', async (_what, body, status, code) => {
    const { deps, upload, report, all } = setup();
    const id = await upload(TEXT);
    expect(await answer(report(id, body))).toEqual([status, { error: code }]);
    expect(all('gallery_reports')).toEqual([]);
    expect(deps.mailer.sent).toEqual([]);
  });

  test('of 2000 characters and spaces around them is taken, from our own pages only', async () => {
    const { upload, report } = setup();
    const id = await upload(TEXT);
    const body = { message: `  ${'x'.repeat(2000)}\n`, contact: 'x'.repeat(200) };
    expect((await report(id, body, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await report(id, body)).status).toBe(200);
  });

  test('on a file that is not shown is 404', async () => {
    const { upload, report, to, all } = setup();
    const id = await upload(TEXT);
    const copy = await upload(TEXT);
    expect(await answer(report(UNKNOWN))).toEqual(NOT_FOUND);
    expect(await answer(report('nonsense'))).toEqual(NOT_FOUND);
    for (const state of STATES.filter((s) => s !== 'shown')) {
      to(id, state);
      expect(await answer(report(id)), state).toEqual(NOT_FOUND);
      expect(await answer(report(copy)), `merged into one that is ${state}`).toEqual(NOT_FOUND);
    }
    expect(all('gallery_reports')).toEqual([]);
  });

  test('reaches the file that stands in for one merged away, before the report or after it', async () => {
    const { upload, report, row, queue } = setup();
    const old = await upload(TEXT);
    await report(old, { message: 'first' });
    const longer = await upload(`${TEXT} ${words(1000, 1060)}`);
    expect(row(old)).toMatchObject({ state: 'merged', merged_into: longer });
    await report(old, { message: 'second' });
    expect((await queue()).reports).toMatchObject([{ fileId: longer, message: 'second' }, { fileId: longer, message: 'first' }]);
  });
});

describe('the owner alone', () => {
  const routes: [string, string, string, object][] = [
    ['reads the queue', 'GET', '/owner/queue', {}],
    ['lists the files in a state', 'GET', '/owner/files?state=hidden', {}],
    ['acts on a file', 'POST', '/owner/files/ID', { action: 'hide' }],
    ['has files checked again', 'POST', '/owner/recheck', {}],
    ['closes reports', 'POST', '/owner/reports/close', { ids: [UNKNOWN] }],
  ];
  test.each(routes)('%s', async (_what, method, path, body) => {
    const { db, app, upload, me, reader, owner, signIn, all } = setup();
    const id = await upload(TEXT);
    db.prepare("INSERT INTO gallery_reports (id, file_id, reason, message, created_at) VALUES (?, ?, 'other', 'x', ?)").run(id, id, start.toISOString());
    const before = [all('gallery_files'), all('gallery_reports')];
    const ask = (who: Who | null, to: string, body: string) =>
      app.request(`/api/gallery${path.replace('ID', to)}`, {
        method,
        headers: { Origin: ORIGIN, 'Content-Type': 'application/json', ...(who && { Cookie: who.cookie }) },
        ...(method === 'POST' && { body }),
      });
    const good = JSON.stringify(body);
    const unverified = signIn('new@ucsd.edu');
    // The body and the id make no difference, so nothing is learned from the answer.
    for (const to of [id, UNKNOWN, 'nonsense']) {
      for (const body of [good, '{', 'x'.repeat(20_000)]) {
        expect(await answer(ask(null, to, body))).toEqual([401, { error: 'unauthorized' }]);
        for (const who of [me, reader, signIn(`${Math.random()}@gmail.com`)]) expect(await answer(ask(who, to, body))).toEqual(NOT_FOUND);
      }
    }
    db.prepare("UPDATE users SET email = 'gone@ucsd.edu', email_verified = 0 WHERE id = ?").run(owner.id);
    db.prepare("UPDATE users SET email = 'owner@ucsd.edu', email_verified = 0 WHERE id = ?").run(unverified.id);
    expect(await answer(ask(unverified, id, good))).toEqual(NOT_FOUND);
    expect([all('gallery_files'), all('gallery_reports')]).toEqual(before);
    db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(unverified.id);
    expect((await ask(unverified, id, good)).status).toBe(200);
  });

  test('closes reports at one address, and the one there was before is like any that never was', async () => {
    const { upload, report, queue, post, me, owner } = setup();
    await report(await upload(TEXT));
    const { id } = (await queue()).reports[0]!;
    for (const who of [undefined, me, owner]) {
      const [old, never] = await Promise.all([post(`/owner/reports/${id}/close`, { who }), post(`/owner/reports/${id}/shut`, { who })]);
      expect([old.status, Object.fromEntries(old.headers), await old.text()]).toEqual([never.status, Object.fromEntries(never.headers), await never.text()]);
      expect(old.status).toBe(who ? 404 : 401);
    }
    expect((await queue()).reports).toHaveLength(1);
  });
});

test('with the gallery off nothing can be reported or decided', async () => {
  const { deps, upload, report, act, queue, row, post, owner, all } = setup();
  const id = await upload(TEXT);
  deps.config.gallery.enabled = false;
  for (const res of [report(id), act(id, 'hide'), post('/owner/recheck', { who: owner }), post('/owner/reports/close', { who: owner, body: { ids: [UNKNOWN] } })]) expect(await answer(res)).toEqual(NOT_FOUND);
  expect(await queue()).toEqual({ error: 'not_found' });
  expect([row(id)!.state, all('gallery_reports')]).toEqual(['shown', []]);
});

describe('the queue', () => {
  test('lists what waits, the oldest first, and the open reports, the newest first', async () => {
    const { clock, upload, report, get, owner, me, to } = setup();
    const unsure = { result: { pass: false, reason: 'unsure' } as const };
    const first = await upload(TEXT, { kind: 'slides', title: 'Lecture 1', instructors: ['Jane Doe', 'Leo Porter'] }, unsure);
    clock.t = new Date(start.getTime() + DAY);
    const second = await upload(NEARLY, elsewhere, { result: { pass: false, reason: 'explicit' } });
    const shown = await upload(`Doe ${words(3000, 3400)}`, { quarter: 'WI25' });
    await report(shown, { reason: 'wrong', message: 'one' });
    clock.t = new Date(start.getTime() + 2 * DAY);
    await report(shown, { reason: 'exam', message: 'two', contact: 'a@b.c' });
    to(shown, 'hidden');
    const file = { course: 'MATH 20D', quarter: 'WI25', kind: 'syllabus', title: null, state: 'hidden' };
    const id = expect.any(String);
    const res = await get('/owner/queue', owner);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({
      held: [
        { id: first, course: 'MATH 20D', quarter: 'WI26', kind: 'slides', title: 'Lecture 1', instructors: ['Jane Doe', 'Leo Porter'], pages: 1, reason: 'unsure', like: null, fromSame: 1, addedOn: '2026-01-15' },
        { id: second, course: 'CHEM 114A', quarter: 'SP25', kind: 'syllabus', title: null, instructors: ['Leo Doe'], pages: 1, reason: 'explicit', like: null, fromSame: 1, addedOn: '2026-01-16' },
      ],
      heldTotal: 2,
      reports: [
        { id, fileId: shown, reason: 'exam', message: 'two', contact: 'a@b.c', sentOn: '2026-01-17', file },
        { id, fileId: shown, reason: 'wrong', message: 'one', contact: null, sentOn: '2026-01-16', file },
      ],
      reportsTotal: 2,
    });
    for (const secret of [me.id, me.email, 'upload']) expect(text).not.toContain(secret);
  });

  test('gives the 200 oldest files and the 200 newest reports, and says how many there are', async () => {
    const { db, me, upload, queue } = setup();
    const shown = await upload(TEXT);
    const at = (n: number) => new Date(start.getTime() + n * 1000).toISOString();
    const print = db.prepare("INSERT INTO gallery_prints (file_id, sha256) VALUES (?, ?)");
    const report = db.prepare("INSERT INTO gallery_reports (id, file_id, reason, message, created_at) VALUES (?, ?, 'other', 'x', ?)");
    const ids = Array.from({ length: 201 }, (_, n) => {
      const id = insertFile(db, { course: 'CSE 12', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], title: null, ext: 'pdf', bytes: 1, uploaderId: me.id }, new Date(at(n)));
      setState(db, id, ['uploading'], 'held', { pages: 1 }, start);
      print.run(id, `sha ${n}`);
      report.run(`r${n}`, shown, at(n));
      return id;
    });
    const { held, heldTotal, reports, reportsTotal } = await queue();
    expect(held.map((f) => f.id)).toEqual(ids.slice(0, 200));
    // Also those that are not listed.
    expect(held.map((f) => f.fromSame)).toEqual(Array(200).fill(200));
    expect(reports.map((r) => r.id)).toEqual(ids.map((_, n) => `r${n}`).slice(1).reverse());
    expect([heldTotal, reportsTotal]).toEqual([201, 201]);
  });

  describe('says what a held file is like, beside the reason it is held for', () => {
    const failing = (reason: 'unsure' | 'explicit' | 'unavailable') => ({ result: { pass: false, reason } as const });
    const marks = async (queue: ReturnType<typeof setup>['queue']) => (await queue()).held.map((f) => [f.id, f.reason, f.like?.state ?? null]);
    const lecture = { course: 'MATH 20D', quarter: 'FA26', kind: 'slides', title: 'Lecture 2' };

    test('and names the file decided on, whatever it is held for', async () => {
      const { acted, upload, queue, to } = setup();
      const id = await upload(NEARLY, elsewhere, failing('unsure'));
      const other = await upload(`Doe ${words(3000, 3400)}`, {}, failing('unsure'));
      await acted(await upload(TEXT, lecture), 'block');
      for (const reason of ['unsure', 'unavailable', 'explicit', 'exam', 'like_hidden', 'like_refused', 'like_blocked']) {
        to(id, 'held', reason);
        const { held } = await queue();
        expect(held.map((f) => [f.id, f.reason, f.like]), reason).toEqual([[id, reason, { state: 'blocked', ...lecture }], [other, 'unsure', null]]);
      }
    });

    test.each([
      ['block', 'blocked'],
      ['hide', 'hidden'],
      ['refuse', 'refused'],
    ])('and after "%s" of one that others were merged into names that one, by the labels it has today', async (action, state) => {
      const { acted, upload, queue, ids, last } = await versions();
      // Like the first version alone, which came in under other labels.
      const old = await upload(v1.replace(' w200 ', ' tuesday '), elsewhere, failing('unsure'));
      await acted(last, 'move', { placement: { ...lecture, instructors: ['Jane Doe'] } });
      await acted(last, action);
      expect(ids[0]).not.toBe(last);
      expect((await queue()).held).toEqual([expect.objectContaining({ id: old, like: { state, ...lecture } })]);
    });

    test('of several decided on alike, the oldest', async () => {
      const { clock, acted, upload, queue } = setup();
      const second = await upload(TEXT, { quarter: 'FA25' });
      clock.t = new Date(clock.t.getTime() - HOUR); // or the order they lie in would do
      const first = await upload(TEXT, { quarter: 'SP25' });
      await upload(NEARLY, elsewhere, failing('unsure'));
      await acted(second, 'block');
      await acted(first, 'block');
      expect((await queue()).held[0]!.like).toMatchObject({ state: 'blocked', quarter: 'SP25' });
    });

    test.each<[string, GalleryState, Like | null]>([
      ['taken down', 'blocked', { state: 'blocked', course: 'CSE 12', quarter: 'WI26', kind: 'syllabus', title: null }],
      ['put back', 'shown', null],
    ])('as it is by then, all of it, when that one is moved and %s while they are compared', async (_, state, like) => {
      const { db, acted, upload, queue, to } = setup();
      const held = await upload(NEARLY, elsewhere, failing('unsure'));
      const hidden = await upload(TEXT);
      await acted(hidden, 'hide');
      const prepare = db.prepare.bind(db);
      let done = false;
      vi.spyOn(db, 'prepare').mockImplementation((sql) => {
        if (!done && sql.startsWith('SELECT sha256')) {
          done = true; // the files that have been decided on are known by now
          prepare("UPDATE gallery_files SET course = 'CSE 12' WHERE id = ?").run(hidden);
          to(hidden, state);
        }
        return prepare(sql);
      });
      expect((await queue()).held).toEqual([expect.objectContaining({ id: held, like })]);
      expect(done).toBe(true);
    });

    test.each([
      ['refuse', 'refused', 'shown'],
      ['hide', 'hidden', 'shown'],
      ['block', 'blocked', 'refused'],
    ])('after "%s", for one held before it and one that fails the review after it', async (action, like, approved) => {
      const { acted, upload, queue, outcome } = setup();
      const before = await upload(NEARLY, elsewhere, failing('unavailable'));
      const first = await upload(TEXT);
      const other = await upload(`Doe ${words(3000, 3400)}`, {}, failing('unsure'));
      expect(await marks(queue)).toEqual([[before, 'unavailable', null], [other, 'unsure', null]]);
      await acted(first, action);
      const after = await upload(TEXT.replace(' w100 ', ' monday '), {}, failing('explicit'));
      expect(await marks(queue)).toEqual([[before, 'unavailable', like], [other, 'unsure', null], [after, 'explicit', like]]);
      // An explicit file is kept for longer than a month, which goes by the reason.
      expect(outcome(after)).toEqual(['held', 'explicit']);
      expect(await acted(before, 'approve')).toBe(approved);
      await acted(first, 'remove');
      expect((await queue()).held.find((f) => f.id === after)!.like).toBeNull();
    });

    test('the one that weighs most: blocked, then hidden, then refused', async () => {
      const { acted, upload, queue } = setup();
      const [refused, hidden, blocked] = [await upload(TEXT, { quarter: 'SP25' }), await upload(TEXT, { quarter: 'FA25' }), await upload(TEXT, { quarter: 'WI25' })];
      const held = await upload(NEARLY, {}, failing('unsure'));
      await acted(refused, 'refuse');
      await acted(hidden, 'hide');
      await acted(blocked, 'block');
      // Refused as a copy of the blocked one, which is no decision of the owner's.
      await upload(TEXT);
      const like = async () => (await queue()).held.find((f) => f.id === held)!.like?.state ?? null;
      const seen = [await like()];
      for (const id of [blocked, hidden, refused]) {
        await acted(id, 'remove');
        seen.push(await like());
      }
      expect(seen).toEqual(['blocked', 'hidden', 'refused', null]);
    });

    test('a copy of a blocked file and one that only holds most of it both say so; the second can be approved', async () => {
      const { acted, upload, queue, outcome } = setup();
      const copy = await upload(NEARLY, elsewhere, failing('unsure'));
      const more = `${NEARLY} ${words(1000, 1100)}`;
      const longer = await upload(more, elsewhere, failing('unsure'));
      await acted(await upload(TEXT), 'block');
      const later = await upload(more, { quarter: 'SP25' });
      const repeated = await upload(`${NEARLY} ${NEARLY}`, elsewhere, failing('unsure'));
      expect(await marks(queue)).toEqual([[copy, 'unsure', 'blocked'], [longer, 'unsure', 'blocked'], [later, 'like_blocked', 'blocked'], [repeated, 'unsure', 'blocked']]);
      for (const id of [longer, later]) expect(await acted(id, 'approve')).toBe('shown');
      for (const id of [copy, repeated]) expect([await acted(id, 'approve'), outcome(id)]).toEqual(['refused', ['refused', 'taken_down']]);
    });

    test('a file that holds one taken away, however much longer it is', async () => {
      const { acted, upload, queue, outcome } = setup();
      const lectures = Array.from({ length: 6 }, (_, n) => `Doe ${words(n * 1000, n * 1000 + 400)}`);
      const [hidden, blocked] = [await upload(lectures[1]!, { quarter: 'SP25' }), await upload(lectures[4]!, { quarter: 'FA25' })];
      const joined = await upload(lectures.join(' '), {}, failing('unsure'));
      expect(await marks(queue)).toEqual([[joined, 'unsure', null]]);
      await acted(hidden, 'hide');
      expect(await marks(queue)).toEqual([[joined, 'unsure', 'hidden']]);
      await acted(blocked, 'block');
      expect(await marks(queue)).toEqual([[joined, 'unsure', 'blocked']]);
      expect([await acted(joined, 'approve'), outcome(joined)]).toEqual(['shown', ['shown', null]]);
    });

    test('through a file merged into the one decided on, and by the bytes of a scan', async () => {
      const { acted, upload, queue, ids, last } = await versions();
      const scan = await upload('', { quarter: 'SP25' });
      await acted(last, 'hide');
      await acted(scan, 'refuse');
      // Too short to be the same document as the one that is shown for it.
      const old = await upload(v1.replace(' w200 ', ' tuesday '), elsewhere, failing('unsure'));
      const again = await upload('', elsewhere, failing('unsure'));
      expect(ids).toHaveLength(3);
      expect(await marks(queue)).toEqual([[old, 'unsure', 'hidden'], [again, 'unsure', 'refused']]);
    });

    test('also when the prints are too large to be compared all at once', async () => {
      const { db, me, queue } = setup();
      const large = new Uint8Array(new Uint32Array(500_000).map((_, i) => i * 8000).buffer);
      const add = (n: number, state: GalleryState, shingles: Uint8Array) => {
        const id = insertFile(db, { course: 'CSE 12', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], title: null, ext: 'pdf', bytes: 1, uploaderId: me.id }, new Date(start.getTime() + n));
        setState(db, id, ['uploading'], state, { pages: 1 }, start);
        db.prepare('INSERT INTO gallery_prints (file_id, sha256, words, shingles) VALUES (?, ?, 500003, ?)').run(id, `sha ${n}`, shingles);
      };
      add(0, 'refused', large);
      for (let n = 1; n <= 12; n++) add(n, 'held', large);
      expect((await queue()).held.map((f) => f.like?.state)).toEqual(Array(12).fill('refused'));
    });
  });

  test('says of each file how many more wait from the same account, and nothing else about it', async () => {
    const { db, signIn, get, upload, me, reader, owner } = setup();
    const unsure = { pass: false, reason: 'unsure' } as const;
    const [gone, gone2] = [signIn('gone@ucsd.edu'), signIn('gone2@ucsd.edu')];
    const senders = [me, reader, gone, me, gone, me, gone2];
    const ids: string[] = [];
    for (const [n, who] of senders.entries()) ids.push(await upload(`Doe ${words(n * 1000, n * 1000 + 400)}`, {}, { who, result: unsure }));
    // Not waiting, so not counted.
    await upload(`Doe ${words(9000, 9400)}`, {}, { who: me });
    for (const { id } of [gone, gone2]) db.prepare('DELETE FROM users WHERE id = ?').run(id);
    const text = await (await get('/owner/queue', owner)).text();
    const { held } = JSON.parse(text) as { held: { id: string; fromSame: number }[] };
    expect(held.map((f) => f.id)).toEqual(ids);
    expect(held.map((f) => f.fromSame)).toEqual([2, 0, 0, 2, 0, 2, 0]);
    // But for the id and that number, the files of one person read like those of any other.
    const rest = held.map(({ id: _id, fromSame: _fromSame, ...file }) => file);
    for (const file of rest) expect(file).toEqual(rest[0]);
    for (const { id, email } of [me, reader, gone, gone2]) for (const secret of [id, email]) expect(text).not.toContain(secret);
  });

  describe('says what the document names instead', () => {
    const unsure = { result: { pass: false, reason: 'unsure' } as const };
    const text = `Winter 2024 Doe ${words(0, 400)}`;

    test('only once nobody can be asked any more', async () => {
      const { db, upload, queue, me } = setup();
      const id = await upload(text, {}, unsure);
      const agrees = await upload(`Doe ${words(2000, 2400)}`, {}, unsure);
      // It is asked about after an approval, so there is nothing for the owner to do.
      for (const file of (await queue()).held) expect(file).not.toHaveProperty('question');
      db.prepare('DELETE FROM users WHERE id = ?').run(me.id);
      const [first, second] = (await queue()).held;
      expect(first).toMatchObject({ id, question: { quarter: { said: 'WI24' } } });
      expect([second!.id, 'question' in second!]).toEqual([agrees, false]);
    });

    test('until somebody has said which is right', async () => {
      const { db, upload, queue, me, acted } = setup();
      const id = await upload(text, {}, unsure);
      db.prepare('DELETE FROM users WHERE id = ?').run(me.id);
      expect((await queue()).held[0]).toHaveProperty('question');
      await acted(id, 'move', { placement: { ...placement, quarter: 'WI26' } });
      expect((await queue()).held).toEqual([expect.objectContaining({ id, quarter: 'WI26' })]);
      expect((await queue()).held[0]).not.toHaveProperty('question');
    });
  });

  describe('beside it, the files in one state', () => {

    test.each([
      ['shown', 'hide', null],
      ['hidden', 'restore', null],
      ['blocked', 'remove', null],
      ['refused', 'remove', 'exam'],
    ] as const)('%s: as the queue shows a held one, the last to change first', async (state, away, reason) => {
      const { clock, upload, get, filesIn, owner, me, to, acted } = setup();
      const later = (hours: number) => void (clock.t = new Date(clock.t.getTime() + hours * HOUR));
      const first = await upload(TEXT, { kind: 'slides', title: 'Lecture 1', instructors: ['Jane Doe', 'Leo Porter'] });
      later(24);
      const second = await upload(`Doe ${words(3000, 3400)}`, elsewhere);
      const other = await upload(`Doe ${words(5000, 5400)}`, { quarter: 'WI25' }, { result: { pass: false, reason: 'unsure' } });
      later(1);
      if (state !== 'shown') to(second, state, reason);
      later(12);
      // Through another state, so that it is a change for one that is shown already.
      to(first, 'checking');
      to(first, state, reason);
      const res = await get(`/owner/files?state=${state}`, owner);
      const text = await res.text();
      expect([res.status, JSON.parse(text)]).toEqual([200, {
        files: [
          { id: first, course: 'MATH 20D', quarter: 'WI26', kind: 'slides', title: 'Lecture 1', instructors: ['Jane Doe', 'Leo Porter'], pages: 1, reason, addedOn: '2026-01-15', changedOn: '2026-01-17' },
          { id: second, course: 'CHEM 114A', quarter: 'SP25', kind: 'syllabus', title: null, instructors: ['Leo Doe'], pages: 1, reason, addedOn: '2026-01-16', changedOn: '2026-01-16' },
        ],
        totals: { shown: 0, hidden: 0, blocked: 0, refused: 0, [state]: 2 },
      }]);
      for (const secret of [me.id, me.email, 'upload', other]) expect(text).not.toContain(secret);
      await acted(first, away);
      expect((await filesIn(state)).files.map((file) => file.id)).toEqual([second]);
    });

    test('a file hidden while it was held says why it was held, which is how it is found again', async () => {
      const { acted, upload, filesIn } = setup();
      const id = await upload(TEXT, {}, { result: { pass: false, reason: 'explicit' } });
      await acted(id, 'hide');
      const { files } = await filesIn('hidden');
      expect(files).toEqual([expect.objectContaining({ id, reason: 'explicit' })]);
      expect(await acted(files[0]!.id, 'restore')).toBe('held');
    });

    test('counts all four states, whichever is asked for', async () => {
      const { upload, to, filesIn } = setup();
      const states: GalleryState[] = ['shown', 'hidden', 'hidden', 'blocked', 'blocked', 'blocked', 'refused', 'held', 'asking', 'failed', 'merged'];
      for (const [n, state] of states.entries()) to(await upload(`Doe ${words(n * 1000, n * 1000 + 400)}`), state);
      for (const state of ['shown', 'hidden', 'blocked', 'refused']) {
        expect((await filesIn(state)).totals, state).toEqual({ shown: 1, hidden: 2, blocked: 3, refused: 1 });
      }
    });

    test.each([
      ['hide', 'hidden'],
      ['block', 'blocked'],
      ['refuse', 'refused'],
    ])('after "%s": the day it was added, and the day that was done to it and to what was merged into it', async (action, state) => {
      const { clock, upload, acted, filesIn } = setup();
      const on = (day: number) => void (clock.t = new Date(`2026-01-${String(day).padStart(2, '0')}T12:00:00.000Z`));
      on(9);
      const old = await upload(TEXT);
      const id = await upload(`${TEXT} ${words(1000, 1060)}`);
      on(11);
      await acted(id, action);
      const days = { addedOn: '2026-01-09', changedOn: '2026-01-11' };
      const those = action === 'hide' ? [id] : [id, old];
      expect((await filesIn(state)).files).toEqual(those.map((one) => expect.objectContaining({ id: one, ...days })));
    });

    test('one that the release before has added, which wrote no day of its state: the day and the place of its last change of any kind', async () => {
      const { clock, deps, upload, acted, filesIn } = setup();
      const on = (day: number) => void (clock.t = new Date(`2026-01-${day}T12:00:00.000Z`));
      on(10);
      const ids = [await upload(TEXT), await upload(`Doe ${words(3000, 3400)}`, elsewhere), await upload(`Doe ${words(5000, 5400)}`, { quarter: 'WI25' })];
      for (const [i, id] of ids.entries()) {
        on(11 + i);
        await acted(id, 'hide');
      }
      deps.db.prepare('UPDATE gallery_files SET state_at = NULL WHERE id = ?').run(ids[1]!);
      expect((await filesIn('hidden')).files.map((file) => [file.id, file.changedOn])).toEqual([
        [ids[2], '2026-01-13'], [ids[1], '2026-01-12'], [ids[0], '2026-01-11'],
      ]);
    });

    test('new labels are no change of its state: neither the day nor the order moves', async () => {
      const { clock, upload, acted, filesIn } = setup();
      const on = (day: number) => void (clock.t = new Date(`2026-01-${day}T12:00:00.000Z`));
      on(10);
      const [first, second] = [await upload(TEXT), await upload(`Doe ${words(3000, 3400)}`, elsewhere)];
      const days = async (state: string) => (await filesIn(state)).files.map((file) => [file.id, file.changedOn]);
      on(12);
      await acted(first, 'move', { placement });
      expect(await days('shown')).toEqual([[second, '2026-01-10'], [first, '2026-01-10']]);
      await acted(first, 'hide');
      on(13);
      await acted(second, 'hide');
      on(14);
      await acted(first, 'move', { placement: { ...placement, quarter: 'SP25' } });
      expect(await days('hidden')).toEqual([[second, '2026-01-13'], [first, '2026-01-12']]);
      await acted(first, 'restore');
      expect(await days('shown')).toEqual([[first, '2026-01-14']]);
    });

    test('at most 200, with the number of all', async () => {
      const { db, me, filesIn } = setup();
      const ids = Array.from({ length: 201 }, (_, n) => {
        const id = insertFile(db, { course: 'CSE 12', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], title: null, ext: 'pdf', bytes: 1, uploaderId: me.id }, start);
        setState(db, id, ['uploading'], 'hidden', { pages: 1 }, new Date(start.getTime() + n));
        return id;
      });
      const { files, totals } = await filesIn('hidden');
      expect([files.map((file) => file.id), totals.hidden]).toEqual([ids.slice(1).reverse(), 201]);
    });

    test.each(['', '?state=', '?state=held', '?state=uploading', '?state=Hidden', '?state=hidden%20', '?status=hidden'])('%j is 400', async (query) => {
      const { get, owner } = setup();
      expect(await answer(get(`/owner/files${query}`, owner))).toEqual([400, { error: 'invalid_request' }]);
    });
  });

  describe('closing reports', () => {
    const close = (s: ReturnType<typeof setup>, ids: unknown) => answer(s.post('/owner/reports/close', { who: s.owner, body: { ids } }));

    test('closes those that were read, once and for all; one that came in meanwhile stays open', async () => {
      const s = setup();
      const file = await s.upload(TEXT);
      for (const message of ['one', 'two']) await s.report(file, { message });
      const read = (await s.queue()).reports.map((r) => r.id);
      await s.report(file, { message: 'three' });
      expect(await close(s, [...read, UNKNOWN, 'nonsense', read[0]])).toEqual([200, { ok: true }]);
      const closed = s.all('gallery_reports');
      expect(closed.map((r) => [r.message, r.closed_at])).toEqual([['one', s.clock.t.toISOString()], ['two', s.clock.t.toISOString()], ['three', null]]);
      expect((await s.queue()).reports).toMatchObject([{ message: 'three' }]);
      s.clock.t = new Date(s.clock.t.getTime() + HOUR);
      expect(await close(s, read)).toEqual([200, { ok: true }]);
      expect(s.all('gallery_reports')).toEqual(closed);
    });

    test('takes as many as the queue lists', async () => {
      const s = setup();
      const file = await s.upload(TEXT);
      const add = s.db.prepare("INSERT INTO gallery_reports (id, file_id, reason, message, created_at) VALUES (?, ?, 'other', 'x', ?)");
      const ids = Array.from({ length: 200 }, () => randomUUID());
      for (const id of ids) add.run(id, file, start.toISOString());
      expect(await close(s, [...ids, UNKNOWN])).toEqual([400, { error: 'invalid_request' }]);
      expect((await s.queue()).reportsTotal).toBe(200);
      expect(await close(s, ids)).toEqual([200, { ok: true }]);
      expect((await s.queue()).reportsTotal).toBe(0);
    });

    test.each([[[]], [undefined], ['x'], [[1]], [[null]]])('of %j is 400', async (ids) => {
      const s = setup();
      expect(await close(s, ids)).toEqual([400, { error: 'invalid_request' }]);
    });
  });
});

describe('having files checked again', () => {
  const failing = (reason: 'unsure' | 'unavailable') => ({ result: { pass: false, reason } as const });
  const text = (n: number) => `Doe ${words(n * 1000, n * 1000 + 400)}`;
  /** Three that could not be checked, and one that Claude was not sure about. */
  async function waiting() {
    const s = setup();
    const ids = [await s.upload(text(0), {}, failing('unavailable')), await s.upload(text(1), {}, failing('unavailable'))];
    const unsure = await s.upload(text(2), {}, failing('unsure'));
    ids.push(await s.upload(text(3), {}, failing('unavailable')));
    return { ...s, ids, unsure, recheck: () => answer(s.post('/owner/recheck', { who: s.owner })) };
  }

  test('puts back all that could not be checked, and the next tick reviews them', async () => {
    const { deps, ids, unsure, recheck, outcome, row, db } = await waiting();
    // As after a failure of any kind.
    for (const what of [...ids, 'queue', 'disk']) putOff(deps, what, () => {});
    const before = row(unsure);
    expect(await recheck()).toEqual([200, { count: 3 }]);
    expect(ids.map(outcome)).toEqual(ids.map(() => ['checking', null]));
    const review = vi.fn<Review>(async () => ({ pass: true }));
    await tick(deps, review);
    expect(review).toHaveBeenCalledTimes(3);
    expect(ids.map(outcome)).toEqual(ids.map(() => ['shown', null]));
    expect(row(unsure)).toEqual(before);
    expect(await recheck()).toEqual([200, { count: 0 }]);
    expect(db.prepare("SELECT COUNT(*) AS n FROM gallery_files WHERE state = 'checking'").get()).toEqual({ n: 0 });
  });

  test('does not get past the reviews of a day: they come back as they were', async () => {
    const { deps, ids, recheck, outcome, clock } = await waiting();
    for (let n = 0; n < 300; n++) countToday(deps.db, 'gallery_reviews', deps.now());
    expect(await recheck()).toEqual([200, { count: 3 }]);
    const review = vi.fn<Review>(async () => ({ pass: true }));
    await tick(deps, review);
    expect(review).not.toHaveBeenCalled();
    expect(ids.map(outcome)).toEqual(ids.map(() => ['held', 'unavailable']));
    clock.t = new Date(clock.t.getTime() + DAY);
    expect(await recheck()).toEqual([200, { count: 3 }]);
    await tick(deps, review);
    expect(ids.map(outcome)).toEqual(ids.map(() => ['shown', null]));
  });

  test('leaves one that the owner has hidden meanwhile, although it could not be checked either', async () => {
    const { ids, recheck, acted, outcome } = await waiting();
    await acted(ids[0]!, 'hide');
    expect(await recheck()).toEqual([200, { count: 2 }]);
    expect(outcome(ids[0]!)).toEqual(['hidden', 'unavailable']);
  });
});

describe('what the owner does', () => {
  const FITS: Record<(typeof ACTIONS)[number], GalleryState[]> = {
    hide: ['shown', 'held'],
    restore: ['hidden'],
    block: ['shown', 'hidden', 'held'],
    approve: ['held'],
    refuse: ['held', 'shown', 'hidden'],
    refuse_ban: ['held', 'shown', 'hidden'],
    move: ['shown', 'hidden', 'held', 'asking'],
    remove: STATES.filter((state) => state !== 'uploading' && state !== 'converting'),
  };
  test.each(ACTIONS)('%s fits some states; in any other nothing changes', async (action) => {
    const { db, act, upload, report, to, all, onDisk } = setup();
    for (const [n, state] of STATES.entries()) {
      db.exec('DELETE FROM gallery_banned');
      const id = await upload(`Doe ${words(n * 1000, n * 1000 + 400)}`, { course: `CSE ${n + 1}` });
      await report(id, {}, { ip: `10.0.0.${n}` });
      to(id, state, 'why');
      const tables = () => ['gallery_files', 'gallery_instructors', 'gallery_prints', 'gallery_reports', 'gallery_banned'].map(all);
      const before = [tables(), onDisk(id)];
      const res = await act(id, action, { placement });
      if (FITS[action].includes(state)) {
        expect(res.status, state).toBe(200);
        expect(tables(), state).not.toEqual(before[0]);
      } else {
        expect(await answer(res), state).toEqual(WRONG_STATE);
        expect([tables(), onDisk(id)], state).toEqual(before);
      }
    }
  });

  test('an unknown file is 404, an action that does not exist 400', async () => {
    const { act, upload, row } = setup();
    const id = await upload(TEXT);
    const before = row(id);
    for (const unknown of [UNKNOWN, 'nonsense']) expect(await answer(act(unknown, 'hide'))).toEqual(NOT_FOUND);
    for (const [action, more] of [['delete', {}], ['move', {}], ['move', { placement: { course: 'CSE 12' } }]] as const) {
      expect(await answer(act(id, action, more))).toEqual([400, { error: 'invalid_request' }]);
    }
    expect(await answer(act(id, 'hide', { pad: 'x'.repeat(16 * 1024) }))).toEqual([413, { error: 'too_large' }]);
    expect(row(id)).toEqual(before);
  });

  test('of two tabs that decide at once, the second finds it decided', async () => {
    const { act, upload, row } = setup();
    const id = await upload(TEXT, {}, { result: { pass: false, reason: 'unsure' } });
    const both = await Promise.all([answer(act(id, 'block')), answer(act(id, 'approve'))]);
    expect(both).toEqual([[200, { state: 'blocked', alsoShown: [] }], WRONG_STATE]);
    expect(row(id)!.state).toBe('blocked');
  });

  test('all of it or nothing: what fails half way leaves every row and file as it was', async () => {
    const { db, act, upload, report, row, onDisk } = setup();
    const id = await upload(TEXT);
    await report(id);
    const before = [row(id), onDisk(id)];
    // The labels are written before the prints are asked for.
    db.exec('ALTER TABLE gallery_prints RENAME TO away');
    expect((await act(id, 'move', { placement })).status).toBe(500);
    db.exec('ALTER TABLE away RENAME TO gallery_prints');
    // The rows are blocked before the reports are closed.
    db.exec("CREATE TRIGGER stuck BEFORE UPDATE ON gallery_reports BEGIN SELECT RAISE(ABORT, 'stuck'); END");
    expect((await act(id, 'block')).status).toBe(500);
    expect([row(id), onDisk(id)]).toEqual(before);
  });

  describe('hide and restore', () => {
    test('a hidden file is gone at once, from the list, its page and its images, and comes back', async () => {
      const { acted, upload, get, reader, me, listed, report, queue, statuses } = setup();
      const id = await upload(TEXT);
      await report(id);
      expect(await acted(id, 'hide')).toBe('hidden');
      expect(await listed()).toEqual([]);
      for (const path of [`/files/${id}`, `/files/${id}/pages/1`]) expect(await answer(get(path, reader))).toEqual(NOT_FOUND);
      expect(await statuses(me)).toEqual({ [id]: 'removed' });
      // Nothing is decided yet, so the report stays open.
      expect((await queue()).reports).toHaveLength(1);
      expect(await acted(id, 'restore')).toBe('shown');
      expect(await listed()).toEqual(['MATH 20D']);
      expect((await get(`/files/${id}/pages/1`, reader)).status).toBe(200);
    });

    test('a held file can be hidden too, and goes back to where it was, never straight into the gallery', async () => {
      const { acted, upload, get, reader, me, listed, row, onDisk, outcome, queue, statuses } = setup();
      const id = await upload(TEXT, {}, { result: { pass: false, reason: 'explicit' } });
      const files = onDisk(id);
      const told = await (await get('/uploads', me)).json();
      expect(told).toMatchObject({ uploads: [{ id, status: 'review' }] });
      expect(await acted(id, 'hide')).toBe('hidden');
      // Its uploader reads on what they read before, and no reason: nothing tells them that anybody has looked at it.
      expect(await (await get('/uploads', me)).json()).toEqual(told);
      expect([outcome(id), onDisk(id)]).toEqual([['hidden', 'explicit'], files]);
      expect((await queue()).held).toEqual([]);
      expect(await answer(get(`/files/${id}/pages/1`, reader))).toEqual(NOT_FOUND);
      // A copy of it waits for the owner like one of any hidden file.
      expect(outcome(await upload(NEARLY, elsewhere))).toEqual(['held', 'like_hidden']);
      await acted(id, 'move', { placement });
      expect(await acted(id, 'restore')).toBe('held');
      expect([outcome(id), await listed()]).toEqual([['held', 'explicit'], []]);
      expect(await acted(id, 'approve')).toBe('shown');
      // Now it has been shown, so it is restored to the gallery.
      await acted(id, 'hide');
      expect((await statuses())[id]).toBe('removed');
      expect(await acted(id, 'restore')).toBe('shown');
      expect(row(id)).toMatchObject({ state: 'shown', reason: null, course: 'MATH 20E' });
    });

    test('hiding a held copy of a blocked file is no way round the block', async () => {
      const { acted, upload, outcome } = setup();
      const waiting = await upload(NEARLY, elsewhere, { result: { pass: false, reason: 'unsure' } });
      await acted(await upload(TEXT), 'block');
      await acted(waiting, 'hide');
      expect(await acted(waiting, 'restore')).toBe('held');
      expect(await acted(waiting, 'approve')).toBe('refused');
      expect(outcome(waiting)).toEqual(['refused', 'taken_down']);
    });

    test('restored where a near-copy is shown by now, only one of them is', async () => {
      const { acted, upload, row, onDisk, report, queue } = setup();
      const id = await upload(TEXT);
      await report(id);
      await acted(id, 'hide');
      const fresh = await upload(`${TEXT} ${words(1000, 1060)}`);
      expect(row(fresh)).toMatchObject({ state: 'held', reason: 'like_hidden' });
      expect(await acted(fresh, 'approve')).toBe('shown');
      expect(await acted(id, 'restore')).toBe('merged');
      expect(row(id)!.merged_into).toBe(fresh);
      expect([onDisk(id), onDisk(fresh)]).toEqual([null, ['pages']]);
      expect((await queue()).reports).toMatchObject([{ fileId: fresh }]);
    });

    test.each(['hide', 'refuse', 'block'])('one the owner keeps comes back, or moves, although the same document is under "%s" elsewhere', async (action) => {
      const { acted, upload } = setup();
      const [gone, restored, moved] = [await upload(TEXT), await upload(TEXT, { quarter: 'SP25' }), await upload(TEXT, { quarter: 'FA25' })];
      await acted(restored, 'hide');
      await acted(gone, action);
      expect(await acted(restored, 'restore')).toBe('shown');
      expect(await acted(moved, 'move', { placement: { ...placement, kind: 'syllabus' } })).toBe('shown');
    });
  });

  describe('hide and block name what is still shown and like it', () => {
    const lectures = Array.from({ length: 4 }, (_, n) => `Doe ${words(n * 1000, n * 1000 + 400)}`);
    const also = async (res: Promise<Response> | Response) => ((await (await res).json()) as { alsoShown?: { id: string }[] }).alsoShown;

    test.each(['hide', 'block'])('%s: the same document in another quarter, a near-copy, and a longer file that holds it, each with its labels', async (action) => {
      const { act, upload, to, me } = setup();
      const id = await upload(lectures[0]!);
      const quarter = await upload(lectures[0]!, { quarter: 'SP25' });
      const near = await upload(lectures[0]!.replace(' w200 ', ' tuesday '), { ...elsewhere, kind: 'slides', title: 'Notes', instructors: ['Leo Doe', 'Amy Adams'] });
      const all = await upload(lectures.join(' '), { kind: 'slides', title: 'All lectures', quarter: 'FA25' });
      await upload(lectures[2]!, { quarter: 'WI25' });
      to(await upload(lectures[0]!, { quarter: 'WI24' }), 'held', 'unsure');
      const res = await act(id, action);
      const text = await res.text();
      expect([res.status, JSON.parse(text)]).toEqual([200, {
        state: action === 'hide' ? 'hidden' : 'blocked',
        alsoShown: [
          { id: near, course: 'CHEM 114A', quarter: 'SP25', kind: 'slides', title: 'Notes', instructors: ['Leo Doe', 'Amy Adams'] },
          { id: all, course: 'MATH 20D', quarter: 'FA25', kind: 'slides', title: 'All lectures', instructors: ['Jane Doe'] },
          { id: quarter, course: 'MATH 20D', quarter: 'SP25', kind: 'syllabus', title: null, instructors: ['Jane Doe'] },
        ],
      }]);
      for (const secret of [me.id, me.email]) expect(text).not.toContain(secret);
    });

    test('also what is like a version that was merged into it, and the bytes of a scan', async () => {
      const { act, upload, row } = setup();
      // Two that are not alike enough for each other, and one between them that brings them together.
      const text = (from: number) => `Doe ${words(from, from + 400)}`;
      const [left, right] = [await upload(text(0)), await upload(`${text(60)} ${words(1000, 1010)}`)];
      await upload(text(30));
      expect(row(left)).toMatchObject({ state: 'merged', merged_into: right });
      const elsewhereToo = await upload(text(0), { quarter: 'SP25' });
      expect(await also(act(right, 'block'))).toEqual([expect.objectContaining({ id: elsewhereToo })]);

      const [scan, copy] = [await upload('', { quarter: 'FA25' }), await upload('', { quarter: 'WI25' })];
      expect(await also(act(scan, 'hide'))).toEqual([expect.objectContaining({ id: copy })]);
    });

    test('for a held file too; nothing when there is nothing; and no other action says it', async () => {
      const { act, upload } = setup();
      const held = await upload(TEXT, {}, { result: { pass: false, reason: 'unsure' } });
      const shown = await upload(NEARLY, elsewhere);
      expect(await also(act(held, 'hide'))).toEqual([expect.objectContaining({ id: shown })]);
      expect(await also(act(held, 'restore'))).toBeUndefined();
      expect(await also(act(held, 'refuse'))).toBeUndefined();
      expect(await also(act(shown, 'hide'))).toEqual([]);
      expect(await answer(act(shown, 'hide'))).toEqual(WRONG_STATE);
    });
  });

  describe('approve', () => {
    const unsure = { result: { pass: false, reason: 'unsure' } as const };

    test('shows a file; one whose document names another quarter is asked about first', async () => {
      const { acted, upload, row, listed } = setup();
      expect(await acted(await upload(TEXT, {}, unsure), 'approve')).toBe('shown');
      const other = await upload(`Winter 2024 Doe ${words(2000, 2400)}`, { course: 'CSE 12' }, unsure);
      expect(await acted(other, 'approve')).toBe('asking');
      expect(row(other)!.question).not.toBeNull();
      expect(await listed()).toEqual(['MATH 20D']);
    });

    test('a near-copy of a blocked file is refused all the same', async () => {
      const { acted, upload, outcome, onDisk } = setup();
      const waiting = await upload(NEARLY, elsewhere, unsure);
      await acted(await upload(TEXT), 'block');
      expect(await acted(waiting, 'approve')).toBe('refused');
      expect([outcome(waiting), onDisk(waiting)]).toEqual([['refused', 'taken_down'], null]);
    });
  });

  describe('block', () => {
    test('takes down a file and all that was merged into it, and leaves the same document in another quarter', async () => {
      const { acted, ids, last, upload, outcome, onDisk, print, listed, statuses, me, other, report, queue } = await versions();
      const elsewhereToo = await upload(v3, { quarter: 'SP25' });
      await report(last);
      await report(elsewhereToo);
      const prints = ids.map(print);
      expect(prints.every((p) => p!.shingles)).toBe(true);
      expect(await acted(last, 'block')).toBe('blocked');
      for (const id of ids) expect([outcome(id), onDisk(id)]).toEqual([['blocked', null], null]);
      expect(ids.map(print)).toEqual(prints);
      expect([outcome(elsewhereToo), onDisk(elsewhereToo)]).toEqual([['shown', null], ['pages']]);
      expect(await listed()).toEqual(['MATH 20D']);
      expect([await statuses(me), await statuses(other)]).toEqual([
        { [ids[0]]: 'removed', [last]: 'removed', [elsewhereToo]: 'done' },
        { [ids[1]]: 'removed' },
      ]);
      expect((await queue()).reports).toMatchObject([{ fileId: elsewhereToo }]);
    });

    test('no version of it is taken again, in any course: neither the same file nor one with another date', async () => {
      const { acted, last, send, upload, outcome, listed, onDisk } = await versions();
      await acted(last, 'block');
      for (const text of [v1, v2, v3]) {
        // The same bytes are recognised when they arrive.
        const same = await send(text, elsewhere);
        const near = await upload(text.replace(' w200 ', ' tuesday '), elsewhere);
        for (const id of [same, near]) expect([outcome(id), onDisk(id)]).toEqual([['refused', 'taken_down'], null]);
      }
      expect(await listed()).toEqual([]);
    });

    test('one on its way meanwhile is refused when it arrives', async () => {
      const { acted, upload, outcome, post, me } = setup();
      const asked = await upload(`Winter 2024 ${NEARLY}`, elsewhere);
      expect(outcome(asked)).toEqual(['asking', null]);
      await acted(await upload(TEXT), 'block');
      expect(await answer(post(`/uploads/${asked}/answer`, { who: me, body: { ...elsewhere, kind: 'syllabus', newCourse: true } }))).toEqual([200, { status: 'refused' }]);
    });
  });

  describe('remove', () => {
    test('deletes a file and all that was merged into it, and a new upload is taken', async () => {
      const { acted, ids, last, all, onDisk, statuses, report, queue, listed, upload, outcome } = await versions();
      await report(last);
      expect(await acted(last, 'remove')).toBeNull();
      for (const table of ['gallery_files', 'gallery_instructors', 'gallery_prints', 'gallery_reports']) expect(all(table)).toEqual([]);
      expect(ids.map(onDisk)).toEqual([null, null, null]);
      expect([await statuses(), (await queue()).reports, await listed()]).toEqual([{}, [], []]);
      expect(outcome(await upload(v1))).toEqual(['shown', null]);
    });

    test('of a file that is being reviewed is not undone by the answer', async () => {
      const { deps, acted, upload, row, onDisk, listed } = setup();
      const id = await upload(TEXT);
      setState(deps.db, id, ['shown'], 'checking', {}, deps.now());
      const files = galleryFiles(deps.config.gallery.filesDir);
      mkdirSync(files.sheetsDir(id));
      writeFileSync(files.sheet(id, 1), 'x');
      writeFileSync(files.text(id), TEXT);
      let state: GalleryState | null | undefined;
      await tick(deps, async () => {
        state = await acted(id, 'remove');
        return { pass: true };
      });
      expect([state, row(id), onDisk(id), await listed()]).toEqual([null, null, null, []]);
      expect(error).not.toHaveBeenCalled();
    });

    describe('of a blocked file', () => {
      const also = async (res: Promise<Response> | Response) => ((await (await res).json()) as { alsoBlocked?: { id: string }[] }).alsoBlocked;

      test('names where else the document is still blocked, once for each file, until it can come back', async () => {
        const { act, acted, upload, outcome, row, me } = setup();
        const lecture = { kind: 'slides', title: 'Lecture 2' };
        const fall = await upload(TEXT, { ...lecture, quarter: 'FA26' });
        const copy = await upload(TEXT, { quarter: 'SP26' });
        const spring = await upload(`${NEARLY} ${words(1000, 1020)}`, { quarter: 'SP26' });
        expect(row(copy)).toMatchObject({ state: 'merged', merged_into: spring });
        const other = await upload(`Doe ${words(3000, 3400)}`, elsewhere);
        // Another document, although this one is in it.
        const all = await upload(`${TEXT} ${words(5000, 6000)}`, { ...lecture, title: 'All of them', quarter: 'FA25' });
        for (const id of [fall, spring, other, all]) await acted(id, 'block');

        const res = await act(fall, 'remove');
        const text = await res.text();
        expect([res.status, JSON.parse(text)]).toEqual([200, {
          state: null,
          alsoBlocked: [{ id: spring, course: 'MATH 20D', quarter: 'SP26', kind: 'syllabus', title: null, instructors: ['Jane Doe'] }],
        }]);
        for (const secret of [me.id, me.email]) expect(text).not.toContain(secret);
        expect(outcome(await upload(TEXT, { quarter: 'WI25' }))).toEqual(['refused', 'taken_down']);
        expect(await answer(act(spring, 'remove'))).toEqual([200, { state: null, alsoBlocked: [] }]);
        // No longer turned away: like any part of a blocked file, it is the owner's to judge.
        expect(outcome(await upload(TEXT, { quarter: 'WI25' }))).toEqual(['held', 'like_blocked']);
        expect(await answer(act(all, 'remove'))).toEqual([200, { state: null, alsoBlocked: [] }]);
        expect(outcome(await upload(TEXT, { quarter: 'WI25' }))).toEqual(['shown', null]);
      });

      test('also through a version that was merged into either, and by the bytes of a scan', async () => {
        const { act, acted, ids, last, upload, row } = await versions();
        // The first version alone, and the last is no copy of it.
        const first = await upload(v1, { quarter: 'SP25' });
        const [scan, again] = [await upload('', { quarter: 'FA25' }), await upload('', { quarter: 'WI25' })];
        for (const id of [last, first, scan, again]) await acted(id, 'block');
        expect(await also(act(first, 'remove'))).toEqual([expect.objectContaining({ id: last })]);
        expect(await also(act(scan, 'remove'))).toEqual([expect.objectContaining({ id: again })]);
        // One that was blocked along with another has a row of its own among the blocked ones.
        expect(row(ids[2])!.state).toBe('blocked');
        expect(await also(act(ids[1], 'remove'))).toEqual([]);
        expect(row(ids[0])!.state).toBe('blocked');
      });

      test('a copy blocked along with it, removed by itself, names the one it was merged into', async () => {
        const { act, acted, upload, row } = setup();
        const copy = await upload(TEXT);
        const id = await upload(`${NEARLY} ${words(1000, 1020)}`);
        expect(row(copy)!.merged_into).toBe(id);
        await acted(id, 'block');
        expect(await also(act(copy, 'remove'))).toEqual([expect.objectContaining({ id })]);
      });

      test('no other file says it, and no other action', async () => {
        const { act, acted, upload } = setup();
        const [hidden, blocked, shown] = [await upload(TEXT), await upload(TEXT, { quarter: 'SP25' }), await upload(TEXT, { quarter: 'FA25' })];
        await acted(hidden, 'hide');
        expect(await also(act(blocked, 'block'))).toBeUndefined();
        expect(await answer(act(hidden, 'remove'))).toEqual([200, { state: null }]);
        expect(await answer(act(shown, 'remove'))).toEqual([200, { state: null }]);
      });
    });

    test('of a blocked file lifts the ban on every version of it', async () => {
      const { acted, last, upload, outcome } = await versions();
      await acted(last, 'block');
      await acted(last, 'remove');
      for (const [n, text] of [v1, v2, v3].entries()) expect(outcome(await upload(text, { course: `CSE ${n + 1}` }))).toEqual(['shown', null]);
    });
  });

  describe('refuse', () => {
    test('ends a file and all that was merged into it, and keeps only the prints', async () => {
      const { acted, ids, last, outcome, onDisk, print, statuses, me, other, report, queue, banned } = await versions();
      await report(last);
      const prints = ids.map(print);
      expect(await acted(last, 'refuse')).toBe('refused');
      for (const id of ids) expect([outcome(id), onDisk(id)]).toEqual([['refused', null], null]);
      expect(ids.map(print)).toEqual(prints);
      expect([await statuses(me), await statuses(other)]).toEqual([{ [ids[0]]: 'refused', [last]: 'refused' }, { [ids[1]]: 'refused' }]);
      expect([(await queue()).reports, banned()]).toEqual([[], []]);
    });

    test.each([
      ['exam', 'exam'],
      ['unrelated', 'unrelated'],
      ['personal', 'personal'],
      ['explicit', 'explicit'],
      ['unsure', undefined],
      ['unavailable', undefined],
      ['like_hidden', undefined],
      ['like_refused', undefined],
      ['like_blocked', undefined],
    ])('a file held as "%s": its uploader reads the reason %s', async (reason, told) => {
      const { acted, upload, to, get, me } = setup();
      const id = await upload(TEXT);
      to(id, 'held', reason);
      await acted(id, 'refuse');
      const { uploads } = (await (await get('/uploads', me)).json()) as { uploads: object[] };
      expect(uploads).toEqual([expect.objectContaining({ status: 'refused' })]);
      expect((uploads[0] as { reason?: string }).reason).toBe(told);
    });
  });

  describe('what is like a refused file', () => {
    test('is held as such once it has passed the review, wherever it is sent; only the owner lets it in', async () => {
      const { acted, last, upload, outcome, listed, statuses, signIn } = await versions();
      await acted(last, 'refuse');
      const again = signIn('again@ucsd.edu');
      const sent: string[] = [];
      for (const text of [v1, v2, v3]) {
        sent.push(await upload(text, {}, { who: again }), await upload(text.replace(' w200 ', ' tuesday '), elsewhere, { who: again }));
      }
      expect(sent.map(outcome)).toEqual(sent.map(() => ['held', 'like_refused']));
      expect(Object.values(await statuses(again))).toEqual(sent.map(() => 'review'));
      expect(await listed()).toEqual([]);
      expect(await acted(sent[0]!, 'approve')).toBe('shown');
      expect(await acted(sent[1]!, 'refuse')).toBe('refused');
      expect(await listed()).toEqual(['MATH 20D']);
    });

    test('is held also when its uploader, or the owner for them, answers a question about it', async () => {
      const { acted, upload, outcome, post, me } = setup();
      const asked = [await upload(`Winter 2024 ${TEXT}`, { instructors: ['Leo Doe'] }), await upload(`Winter 2024 ${NEARLY}`, elsewhere)] as const;
      await acted(await upload(TEXT, { quarter: 'FA25' }), 'refuse');
      const answered = { ...elsewhere, kind: 'syllabus' };
      expect(await answer(post(`/uploads/${asked[0]}/answer`, { who: me, body: { ...answered, newCourse: true } }))).toEqual([200, { status: 'review' }]);
      expect(await acted(asked[1], 'move', { placement: answered })).toBe('held');
      expect(asked.map(outcome)).toEqual([['held', 'like_refused'], ['held', 'like_refused']]);
    });

    test('is looked at in this order: blocked, hidden, refused, shown; and each only while it is there', async () => {
      const { acted, upload, outcome, row } = setup();
      const at = (quarter: string) => upload(TEXT, { quarter });
      const [shown, refused, hidden, blocked] = [await at('WI26'), await at('SP25'), await at('FA25'), await at('WI25')];
      await acted(refused, 'refuse');
      await acted(hidden, 'hide');
      await acted(blocked, 'block');
      /** The same file and one with another date, where the first is shown. */
      const sent = async () => [outcome(await upload(TEXT)), outcome(await upload(NEARLY))];
      const both = (...is: unknown[]) => [is, is];
      expect(await sent()).toEqual(both('refused', 'taken_down'));
      // Those two were refused as copies of the blocked one, so they stand in nobody's way without it.
      await acted(blocked, 'remove');
      expect(await sent()).toEqual(both('held', 'like_hidden'));
      await acted(hidden, 'remove');
      expect(await sent()).toEqual(both('held', 'like_refused'));
      await acted(refused, 'remove');
      expect(await sent()).toEqual(both('merged', null));
      expect(row(shown)!.state).toBe('shown');
    });

    test('goes through the review like any other once the refused file has been deleted after a month', async () => {
      const { deps, clock, acted, upload, outcome, signIn } = setup();
      const id = await upload(TEXT);
      await acted(id, 'refuse');
      clock.t = new Date(clock.t.getTime() + 30 * DAY - HOUR);
      await sweep(deps);
      expect(outcome(await upload(NEARLY, {}, { who: signIn('a@ucsd.edu') }))).toEqual(['held', 'like_refused']);
      clock.t = new Date(clock.t.getTime() + HOUR);
      await sweep(deps);
      expect(outcome(await upload(NEARLY, {}, { who: signIn('b@ucsd.edu') }))).toEqual(['shown', null]);
    });
  });

  describe('refuse_ban', () => {
    const link = (db: Deps['db'], id: string, google: string | null, ucsd: string | null) => {
      db.prepare('UPDATE users SET google_sub = ? WHERE id = ?').run(google, id);
      forgetUcsd(db, id);
      if (ucsd !== null) openGallery(db, id, [whoByGoogle(ucsd)]);
    };
    const mayUpload = async (post: ReturnType<typeof setup>['post'], who: Who) => {
      const body = { course: 'CSE 12', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], fileName: 'x.pdf', bytes: 10, newCourse: true };
      return (await post('/uploads', { who, body })).status;
    };

    test('turns uploads off for the person, not only the account, and for nobody else', async () => {
      const { db, acted, ids, last, me, other, outcome, banned, signIn, post } = await versions();
      link(db, me.id, '11', '22');
      expect(await acted(last, 'refuse_ban')).toBe('refused');
      expect(ids.map((id) => outcome(id)[0])).toEqual(['refused', 'refused', 'refused']);
      expect(banned().sort()).toEqual(['email:me@ucsd.edu', 'google:11', 'google:22'].map(sha256Hex).sort());
      expect(await mayUpload(post, me)).toBe(403);
      db.prepare('DELETE FROM users WHERE id = ?').run(me.id);
      const again = signIn('somebody.new@gmail.com');
      link(db, again.id, '33', '22');
      expect(await mayUpload(post, again)).toBe(403);
      // They sent a copy that was merged into it, which is no offence of theirs.
      expect(await mayUpload(post, other)).toBe(200);
    });

    test('works twice on one person, and when the account is gone, which bans nobody', async () => {
      const { db, acted, upload, me, banned } = setup();
      const [one, two, three] = [await upload(TEXT), await upload(`Doe ${words(1000, 1400)}`), await upload(`Doe ${words(2000, 2400)}`)];
      await acted(one, 'refuse_ban');
      expect(await acted(two, 'refuse_ban')).toBe('refused');
      expect(banned().sort()).toEqual([sha256Hex('email:me@ucsd.edu')]);
      db.exec('DELETE FROM gallery_banned');
      db.prepare('DELETE FROM users WHERE id = ?').run(me.id);
      expect(await acted(three, 'refuse_ban')).toBe('refused');
      expect(banned()).toEqual([]);
    });

    test('says whether somebody was banned', async () => {
      const { db, act, upload, me, owner } = setup();
      const files = [await upload(TEXT), await upload(`Doe ${words(1000, 1400)}`), await upload(`Doe ${words(2000, 2400)}`), await upload(`Doe ${words(3000, 3400)}`, {}, { who: owner })];
      expect(await answer(act(files[0]!, 'refuse_ban'))).toEqual([200, { state: 'refused', banned: true }]);
      // They are, although not for this one.
      expect(await answer(act(files[1]!, 'refuse_ban'))).toEqual([200, { state: 'refused', banned: true }]);
      expect(await answer(act(files[3]!, 'refuse_ban'))).toEqual([200, { state: 'refused', banned: false }]);
      db.prepare('DELETE FROM users WHERE id = ?').run(me.id);
      expect(await answer(act(files[2]!, 'refuse_ban'))).toEqual([200, { state: 'refused', banned: false }]);
    });

    test('never bans the owner, whichever of their accounts sent the file', async () => {
      const { db, acted, upload, owner, signIn, banned, post } = setup();
      const second = signIn('owner.private@gmail.com');
      link(db, owner.id, '11', null);
      link(db, second.id, '44', '11'); // confirmed with the owner's school account
      const [own, ownToo] = [await upload(TEXT, {}, { who: owner }), await upload(`Doe ${words(1000, 1400)}`, {}, { who: second })];
      for (const id of [own, ownToo]) expect(await acted(id, 'refuse_ban')).toBe('refused');
      expect(banned()).toEqual([]);
      expect(await mayUpload(post, owner)).toBe(200);
    });
  });

  describe('move', () => {
    const there = { course: 'MATH 20D', quarter: 'WI25', kind: 'syllabus', instructors: ['Jane Doe'], title: null };

    test('a shown file is shown in its new place, under the labels as they are stored', async () => {
      const { acted, upload, row, get } = setup();
      const id = await upload(TEXT);
      expect(await acted(id, 'move', { placement })).toBe('shown');
      expect(row(id)).toMatchObject({
        course: 'MATH 20E', quarter: 'FA25', kind: 'slides', title: 'Lecture 2', confirmed: 1, instructors: [{ key: 'leo porter', name: 'Leo Porter' }],
      });
      expect((await get('/courses/MATH-20D')).status).toBe(404);
      expect(await (await get('/courses/MATH-20E')).json()).toMatchObject({ quarters: [{ quarter: 'FA25', instructors: [{ name: 'Leo Porter', slides: [{ id }] }] }] });
    });

    test('a shown file merges with a near-copy that is already there', async () => {
      const { acted, upload, row, onDisk } = setup();
      const [id, longer] = [await upload(TEXT), await upload(`${TEXT} ${words(1000, 1060)}`, there)];
      expect(await acted(id, 'move', { placement: there })).toBe('merged');
      expect(row(id)!.merged_into).toBe(longer);
      expect([onDisk(id), onDisk(longer)]).toEqual([null, ['pages']]);
    });

    test.each<GalleryState>(['hidden', 'held'])('a %s file gets its labels and stays where it is', async (state) => {
      const { acted, upload, to, row, onDisk, listed } = setup();
      const [id, near] = [await upload(TEXT), await upload(NEARLY, there)];
      to(id, state, 'unsure');
      expect(await acted(id, 'move', { placement: there })).toBe(state);
      expect(row(id)).toMatchObject({ state, reason: 'unsure', quarter: 'WI25' });
      expect([row(near)!.state, onDisk(id), await listed()]).toEqual(['shown', ['pages'], ['MATH 20D']]);
    });

    test('a file that waits for an answer has it by that and goes on, as if its uploader had given it', async () => {
      const { acted, upload, outcome, row, to } = setup();
      const text = (from: number) => `Winter 2025 Doe ${words(from, from + 400)}`;
      const id = await upload(text(0));
      expect(outcome(id)).toEqual(['asking', null]);
      expect(await acted(id, 'move', { placement: there })).toBe('shown');
      expect(row(id)).toMatchObject({ quarter: 'WI25', question: null, confirmed: 1 });
      // Like something the owner has hidden: that takes a word of their own.
      const again = await upload(text(0).replace(' w200 ', ' tuesday '), { quarter: 'SP25' });
      to(id, 'hidden');
      expect(await acted(again, 'move', { placement: { ...there, quarter: 'SP25' } })).toBe('held');
      expect(outcome(again)).toEqual(['held', 'like_hidden']);
    });

    test.each<[object, string]>([
      [{ course: 'nonsense' }, 'bad_course'],
      [{ quarter: 'WI28' }, 'bad_quarter'],
      [{ instructors: [] }, 'bad_instructor'],
      [{ title: ' ' }, 'title_required'],
      [{ title: 'x'.repeat(81) }, 'bad_title'],
    ])('to %j is refused like an upload, with %s', async (wrong, code) => {
      const { act, upload, row } = setup();
      const id = await upload(TEXT);
      const before = row(id);
      expect(await answer(act(id, 'move', { placement: { ...placement, ...wrong } }))).toEqual([400, { error: code }]);
      expect(row(id)).toEqual(before);
    });
  });
});

describe('a backup restored as server/deploy/README.md says', () => {
  const runbook = readFileSync(join(import.meta.dirname, '../../deploy/README.md'), 'utf8').replaceAll('\r\n', '\n');
  const carryOver = /<<'SQL'\n([^]*?)\nSQL\n/.exec(runbook)![1]!;
  const hideOne = /"(UPDATE gallery_files SET state = 'hidden'[^]*?);/.exec(runbook)![1]!;
  const doc = (n: number) => `Professor Doe ${words(n * 1000, n * 1000 + 398)}`;

  /** A gallery, a backup of it, and everything that can happen afterwards. */
  async function afterBackup() {
    const path = join(dir, 'tritonplan.db');
    const s = setup({ db: openDb(path) });
    const at = (n: number) => ({ quarter: ['WI25', 'SP25', 'FA25', 'WI24', 'SP24', 'FA24', 'WI23', 'SP23'][n]! });
    const ids = [];
    for (let n = 0; n < 7; n++) ids.push(await s.upload(doc(n), at(n)));
    s.db.exec(`VACUUM INTO '${join(dir, 'backup.db').replaceAll('\\', '/')}'`);

    const [hidden, blocked, refused, removed, merged, moved, kept] = ids as [string, string, string, string, string, string, string];
    await s.acted(hidden, 'hide');
    await s.acted(blocked, 'block');
    await s.acted(refused, 'refuse_ban');
    await s.acted(removed, 'remove');
    const late = s.signIn('late@ucsd.edu'); // nobody the backup knows
    const better = await s.upload(`${doc(4)} ${words(90_000, 90_060)}`, at(4), { who: late });
    expect(s.row(merged)!.merged_into).toBe(better);
    await s.acted(moved, 'move', { placement: { ...placement, quarter: 'SP22' } });
    const fresh = await s.upload(doc(7), at(7), { who: late });
    await s.report(kept, { contact: 'visitor@example.com' });
    const before = ['gallery_files', 'gallery_instructors', 'gallery_prints', 'gallery_reports', 'gallery_banned'].map((table) => s.all(table));
    s.db.close();
    return { ...s, path, at, before, hidden, blocked, refused, removed, merged, moved, kept, better, fresh };
  }

  /** The server on the backup, once `prepare` has been done to it with the gallery off. */
  function restored({ path, me, reader, owner, clock }: Awaited<ReturnType<typeof afterBackup>>, prepare: (db: Db) => void) {
    renameSync(path, join(dir, 'old-tritonplan.db'));
    copyFileSync(join(dir, 'backup.db'), path);
    const db = openDb(path);
    prepare(db);
    const again = setup({ db, now: () => clock.t }, [me, reader, owner]);
    return { ...again, clock };
  }

  test('keeps every takedown, ban, report and upload since the backup, and refers to no account it does not have', async () => {
    const old = await afterBackup();
    const s = restored(old, (db) => db.exec(carryOver.replaceAll('/srv/tritonplan/data', dir.replaceAll('\\', '/'))));
    expect(s.db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    await sweep(s.deps);
    const tables = ['gallery_files', 'gallery_instructors', 'gallery_prints', 'gallery_reports', 'gallery_banned'].map((table) => s.all(table));
    const lateFiles = [old.better, old.fresh];
    expect(tables).toEqual([old.before[0]!.map((row) => (lateFiles.includes(row.id as string) ? { ...row, uploader_id: null } : row)), ...old.before.slice(1)]);

    const opens = async (id: string) => (await s.get(`/files/${id}/pages/1`, s.reader)).status;
    for (const id of [old.hidden, old.blocked, old.refused, old.removed, old.merged]) expect(await opens(id), id).toBe(404);
    for (const id of [old.better, old.moved, old.kept, old.fresh]) expect(await opens(id), id).toBe(200);
    const other = s.signIn('somebody@ucsd.edu');
    const again = async (n: number) => s.outcome(await s.upload(doc(n), { quarter: 'SP22' }, { who: other }));
    expect([await again(0), await again(1), await again(2)]).toEqual([['held', 'like_hidden'], ['refused', 'taken_down'], ['held', 'like_refused']]);
    const form = { ...elsewhere, kind: 'syllabus', fileName: 'x.pdf', bytes: 10, newCourse: true };
    expect(await answer(s.post('/uploads', { who: s.me, body: form }))).toEqual([403, { error: 'uploads_off' }]);
    expect((await s.queue()).reports).toMatchObject([{ fileId: old.kept }]);
    s.db.close();
  });

  test('without the old one, what is hidden by hand stays away, also when its pages are gone', async () => {
    const old = await afterBackup();
    const s = restored(old, (db) => {
      for (const id of [old.hidden, old.blocked, old.fresh]) db.exec(hideOne.replace('$id', id));
    });
    // The backup by itself would show them again.
    expect(s.outcome(old.refused)).toEqual(['shown', null]);
    await sweep(s.deps);
    expect([old.hidden, old.blocked].map(s.outcome)).toEqual([['hidden', null], ['hidden', null]]);
    for (const id of [old.hidden, old.blocked]) expect(s.row(id)!.state_at).toBe(s.row(id)!.updated_at);
    // Those whose pages went with the decision leave the listing by themselves.
    expect([old.refused, old.removed].map(s.outcome)).toEqual([['failed', 'broken'], ['failed', 'broken']]);
    for (const n of [0, 1]) expect(s.outcome(await s.upload(doc(n), { quarter: 'SP22' }))).toEqual(['held', 'like_hidden']);
    expect(await s.acted(old.blocked, 'block')).toBe('blocked');
    expect(s.outcome(await s.upload(doc(1), { quarter: 'SP22' }))).toEqual(['refused', 'taken_down']);
    s.db.close();
  });
});
