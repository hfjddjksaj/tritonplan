import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createApp } from '../app';
import { createSession } from '../auth/sessions';
import { createUser } from '../auth/users';
import { testDeps } from '../test-helpers';
import { openGalleryByAddress } from './access';
import { galleryFiles } from './files';
import { insertFile, setState, type GalleryState } from './store';

const now = new Date('2026-01-15T12:00:00.000Z');
const IMAGE = 'not really a jpeg';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tp-gallery-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function setup({ enabled = true } = {}) {
  const base = testDeps();
  const deps = testDeps({ config: { ...base.config, gallery: { ...base.config.gallery, enabled, filesDir: dir } } });
  const app = createApp(deps);
  const signIn = (email: string) => {
    const { id } = createUser(deps.db, { email, verified: true }, now);
    openGalleryByAddress(deps.db, id);
    return { id, email, cookie: `tp_session=${createSession(deps.db, id, now)}` };
  };
  const uploader = signIn('uploader@ucsd.edu');
  const owner = signIn('owner@ucsd.edu');
  const gmail = signIn('someone@gmail.com');
  const ucsd = signIn('reader@ucsd.edu');
  const files = galleryFiles(dir);
  const add = (state: GalleryState = 'shown', pages: number | null = 2) => {
    const id = insertFile(
      deps.db,
      { course: 'MATH 20D', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], title: 'Outline', ext: 'docx', bytes: 10, uploaderId: uploader.id },
      now,
    );
    setState(deps.db, id, ['uploading'], state, { pages, reason: 'looks odd' }, now);
    if (pages) {
      mkdirSync(files.pagesDir(id), { recursive: true });
      for (let n = 1; n <= pages; n++) writeFileSync(files.page(id, n), IMAGE);
    }
    return id;
  };
  /** A file that was shown until a better copy took its place, and its pages with it. */
  const mergedAway = () => {
    const id = add();
    setState(deps.db, id, ['shown'], 'merged', {}, now);
    rmSync(files.pagesDir(id), { recursive: true });
    return id;
  };
  const get = (path: string, who?: { cookie: string }, ip?: string) =>
    app.request(`/api/gallery${path}`, { headers: { ...(who && { Cookie: who.cookie }), ...(ip && { 'X-Real-IP': ip }) } });
  return { deps, app, files, add, mergedAway, get, uploader, owner, gmail, ucsd };
}

const answer = async (res: Response) => [res.status, await res.json()];

describe('browsing', () => {
  test('anyone may list courses and one course, and no answer names the uploader', async () => {
    const { add, get, uploader, owner, ucsd } = setup();
    const id = add();
    const courses = await get('/courses');
    expect(courses.status).toBe(200);
    const listing = await get('/courses/math-020d');
    const texts = [await courses.text(), await listing.text(), await (await get(`/files/${id}`, ucsd)).text(), await (await get(`/files/${id}`, owner)).text()];
    expect(JSON.parse(texts[0]!)).toEqual({ courses: [{ course: 'MATH 20D', syllabi: 1, slides: 0, quarters: ['WI26'] }] });
    expect(JSON.parse(texts[1]!)).toEqual({
      course: 'MATH 20D',
      quarters: [{ quarter: 'WI26', instructors: [{ name: 'Jane Doe', syllabi: [{ id, title: 'Outline', pages: 2 }], slides: [] }] }],
    });
    for (const text of texts) {
      expect(text).not.toContain(uploader.id);
      expect(text).not.toContain(uploader.email);
      expect(text).not.toContain('docx');
    }
  });

  test('a course with nothing shown, or a slug that is no course, is 404', async () => {
    const { add, get } = setup();
    add('held');
    for (const slug of ['MATH-20D', 'CSE-12', 'nonsense']) {
      expect(await answer(await get(`/courses/${slug}`)), slug).toEqual([404, { error: 'not_found' }]);
    }
  });

  test('the two public routes share 3,000 requests per address', async () => {
    const { get } = setup();
    for (let i = 0; i < 1500; i++) {
      expect((await get('/courses', undefined, '1.2.3.4')).status).toBe(200);
      expect((await get('/courses/CSE-12', undefined, '1.2.3.4')).status).toBe(404);
    }
    for (const path of ['/courses', '/courses/CSE-12']) {
      const res = await get(path, undefined, '1.2.3.4');
      expect(res.status).toBe(429);
      expect(await res.json()).toEqual({ error: 'rate_limited', retryAfter: 900 });
    }
    expect((await get('/courses', undefined, '5.6.7.8')).status).toBe(200);
  }, 30_000);

  test('/access says who may open files', async () => {
    const { get, owner, gmail, ucsd } = setup();
    expect(await answer(await get('/access'))).toEqual([401, { error: 'unauthorized' }]);
    expect(await answer(await get('/access', gmail))).toEqual([200, { access: false, owner: false, questions: 0 }]);
    expect(await answer(await get('/access', ucsd))).toEqual([200, { access: true, owner: false, questions: 0 }]);
    expect(await answer(await get('/access', owner))).toEqual([200, { access: true, owner: true, questions: 0, waiting: 0 }]);
  });

  test("/access counts the caller's own questions, inside the 30 days that their list reaches back", async () => {
    const { deps, add, get, uploader, ucsd } = setup();
    const made = (id: string, days: number, userId = uploader.id) =>
      deps.db
        .prepare('UPDATE gallery_files SET created_at = ?, uploader_id = ? WHERE id = ?')
        .run(new Date(now.getTime() - days * 86_400_000).toISOString(), userId, id);
    made(add('asking'), 1);
    made(add('asking'), 31);
    made(add('asking'), 1, ucsd.id);
    made(add('held'), 1);
    expect(await answer(await get('/access', uploader))).toEqual([200, { access: true, owner: false, questions: 1 }]);
  });

  test('/access tells the owner, and nobody else, how much waits for them', async () => {
    const { deps, add, get, owner, ucsd } = setup();
    const id = add('held');
    add('held');
    add('shown');
    const report = deps.db.prepare(
      "INSERT INTO gallery_reports (id, file_id, reason, message, contact, created_at, closed_at) VALUES (?, ?, 'other', '', NULL, ?, ?)",
    );
    for (const [n, closed] of [null, null, null, now.toISOString()].entries()) report.run(`r${n}`, id, now.toISOString(), closed);
    expect(await answer(await get('/access', owner))).toEqual([200, { access: true, owner: true, questions: 0, waiting: 5 }]);
    expect(await answer(await get('/access', ucsd))).toEqual([200, { access: true, owner: false, questions: 0 }]);
  });
});

describe('opening a file', () => {
  test('needs a session and UCSD access', async () => {
    const { add, get, gmail, ucsd } = setup();
    const id = add();
    for (const path of [`/files/${id}`, `/files/${id}/pages/1`]) {
      expect(await answer(await get(path))).toEqual([401, { error: 'unauthorized' }]);
      expect(await answer(await get(path, gmail))).toEqual([403, { error: 'ucsd_only' }]);
      expect((await get(path, ucsd)).status).toBe(200);
    }
    // Without access nothing is said about whether the file exists.
    expect((await get('/files/nonsense', gmail)).status).toBe(403);
  });

  test('the owner needs no UCSD access of their own', async () => {
    const { deps, add, get, gmail } = setup();
    const id = add('held');
    deps.config.gallery.ownerEmail = gmail.email;
    expect((await get(`/files/${id}`, gmail)).status).toBe(200);
    expect((await get(`/files/${id}/pages/1`, gmail)).status).toBe(200);
  });

  test('describes a file, with its state, its reason and its day for the owner only', async () => {
    const { add, get, owner, ucsd } = setup();
    const id = add();
    const file = { id, course: 'MATH 20D', quarter: 'WI26', kind: 'syllabus', title: 'Outline', instructors: ['Jane Doe'], pages: 2, sizes: [] };
    expect(await answer(await get(`/files/${id}`, ucsd))).toEqual([200, file]);
    expect(await answer(await get(`/files/${id}`, owner))).toEqual([200, { ...file, state: 'shown', reason: 'looks odd', addedOn: '2026-01-15' }]);
  });

  test('has the number of the listing, in every answer', async () => {
    const { add, get, owner, ucsd } = setup();
    const ids = [add(), add(), add()].sort();
    const [{ instructors }] = ((await (await get('/courses/math-020d')).json()) as { quarters: [{ instructors: { syllabi: unknown[] }[] }] }).quarters;
    expect(instructors[0]!.syllabi).toMatchObject(ids.map((id, i) => ({ id, number: i + 1 })));
    for (const who of [ucsd, owner]) {
      for (const [i, id] of ids.entries()) expect(await (await get(`/files/${id}`, who)).json()).toMatchObject({ id, number: i + 1 });
    }
    const held = add('held');
    expect(await (await get(`/files/${held}`, owner)).json()).not.toHaveProperty('number');
  });

  test('the names on a file are spelled as its course spells them, for the owner as the file has them', async () => {
    const { deps, add, get, owner, ucsd } = setup();
    const [first, second, elsewhere] = [add(), add(), add()];
    const spell = (id: string, name: string, on: string) => {
      deps.db.prepare('UPDATE gallery_instructors SET name = ? WHERE file_id = ?').run(name, id);
      deps.db.prepare('UPDATE gallery_files SET created_at = ? WHERE id = ?').run(on, id);
    };
    spell(first, 'Jane Doe', '2026-01-10');
    spell(second, 'jane q. DOE', '2026-01-12');
    spell(elsewhere, 'JANE DOE', '2026-01-08');
    deps.db.prepare("UPDATE gallery_files SET course = 'CSE 12' WHERE id = ?").run(elsewhere);
    deps.db.prepare("UPDATE gallery_files SET quarter = 'FA25' WHERE id = ?").run(first);
    deps.db.prepare("INSERT INTO gallery_instructors (file_id, key, name, pos) VALUES (?, 'amy adams', 'Amy Adams', 1)").run(second);
    const names = async (id: string, who: { cookie: string }) => ((await (await get(`/files/${id}`, who)).json()) as { instructors: string[] }).instructors;
    expect([await names(first, ucsd), await names(second, ucsd), await names(elsewhere, ucsd)]).toEqual([['Jane Doe'], ['Jane Doe', 'Amy Adams'], ['JANE DOE']]);
    expect([await names(first, owner), await names(second, owner)]).toEqual([['Jane Doe'], ['jane q. DOE', 'Amy Adams']]);
    const listing = (await (await get('/courses/math-020d')).json()) as { quarters: { instructors: { name: string }[] }[] };
    expect(listing.quarters.map((q) => q.instructors.map((i) => i.name))).toEqual([['Amy Adams', 'Jane Doe'], ['Jane Doe']]);
  });

  test('which of the files came first is in no answer: with other days they are all the same', async () => {
    const { deps, add, get, ucsd, uploader } = setup();
    const ids = Array.from({ length: 6 }, () => add());
    ids.slice(3).forEach((id) => deps.db.prepare("UPDATE gallery_files SET kind = 'slides' WHERE id = ?").run(id));
    // Two of them are the same to a sort that goes by letters without their marks.
    const names = ['Ann Søre', 'Ann Sore', 'Ann D', 'Ann A', 'Ann C', 'Ann F'];
    ids.forEach((id, i) => {
      deps.db.prepare('UPDATE gallery_instructors SET name = ?, key = ? WHERE file_id = ?').run(names[i]!, names[i]!.toLowerCase(), id);
      insertFile(deps.db, { course: 'CSE 12', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], title: null, ext: 'pdf', bytes: 1, uploaderId: uploader.id }, now);
    });
    deps.db.exec("UPDATE gallery_files SET state = 'shown', pages = 1 WHERE course = 'CSE 12'");
    const paths = [
      '/courses', '/courses/math-020d', '/courses/cse-12', '/suggest?course=math-20d', '/suggest/instructors?q=ann',
      ...ids.map((id) => `/files/${id}`),
    ];
    const answers = async () => Promise.all(paths.map(async (path) => (await get(path, ucsd)).text()));
    const days = (order: 'ASC' | 'DESC') => {
      const rows = deps.db.prepare(`SELECT id FROM gallery_files ORDER BY rowid ${order}`).all() as { id: string }[];
      rows.forEach(({ id }, i) => {
        const day = new Date(now.getTime() - i * 86_400_000).toISOString();
        deps.db.prepare('UPDATE gallery_files SET created_at = ?1, updated_at = ?1, state_at = ?1, shown_at = ?1 WHERE id = ?2').run(day, id);
      });
    };
    days('ASC');
    const before = await answers();
    expect(before[1]!.match(/Ann/g)).toHaveLength(6);
    days('DESC');
    expect(await answers()).toEqual(before);
  });

  test('says how large each page is, as stored', async () => {
    const { deps, add, get, ucsd } = setup();
    const id = add();
    deps.db.prepare('UPDATE gallery_files SET sizes = ? WHERE id = ?').run('[[1700,2200],[2000,1125]]', id);
    expect(await (await get(`/files/${id}`, ucsd)).json()).toMatchObject({ sizes: [[1700, 2200], [2000, 1125]] });
  });

  test('only the file asked for must have been in the gallery, not those it went through', async () => {
    const { deps, add, mergedAway, get, ucsd } = setup();
    const [a, b, c] = [mergedAway(), add('merged', null), add()];
    const into = deps.db.prepare('UPDATE gallery_files SET merged_into = ? WHERE id = ?');
    into.run(b, a);
    into.run(c, b);
    expect(await (await get(`/files/${a}`, ucsd)).json()).toMatchObject({ id: c });
    expect(await answer(await get(`/files/${b}`, ucsd))).toEqual([404, { error: 'not_found' }]);
  });

  test('a file merged away answers with the one that stands, however many merges ago', async () => {
    const { deps, add, mergedAway, get, owner, ucsd } = setup();
    const c = add();
    const [a, b] = [mergedAway(), mergedAway()];
    const into = deps.db.prepare('UPDATE gallery_files SET merged_into = ? WHERE id = ?');
    into.run(b, a);
    into.run(c, b);
    deps.db.prepare("UPDATE gallery_files SET course = 'CSE 12', quarter = 'FA25', title = 'Older' WHERE id <> ?").run(c);
    const standing = await (await get(`/files/${c}`, ucsd)).json();
    for (const id of [a, b]) {
      expect(await answer(await get(`/files/${id}`, ucsd))).toEqual([200, standing]);
      expect(standing).toMatchObject({ id: c, course: 'MATH 20D', quarter: 'WI26', title: 'Outline', pages: 2 });
      for (const who of [ucsd, owner]) expect((await get(`/files/${id}/pages/1`, who)).status).toBe(404);
    }
    setState(deps.db, c, ['shown'], 'hidden', {}, now);
    for (const id of [a, b, c]) {
      expect(await answer(await get(`/files/${id}`, ucsd))).toEqual([404, { error: 'not_found' }]);
      expect(await (await get(`/files/${id}`, owner)).json()).toMatchObject({ id: c, state: 'hidden' });
    }
  });

  test('merges that lead nowhere, or in a circle, are 404', async () => {
    const { deps, add, get, owner } = setup();
    const [a, b, lost] = [add('merged', null), add('merged', null), add('merged', null)];
    const into = deps.db.prepare('UPDATE gallery_files SET merged_into = ? WHERE id = ?');
    into.run(b, a);
    into.run(a, b);
    into.run('1b4e28ba-2fa1-41d2-883f-0016d3cca427', lost);
    for (const id of [a, b, lost]) expect((await get(`/files/${id}`, owner)).status).toBe(404);
  });

  test('a page is its image, not to be kept or sniffed', async () => {
    const { app, add, get, ucsd } = setup();
    const id = add();
    const res = await get(`/files/${id}/pages/2`, ucsd);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/jpeg');
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Content-Length')).toBe(String(IMAGE.length));
    expect(await res.text()).toBe(IMAGE);
    const head = await app.request(`/api/gallery/files/${id}/pages/2`, { method: 'HEAD', headers: { Cookie: ucsd.cookie } });
    expect([head.status, head.headers.get('Content-Length'), await head.text()]).toEqual([200, String(IMAGE.length), '']);
  });

  test.each(['held', 'hidden'] as const)('a %s file is 404 for UCSD and open to the owner', async (state) => {
    const { add, get, owner, ucsd } = setup();
    const id = add(state);
    for (const path of [`/files/${id}`, `/files/${id}/pages/1`]) {
      expect(await answer(await get(path, ucsd))).toEqual([404, { error: 'not_found' }]);
      expect((await get(path, owner)).status).toBe(200);
    }
  });

  test('a file without page images is 404 even for the owner', async () => {
    const { files, add, get, owner } = setup();
    const unconverted = add('converting', null);
    const dropped = add('refused');
    files.drop(dropped, 'all');
    for (const id of [unconverted, dropped]) {
      expect((await get(`/files/${id}`, owner)).status).toBe(404);
      expect((await get(`/files/${id}/pages/1`, owner)).status).toBe(404);
    }
  });

  test('a page that does not exist is 404', async () => {
    const { files, add, get, ucsd } = setup();
    const id = add();
    // An image beyond the page count is not a page.
    writeFileSync(files.page(id, 3), IMAGE);
    for (const n of ['0', '3', '01', '1e3', '-1', '1.0', 'x']) {
      expect(await answer(await get(`/files/${id}/pages/${n}`, ucsd)), n).toEqual([404, { error: 'not_found' }]);
    }
    rmSync(files.page(id, 2));
    expect(await answer(await get(`/files/${id}/pages/2`, ucsd))).toEqual([404, { error: 'not_found' }]);
  });

  test('an id that is not a UUID is 404 before the database or the disk is asked', async () => {
    const { deps, add, get, ucsd } = setup();
    const id = add();
    // A row that would be served if the id were looked up.
    deps.db.prepare('DELETE FROM gallery_instructors').run();
    deps.db.prepare("UPDATE gallery_files SET id = 'not-a-uuid' WHERE id = ?").run(id);
    for (const path of ['/files/not-a-uuid', '/files/not-a-uuid/pages/1', '/files/..%2F..', '/files/..%2F../pages/1']) {
      expect(await answer(await get(path, ucsd)), path).toEqual([404, { error: 'not_found' }]);
    }
  });

  test('page images have their own budget of 2000 an hour', async () => {
    const { app, add, get, ucsd } = setup();
    const id = add();
    for (let i = 0; i < 2000; i++) {
      const res = await get(`/files/${id}/pages/1`, ucsd);
      expect(res.status).toBe(200);
      await res.body!.cancel();
    }
    expect(await answer(await get(`/files/${id}/pages/1`, ucsd))).toEqual([429, { error: 'rate_limited', retryAfter: 3600 }]);
    expect((await app.request('/api/state', { headers: { Cookie: ucsd.cookie } })).status).toBe(200);
    expect((await get(`/files/${id}`, ucsd)).status).toBe(200);
  }, 30_000);

  test('an account without access spends that budget too, before its documents are read to see whether it has any', async () => {
    const { add, get, gmail, ucsd } = setup();
    const id = add();
    for (let i = 0; i < 2000; i++) expect((await get(`/files/${id}/pages/1`, gmail)).status).toBe(403);
    expect(await answer(await get(`/files/${id}/pages/1`, gmail))).toEqual([429, { error: 'rate_limited', retryAfter: 3600 }]);
    expect((await get(`/files/${id}/pages/1`, ucsd)).status).toBe(200);
  }, 30_000);
});

test('with the gallery off every route is not_found, signed in or not', async () => {
  const { add, get, owner } = setup({ enabled: false });
  const id = add();
  for (const path of ['', '/courses', '/courses/MATH-20D', '/access', `/files/${id}`, `/files/${id}/pages/1`, '/anything/else']) {
    for (const who of [undefined, owner]) {
      expect(await answer(await get(path, who)), path).toEqual([404, { error: 'not_found' }]);
    }
  }
});
