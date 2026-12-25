// What the upload form offers while it is filled in: who teaches. Taken from the shown files, the caller's own pool and
// the RMP list, never from another account. Asked on every keystroke.

import { Hono, type MiddlewareHandler } from 'hono';
import { cleanInstructor, instructorKey, normalizeCourse, quarterOrder } from '@triton/shared';
import type { Deps } from '../app';
import type { Db } from '../db/db';
import { requireUser, type AppEnv } from '../http/guard';
import type { RateLimiter } from '../http/rate-limit';
import { knownCourses } from './known-courses';

const MAX_SUGGESTIONS = 10;
const MAX_QUERY = 60;

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
/** `value[key]` of whatever a client wrote. */
const field = (value: unknown, key: string): unknown => (value as Record<string, unknown> | null)?.[key];

/** The instructors in the caller's own pool, of one course or of all. Clients write these documents: any shape will do. */
function poolNames(db: Db, userId: string, course?: string): string[] {
  const rows = db.prepare('SELECT data FROM pool_courses WHERE user_id = ? ORDER BY course_id').all(userId) as { data: string }[];
  return rows.flatMap(({ data }) => {
    let doc: unknown;
    try {
      doc = JSON.parse(data);
    } catch {
      return [];
    }
    const code = field(doc, 'courseCode');
    if (course && (typeof code !== 'string' || normalizeCourse(code) !== course)) return [];
    return list(field(doc, 'options'))
      .flatMap((option) => list(field(option, 'components')))
      .flatMap((component) => list(field(component, 'instructors')))
      .filter((name) => typeof name === 'string');
  });
}

interface Person {
  name: string;
  key: string;
}

/** What is a name among these, one per person, in the order met: whoever comes first keeps their spelling. */
function people(names: string[]): Person[] {
  const found = new Map<string, string>();
  for (const raw of names) {
    const name = cleanInstructor(raw);
    if (!name) continue;
    const key = instructorKey(name);
    if (!found.has(key)) found.set(key, name);
  }
  return [...found].map(([key, name]) => ({ key, name }));
}

/** Those on the course's shown files, the latest quarter first, then those the caller's own pool names for it. */
function teaching(db: Db, userId: string, course: string): string[] {
  const shown = db
    .prepare(
      `SELECT f.quarter, i.name FROM gallery_files f JOIN gallery_instructors i ON i.file_id = f.id
       WHERE f.course = ? AND f.state = 'shown' ORDER BY f.created_at DESC, f.id, i.pos`,
    )
    .all(course) as { quarter: string; name: string }[];
  shown.sort((a, b) => quarterOrder(b.quarter) - quarterOrder(a.quarter));
  return people([...shown.map((row) => row.name), ...poolNames(db, userId, course)])
    .slice(0, MAX_SUGGESTIONS)
    .map((person) => person.name);
}

/** Names whose first name, last name or full name starts with `query`. Those on shown files first, then the most rated. */
function namesStarting(db: Db, userId: string, query: string): string[] {
  // A phone types the curly apostrophe, which cleanInstructor straightens in names.
  const want = instructorKey(query.replace(/\u2019/g, "'"));
  if (query.length > MAX_QUERY || (want.match(/\p{L}/gu)?.length ?? 0) < 2) return [];
  const starts = (text: string) => instructorKey(text).startsWith(want);
  // Narrows the search inside SQLite to the names with a word that starts like the query. instr, unlike LIKE, has no
  // wildcards to escape.
  const word = want.split(' ')[0]!;

  const shown = db
    .prepare(
      `SELECT i.name FROM gallery_instructors i JOIN gallery_files f ON f.id = i.file_id
       WHERE f.state = 'shown' AND instr(' ' || i.key, ' ' || ?) > 0 ORDER BY f.created_at DESC, f.id`,
    )
    .all(word) as { name: string }[];
  const teachers = db
    .prepare(
      `SELECT first_name, last_name, num_ratings FROM rmp_teachers
       WHERE instr(' ' || name_key, ' ' || ?) > 0 ORDER BY num_ratings DESC`,
    )
    .all(word) as { first_name: string; last_name: string; num_ratings: number }[];

  // The ratings of the listed teachers who match, told here, where the two parts are still apart: a last name can be
  // several words.
  const ratings = new Map<string, number>();
  const listed = teachers.flatMap(({ first_name, last_name, num_ratings }) => {
    const name = cleanInstructor(`${first_name} ${last_name}`);
    if (!name || ![first_name, last_name, name].some(starts)) return [];
    const key = instructorKey(name);
    if (!ratings.has(key)) ratings.set(key, num_ratings);
    return [name];
  });

  const shelved = new Set(people(shown.map((row) => row.name)).map((person) => person.key));
  const rank = ({ key }: Person) => [Number(shelved.has(key)), ratings.get(key) ?? 0] as const;
  return (
    people([...shown.map((row) => row.name), ...poolNames(db, userId), ...listed])
      // For a name in one piece, the last word stands for the last name.
      .filter(({ key }) => ratings.has(key) || key.startsWith(want) || key.slice(key.lastIndexOf(' ') + 1).startsWith(want))
      .sort((a, b) => rank(b)[0] - rank(a)[0] || rank(b)[1] - rank(a)[1])
      .slice(0, MAX_SUGGESTIONS)
      .map((person) => person.name)
  );
}

/** Mounted inside galleryRoutes, behind its switch. */
export function suggestRoutes(deps: Deps, limiter: RateLimiter, ucsdOnly: MiddlewareHandler<AppEnv>): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  const { db } = deps;
  const auth = requireUser(deps, limiter);

  r.get('/', auth, ucsdOnly, async (c) => {
    const course = normalizeCourse(c.req.query('course') ?? '');
    if (!course) return c.json({ course, known: false, instructors: [] });
    const known = (await knownCourses(deps)).has(course);
    return c.json({ course, known, instructors: teaching(db, c.get('userId'), course) });
  });

  r.get('/instructors', auth, ucsdOnly, (c) => c.json(namesStarting(db, c.get('userId'), c.req.query('q') ?? '')));

  return r;
}
