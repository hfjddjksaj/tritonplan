import { describe, expect, test, vi } from 'vitest';
import { createUser } from '../auth/users';
import { testDeps } from '../test-helpers';
import { knownCourses } from './known-courses';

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

  test('a read that failed is forgotten', async () => {
    const { deps, reads } = setup();
    await expect(knownCourses(deps, AbortSignal.abort())).rejects.toThrow();
    expect((await knownCourses(deps)).size).toBe(250);
    expect(reads()).toBe(2);
  });
});
