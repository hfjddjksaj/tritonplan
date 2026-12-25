import { describe, expect, test } from 'vitest';
import { createApp } from '../app';
import { createSession } from '../auth/sessions';
import { createUser } from '../auth/users';
import { replaceTeachers } from '../rmp/store';
import { testDeps } from '../test-helpers';
import { insertFile, setState } from './store';

function setup() {
  const deps = testDeps();
  const app = createApp(deps);
  const signIn = (email: string) => {
    const { id } = createUser(deps.db, { email, verified: true }, deps.now());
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
  const pool = (data: unknown, userId = me.id) =>
    deps.db
      .prepare('INSERT INTO pool_courses (user_id, course_id, data, updated_at) VALUES (?, ?, ?, ?)')
      .run(userId, `c${pooled++}`, typeof data === 'string' ? data : JSON.stringify(data), deps.now().toISOString());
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
      course: 'MATH 20D', known: true, instructors: ['Leo Porter', 'Old Hand', 'Jane Doe', 'My Professor'],
    });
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
});
