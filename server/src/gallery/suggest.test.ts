import { SYNC_LIMITS } from '@triton/shared';
import { describe, expect, test } from 'vitest';
import { createApp } from '../app';
import { createSession } from '../auth/sessions';
import { createUser } from '../auth/users';
import { replaceTeachers } from '../rmp/store';
import { testDeps } from '../test-helpers';
import { openGalleryByAddress } from './access';
import { insertFile, setState } from './store';

function setup() {
  const deps = testDeps();
  const app = createApp(deps);
  const signIn = (email: string) => {
    const { id } = createUser(deps.db, { email, verified: true }, deps.now());
    openGalleryByAddress(deps.db, id);
    return { id, cookie: `tp_session=${createSession(deps.db, id, deps.now())}` };
  };
  const me = signIn('me@ucsd.edu');
  const get = async (path: string, who: { cookie: string } | null = me) => {
    const res = await app.request(`/api/gallery/suggest${path}`, { headers: who ? { Cookie: who.cookie } : {} });
    return [res.status, await res.json()] as const;
  };
  const names = async (q: string) => (await get(`/instructors?q=${encodeURIComponent(q)}`))[1];
  const forCourse = async (course: string) => (await get(`?course=${encodeURIComponent(course)}`))[1];
  const shown = (instructors: string[], quarter = 'WI26', course = 'MATH 20D', state: 'shown' | 'held' = 'shown') => {
    const id = insertFile(deps.db, { course, quarter, kind: 'syllabus', instructors, title: null, ext: 'pdf', bytes: 1, uploaderId: me.id }, deps.now());
    setState(deps.db, id, ['uploading'], state, { pages: 1 }, deps.now());
  };
  let pooled = 0;
  const pool = (data: unknown, userId = me.id, id = `c${pooled++}`) =>
    deps.db
      .prepare('INSERT INTO pool_courses (user_id, course_id, data, updated_at) VALUES (?, ?, ?, ?)')
      .run(userId, id, typeof data === 'string' ? data : JSON.stringify(data), deps.now().toISOString());
  const course = (courseCode: string, ...instructors: unknown[]) => ({ courseCode, options: [{ components: [{ instructors }] }] });
  const teachers = (...rows: [first: string, last: string, ratings?: number][]) =>
    replaceTeachers(
      deps.db,
      rows.map(([firstName, lastName, numRatings = 0], i) => ({ legacyId: i + 1, firstName, lastName, numRatings, department: null, avgRating: null })),
      deps.now().toISOString(),
    );
  return { deps, me, signIn, get, names, forCourse, shown, pool, course, teachers };
}

describe('suggestions for a course', () => {
  test('writes the course one way, says whether it is known, and lists shown names before the own pool', async () => {
    const s = setup();
    s.shown(['Old Hand', 'Jane Doe'], 'FA25');
    s.shown(['Leo Porter'], 'WI26');
    s.shown(['Held Back'], 'WI26', 'MATH 20D', 'held');
    s.shown(['Else Where'], 'WI26', 'CSE 12');
    s.pool(s.course('MATH-020D', 'Doe, Jane', 'My Professor'));
    s.pool(s.course('CSE 30', 'Not This'));
    const other = s.signIn('other@ucsd.edu');
    s.pool(s.course('MATH 20D', 'Their Professor'), other.id);
    expect(await s.forCourse('math-020d')).toEqual({
      course: 'MATH 20D', known: true, instructors: ['Leo Porter', 'Jane Doe', 'Old Hand', 'My Professor'],
    });
  });

  test('a name keeps the spelling that was there first', async () => {
    const s = setup();
    s.shown(['Jane Q. Doe'], 'FA25');
    s.shown(['jane doe'], 'WI26');
    expect(await s.forCourse('MATH 20D')).toMatchObject({ instructors: ['Jane Q. Doe'] });
    expect(await s.names('jane')).toEqual(['Jane Q. Doe']);
  });

  test('gives at most ten', async () => {
    const s = setup();
    const many = [...'abcdefghijkl'].map((l) => `Prof ${l}`);
    s.pool(s.course('MATH 20D', ...many));
    expect(await s.forCourse('MATH 20D')).toMatchObject({ instructors: many.slice(0, 10) });
  });

  test('answers for a course nobody has, and for what is no course', async () => {
    const s = setup();
    expect(await s.forCourse('MATH 20D')).toEqual({ course: 'MATH 20D', known: false, instructors: [] });
    expect(await s.forCourse('nonsense')).toEqual({ course: null, known: false, instructors: [] });
    expect((await s.get(''))[1]).toEqual({ course: null, known: false, instructors: [] });
  });

  test('reads a pool of any shape', async () => {
    const s = setup();
    for (const data of ['not json', 'null', '7', `${'['.repeat(100_000)}${']'.repeat(100_000)}`]) s.pool(data);
    s.pool({ courseCode: { toString: 1 }, options: [] });
    s.pool({ courseCode: 'MATH 20D', options: 'none' });
    s.pool({ courseCode: 'MATH 20D', options: [null, { components: [null, { instructors: 'Leo' }] }] });
    s.pool(s.course('MATH 20D', 7, null, ['x'], 'http://x', 'Porter, Leo'));
    expect(await s.forCourse('MATH 20D')).toMatchObject({ instructors: ['Leo Porter'] });
    expect(await s.names('le')).toEqual(['Leo Porter']);
  });
});

describe('a pool that is not a timetable', () => {
  /** About what a real course weighs: its sections and their meetings. */
  const honest = (n: number, instructor: string) => ({
    courseCode: `CSE ${n}`,
    options: Array.from({ length: 12 }, () => ({
      components: ['LE', 'DI', 'LA'].map((type) => ({ type, instructors: [instructor], meetings: [{ days: ['Tue', 'Thu'], start: '11:00', end: '12:20', building: 'Galbraith Hall', room: '242' }] })),
    })),
  });
  const word = (i: number) => [...i.toString(26)].map((d) => String.fromCharCode(97 + parseInt(d, 26))).join('');
  const marks = '\u0301\u0316'.repeat(40_000);

  /** Documents of about `bytes` bytes each, as many as fill an account. */
  const hostile: [string, number, (bytes: number, i: number) => string][] = [
    ['one string of combining marks', 160_000, () => JSON.stringify({ courseCode: 'MATH 20D', options: [{ components: [{ instructors: ['a' + marks] }] }] })],
    ['names just short enough to be read, all combining marks', 200_000, (bytes, i) =>
      JSON.stringify({ courseCode: 'MATH 20D', options: [{ components: [{ instructors: Array.from({ length: bytes / 500 }, (_, n) => `${word(i)}${word(n)}a${marks.slice(0, 190)}`) }] }] })],
    ['a very long list of short names', 990_000, (bytes) => JSON.stringify({ courseCode: 'MATH 20D', options: [{ components: [{ instructors: Array(bytes / 5).fill('Le') }] }] })],
    ['short names that all differ', 240_000, (bytes, i) =>
      JSON.stringify({ courseCode: 'MATH 20D', options: [{ components: [{ instructors: Array.from({ length: bytes / 20 }, (_, n) => `Le ${word(i)} ${word(n)}`) }] }] })],
    ['keys that all differ', 240_000, (bytes, i) => `[${Array.from({ length: bytes / 12 }, (_, n) => `{"${word(i)}${word(n)}":1}`)}]`],
    ['lists within lists', 240_000, (bytes) => '['.repeat(bytes / 2) + ']'.repeat(bytes / 2)],
  ];

  test.each(hostile)('%s, to the account limit, does not hold the server up', async (_, bytes, make) => {
    const s = setup();
    for (let i = 0; i < SYNC_LIMITS.maxAccountBytes / bytes - 1; i++) s.pool(make(bytes, i));
    await s.forCourse('MATH 20D'); // reads the known courses, once an hour
    for (const ask of [() => s.names('le'), () => s.forCourse('MATH 20D')]) {
      const times: number[] = [];
      for (let i = 0; i < 3; i++) {
        const started = performance.now();
        await ask();
        times.push(performance.now() - started);
      }
      // Under 20 ms on a developer's machine. The room is for a busy one: without the limits it was up to minutes.
      expect(Math.min(...times)).toBeLessThan(1000);
    }
  }, 60_000);

  test('an honest pool of many courses gives every name', async () => {
    const s = setup();
    const names = Array.from({ length: 60 }, (_, i) => `Prof Q${word(i)}-x`);
    names.forEach((name, i) => s.pool(honest(i + 1, name)));
    for (const [i, name] of names.entries()) {
      expect(await s.names(name)).toEqual([name]);
      expect(await s.forCourse(`CSE ${i + 1}`)).toMatchObject({ instructors: [name] });
    }
  });

  test('the other courses of a very large pool use up nothing when one is asked for', async () => {
    const s = setup();
    for (let n = 1; n <= 300; n++) s.pool(honest(n, 'Not This'), s.me.id, `CSE-${n}|2026|FA`);
    s.pool({ ...honest(1, 'Leo Porter'), courseCode: 'MATH-020D' }, s.me.id, 'MATH-020D|2026|FA');
    s.pool({ ...honest(1, 'Jane Doe'), courseCode: 'MATH 20D' }, s.me.id, 'a client that names it otherwise');
    expect(await s.forCourse('MATH 20D')).toMatchObject({ instructors: ['Leo Porter', 'Jane Doe'] });
  });

  test('a document far larger than a course is left out, and the others are still read', async () => {
    const s = setup();
    s.pool({ ...s.course('MATH 20D', 'Leo Huge'), padding: 'x'.repeat(300_000) });
    s.pool(s.course('MATH 20D', 'Leo Porter', 'Leo '.repeat(60)));
    expect(await s.names('le')).toEqual(['Leo Porter']);
  });
});

describe('suggestions for a name', () => {
  test('match the start of the first name, the last name or the full name, folded', async () => {
    const s = setup();
    s.teachers(['José', 'Díaz'], ['Maria', 'De La Cruz'], ['Leo M.', 'Porter']);
    for (const q of ['jos', 'DIA', 'Jose Di']) expect(await s.names(q)).toEqual(['José Díaz']);
    expect(await s.names('de la')).toEqual(['Maria De La Cruz']);
    expect(await s.names('leo por')).toEqual(['Leo M. Porter']);
    for (const q of ['ose', 'iaz', 'La Cruz']) expect(await s.names(q)).toEqual([]);
    s.shown(['Zed Young']);
    for (const q of ['ze', 'you', 'zed y']) expect(await s.names(q)).toEqual(['Zed Young']);
  });

  test('match with a middle initial while it is being typed, wherever the name comes from', async () => {
    const s = setup();
    s.teachers(['Ann B.', 'Rated']);
    s.shown(['Leo Porter']);
    s.shown(['Leo M. Porter'], 'WI25');
    s.pool(s.course('MATH 20D', 'Jane Q.Doe'));
    for (const q of ['ann b', 'ann b.', 'ann b. r', 'ann r']) expect(await s.names(q), q).toEqual(['Ann B. Rated']);
    for (const q of ['leo m', 'leo m.']) expect(await s.names(q), q).toEqual(['Leo M. Porter']);
    expect(await s.names('leo m. por')).toHaveLength(1); // one person, in either spelling
    expect(await s.names('jane q')).toEqual(['Jane Q.Doe']);
    expect(await s.names('leo x')).toEqual([]);
  });

  test('match from any later word of a name in one piece, which does not say where the last name begins', async () => {
    const s = setup();
    s.shown(['Maria De La Cruz']);
    s.pool(s.course('MATH 20D', 'Ludwig van Beethoven'));
    for (const q of ['maria', 'de la', 'la cr', 'cruz', 'maria de']) expect(await s.names(q), q).toEqual(['Maria De La Cruz']);
    expect(await s.names('van be')).toEqual(['Ludwig van Beethoven']);
    for (const q of ['ruz', 'e la', 'maria cruz']) expect(await s.names(q), q).toEqual([]);
  });

  test('match an apostrophe of either kind with one of either kind', async () => {
    const s = setup();
    s.teachers(['Conan', 'O\u2019Brien'], ['Dara', "O'Toole"], ['D\u2019Arcy', 'Fitz']);
    s.shown(['Pat O\u2019Hara']);
    for (const mark of ["'", '\u2019']) {
      expect(await s.names(`o${mark}br`)).toEqual(["Conan O'Brien"]);
      expect(await s.names(`o${mark}t`)).toEqual(["Dara O'Toole"]);
      expect(await s.names(`d${mark}ar`)).toEqual(["D'Arcy Fitz"]);
      expect(await s.names(`o${mark}ha`)).toHaveLength(1);
    }
  });

  test('come from shown files first, then by the number of ratings, one per person', async () => {
    const s = setup();
    s.teachers(['Sam', 'Few', 2], ['Sam', 'Many', 50], ['Sam', 'Shown', 1], ['Sam', 'Mine', 9]);
    s.shown(['Sam Shown']);
    s.shown(['Sam Unrated']);
    s.shown(['Sam Held'], 'WI26', 'MATH 20D', 'held');
    s.pool(s.course('MATH 20D', 'Mine, Sam', 'Sam Unlisted'));
    s.pool(s.course('MATH 20D', 'Sam Theirs'), s.signIn('other@ucsd.edu').id);
    expect(await s.names('sam')).toEqual(['Sam Shown', 'Sam Unrated', 'Sam Many', 'Sam Mine', 'Sam Few', 'Sam Unlisted']);
  });

  test('are at most ten, and none that is no name', async () => {
    const s = setup();
    s.teachers(['Ann', 'Bad2', 99], ...[...'abcdefghijkl'].map((l, i): [string, string, number] => ['Ann', l.toUpperCase(), 20 - i]));
    expect(await s.names('ann')).toEqual([...'ABCDEFGHIJ'].map((l) => `Ann ${l}`));
  });

  test('need two letters and at most 60 characters; % and _ are only themselves', async () => {
    const s = setup();
    s.teachers(['Leo', 'Porter']);
    for (const q of ['', 'l', ' l ', 'l.', '%%', '__', 'le%', 'l_o', `leo${' '.repeat(58)}`]) expect(await s.names(q)).toEqual([]);
    expect(await s.names('le')).toEqual(['Leo Porter']);
  });

  test('need a session and UCSD access', async () => {
    const s = setup();
    for (const path of ['?course=MATH+20D', '/instructors?q=le']) {
      expect(await s.get(path, null)).toEqual([401, { error: 'unauthorized' }]);
      expect(await s.get(path, s.signIn(`${path.length}@gmail.com`))).toEqual([403, { error: 'ucsd_only' }]);
    }
  });

  test('count toward the budget of the account, which is spent before its access is looked at', async () => {
    const s = setup();
    const gmail = s.signIn('someone@gmail.com');
    for (const [who, status] of [[s.me, 200], [gmail, 403]] as const) {
      for (let i = 0; i < 3000; i++) expect((await s.get('?course=x', who))[0]).toBe(status);
      for (const path of ['?course=MATH+20D', '/instructors?q=le']) {
        expect(await s.get(path, who)).toEqual([429, { error: 'rate_limited', retryAfter: 900 }]);
      }
    }
    expect((await s.get('/instructors?q=le', s.signIn('other@ucsd.edu')))[0]).toBe(200);
  }, 30_000);
});
