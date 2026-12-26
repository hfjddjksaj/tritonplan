import { describe, expect, test, vi } from 'vitest';
import { createUser } from '../auth/users';
import { testDeps } from '../test-helpers';
import { knownCourses } from './known-courses';
import { insertFile, setState } from './store';

/** More pool rows than one page, so that a read gives up its turn halfway. */
function setup() {
  const deps = testDeps();
  const { id } = createUser(deps.db, { email: 'up@ucsd.edu', verified: true }, deps.now());
  const add = deps.db.prepare('INSERT INTO pool_courses (user_id, course_id, data, updated_at) VALUES (?, ?, ?, ?)');
  for (let n = 1; n <= 250; n++) add.run(id, `c${n}`, JSON.stringify({ courseCode: `CSE ${n}` }), deps.now().toISOString());
  const prepare = vi.spyOn(deps.db, 'prepare');
  const reads = () => prepare.mock.calls.filter(([sql]) => sql.includes('FROM pool_courses')).length;
  return { deps, reads };
}

describe('the known courses', () => {
  test('are read once however many ask at the same moment', async () => {
    const { deps, reads } = setup();
    const all = await Promise.all([knownCourses(deps), knownCourses(deps), knownCourses(deps)]);
    expect(all.map((courses) => courses.size)).toEqual([250, 250, 250]);
    expect(reads()).toBe(1);
  });

  test('with a file that is shown a course is one of them at once, and no pool is read for that', async () => {
    const { deps, reads } = setup();
    const { db, now } = deps;
    expect((await knownCourses(deps)).has('MARI 118')).toBe(false);
    const { id: uploaderId } = db.prepare('SELECT id FROM users').get() as { id: string };
    const id = insertFile(db, { course: 'MARI 118', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], title: null, ext: 'pdf', bytes: 1, uploaderId }, now());
    setState(db, id, ['uploading'], 'held', { pages: 1 }, now());
    expect((await knownCourses(deps)).has('MARI 118')).toBe(false);
    setState(db, id, ['held'], 'shown', {}, now());
    expect((await knownCourses(deps)).has('MARI 118')).toBe(true);
    expect((await knownCourses(deps)).size).toBe(251);
    expect(reads()).toBe(1);
  });

  test('a code too long to be one is ignored, and no more of it is read than it takes to tell', async () => {
    const deps = testDeps();
    const { id } = createUser(deps.db, { email: 'up@ucsd.edu', verified: true }, deps.now());
    const codes = [`MATH${' '.repeat(26)}1`, `MATH${' '.repeat(27)}20`, `MATH 3${' '.repeat(30)}`, 'x'.repeat(500_000)];
    codes.forEach((courseCode, n) =>
      deps.db.prepare('INSERT INTO pool_courses (user_id, course_id, data, updated_at) VALUES (?, ?, ?, ?)').run(id, `c${n}`, JSON.stringify({ courseCode }), 'now'),
    );
    const read: string[] = [];
    const prepare = deps.db.prepare.bind(deps.db);
    vi.spyOn(deps.db, 'prepare').mockImplementation((sql) => {
      const statement = prepare(sql);
      const all = statement.all.bind(statement);
      statement.all = (...args: never[]) => {
        const rows = all(...args);
        read.push(...rows.flatMap((row) => (typeof row.code === 'string' ? [row.code] : [])));
        return rows;
      };
      return statement;
    });
    expect([...(await knownCourses(deps))]).toEqual(['MATH 1']);
    expect(read).toHaveLength(4);
    expect(Math.max(...read.map((code) => code.length))).toBeLessThan(40);
  });

  test('a read that failed is forgotten', async () => {
    const { deps, reads } = setup();
    await expect(knownCourses(deps, AbortSignal.abort())).rejects.toThrow();
    expect((await knownCourses(deps)).size).toBe(250);
    expect(reads()).toBe(2);
  });
});
