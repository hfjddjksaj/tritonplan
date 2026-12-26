import { setImmediate as nextTurn } from 'node:timers/promises';
import { normalizeCourse } from '@triton/shared';
import type { Deps } from '../app';
import type { Db } from '../db/db';

const HOUR = 3_600_000;
const POOL_PAGE = 200;
/** Longer than any course code, with whatever is between its parts. */
const CODE_LENGTH = 32;

// The read itself is kept, not its result, so that all who ask while it runs wait for the same one.
const lastRead = new WeakMap<Db, { courses: Promise<Set<string>>; readAt: number }>();

/**
 * Every course in anybody's pool, read again once an hour, or on a shown file. Those are few, and read each time: nobody is
 * asked whether a course is right that stands in the list of courses.
 */
export async function knownCourses({ db, now }: Pick<Deps, 'db' | 'now'>, stop?: AbortSignal): Promise<ReadonlySet<string>> {
  const at = now().getTime();
  let known = lastRead.get(db);
  if (!known || at - known.readAt >= HOUR) {
    const courses = readPools(db, stop);
    known = { courses, readAt: at };
    lastRead.set(db, known);
    courses.catch(() => {
      if (lastRead.get(db)?.courses === courses) lastRead.delete(db);
    });
  }
  const courses = await known.courses;
  stop?.throwIfAborted();
  const shown = db.prepare("SELECT DISTINCT course FROM gallery_files WHERE state = 'shown'").all() as { course: string }[];
  for (const { course } of shown) courses.add(course);
  return courses;
}

/** In pages, because reading all pools at once would hold up every other request. */
async function readPools(db: Db, stop?: AbortSignal): Promise<Set<string>> {
  const known = new Set<string>();
  // Clients write these documents. json_extract throws on one nested too deep, which json_valid finds out first; and
  // node:sqlite throws on a number over 2^53, which as text is only a code that names no course. Of a code of up to a
  // megabyte no more leaves SQLite than shows that it is too long.
  const page = db.prepare(
    `SELECT rowid AS at, CASE WHEN json_valid(data) THEN substr(json_extract(data, '$.courseCode'), 1, ${CODE_LENGTH + 1}) END AS code
     FROM pool_courses WHERE rowid > ? ORDER BY rowid LIMIT ${POOL_PAGE}`,
  );
  for (let after = 0; ; await nextTurn()) {
    stop?.throwIfAborted();
    const rows = page.all(after) as { at: number; code: string | null }[];
    for (const { code } of rows) {
      const course = code && code.length <= CODE_LENGTH && normalizeCourse(code);
      if (course) known.add(course);
    }
    if (rows.length < POOL_PAGE) return known;
    after = rows.at(-1)!.at;
  }
}
