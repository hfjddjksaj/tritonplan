// What the upload form offers while it is filled in: who teaches. Taken from the shown files, the caller's own pool and
// the RMP list, never from another account. Asked on every keystroke.

import { Hono, type MiddlewareHandler } from 'hono';
import { cleanInstructor, foldName, instructorKey, normalizeCourse, quarterOrder } from '@triton/shared';
import type { Deps } from '../app';
import type { Db } from '../db/db';
import { requireUser, type AppEnv } from '../http/guard';
import type { RateLimiter } from '../http/rate-limit';
import { knownCourses } from './known-courses';
import { byName } from './store';

const MAX_SUGGESTIONS = 10;
const MAX_QUERY = 60;
/** Longer than any name or course code. */
const MAX_STRING = 200;
/**
 * The most that is read of one pool. A course of nine sections takes 16 KB with some 800 values, so a hundred ordinary
 * courses fit; a pool of the account's full 16 MB made to be slow to parse does not. `ids` are only looked at.
 */
const POOL = { ids: 2000, docBytes: 250_000, docs: 200, bytes: 2_000_000, values: 40_000, names: 500 };

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
/** `value[key]` of whatever a client wrote. */
const field = (value: unknown, key: string): unknown => (value as Record<string, unknown> | null)?.[key];

/** How many of the marks that start a value in JSON are in it, which is what parsing it costs. Counts to past `limit`. */
function values(json: string, limit: number): number {
  let n = 0;
  for (let i = 0; i < json.length && n <= limit; i++) {
    const c = json.charCodeAt(i);
    if (c === 44 /* , */ || c === 91 /* [ */ || c === 123 /* { */) n++;
  }
  return n;
}

/**
 * The instructors in the caller's own pool, of one course or of all. Clients write these documents: any shape and up to
 * the whole account's size, and this runs on every keystroke, so what is read and parsed is bounded by POOL.
 */
function poolNames(db: Db, userId: string, course?: string): string[] {
  const rows = db
    .prepare(`SELECT course_id AS id, octet_length(data) AS bytes FROM pool_courses WHERE user_id = ? ORDER BY course_id LIMIT ${POOL.ids}`)
    .all(userId) as { id: string; bytes: number }[];
  // The planner calls a document "MATH-020D|2026|FA", so those of other courses need not be read to be told apart. One
  // that is called something else is.
  const mayBe = (id: string) => !course || [course, null].includes(normalizeCourse(id.split('|')[0]!));
  const wanted = rows.filter((row) => row.bytes <= POOL.docBytes && mayBe(row.id)).slice(0, POOL.docs);
  const read = db.prepare('SELECT data FROM pool_courses WHERE user_id = ? AND course_id = ?');
  const names = new Set<string>();
  let bytes = POOL.bytes;
  let marks = POOL.values;
  for (const { id } of wanted) {
    const { data } = read.get(userId, id) as { data: string };
    bytes -= data.length;
    if (bytes < 0) break;
    const cost = values(data, marks);
    if (cost > marks) continue;
    marks -= cost;
    let doc: unknown;
    try {
      doc = JSON.parse(data);
    } catch {
      continue;
    }
    const code = field(doc, 'courseCode');
    if (course && (typeof code !== 'string' || code.length > MAX_STRING || normalizeCourse(code) !== course)) continue;
    for (const option of list(field(doc, 'options'))) {
      for (const component of list(field(option, 'components'))) {
        for (const name of list(field(component, 'instructors'))) {
          // Before anything looks at it: cleanInstructor takes quadratic time over some long strings.
          if (typeof name === 'string' && name.length <= MAX_STRING && names.size < POOL.names) names.add(name);
        }
      }
    }
  }
  return [...names];
}

interface Person {
  name: string;
  key: string;
}

/** What is a name among these and `fits`, one per person, in the order met: whoever comes first keeps their spelling. */
function people(names: string[], fits: (person: Person) => boolean = () => true): Person[] {
  const found = new Map<string, string>();
  for (const raw of names) {
    const name = cleanInstructor(raw);
    if (!name) continue;
    const key = instructorKey(name);
    if (!found.has(key) && fits({ name, key })) found.set(key, name);
  }
  return [...found].map(([key, name]) => ({ key, name }));
}

// Neither an order nor a spelling here may go with the newest file, or it would tell its sender whether it is a new one or a
// copy of what was there. So names are read from the oldest file on, and then sorted by themselves.

/** Those on the course's shown files, the latest quarter first, then those the caller's own pool names for it. */
function teaching(db: Db, userId: string, course: string): string[] {
  const shown = db
    .prepare(
      `SELECT f.quarter, i.key, i.name FROM gallery_files f JOIN gallery_instructors i ON i.file_id = f.id
       WHERE f.course = ? AND f.state = 'shown' ORDER BY f.created_at, f.rowid`,
    )
    .all(course) as { quarter: string; key: string; name: string }[];
  const names = new Map<string, string>();
  for (const { key, name } of shown) if (!names.has(key)) names.set(key, name);
  const sorted = shown
    .map(({ quarter, key }) => ({ quarter, name: names.get(key)! }))
    .sort((a, b) => quarterOrder(b.quarter) - quarterOrder(a.quarter) || byName(a.name, b.name));
  return people([...sorted.map((row) => row.name), ...poolNames(db, userId, course)])
    .slice(0, MAX_SUGGESTIONS)
    .map((person) => person.name);
}

/** Names whose first name, last name or full name starts with `query`. Those on shown files first, then the most rated, then by name. */
function namesStarting(db: Db, userId: string, query: string): string[] {
  if (query.length > MAX_QUERY) return [];
  const want = instructorKey(query);
  if ((want.match(/\p{L}/gu)?.length ?? 0) < 2) return [];
  // The key has no middle initial, but whoever types "leo m" has got as far as that.
  const starts = (text: string) => instructorKey(text).startsWith(want) || foldName(text).startsWith(want);
  // Narrows the search inside SQLite to the names with a word that starts like the query. instr, unlike LIKE, has no
  // wildcards to escape.
  const word = want.split(' ')[0]!;

  const shown = db
    .prepare(
      `SELECT i.name FROM gallery_instructors i JOIN gallery_files f ON f.id = i.file_id
       WHERE f.state = 'shown' AND instr(' ' || i.key, ' ' || ?) > 0 ORDER BY f.created_at, f.rowid`,
    )
    .all(word) as { name: string }[];
  const teachers = db
    .prepare(
      // Its keys have the apostrophes RMP has, ours the straight one.
      `SELECT first_name, last_name, num_ratings FROM rmp_teachers
       WHERE instr(' ' || replace(name_key, char(8217), ''''), ' ' || ?) > 0 ORDER BY num_ratings DESC`,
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
  // In a name in one piece, the last name can begin with any word.
  const fits = ({ name, key }: Person) => ratings.has(key) || starts(name) || key.includes(` ${want}`);
  return people([...shown.map((row) => row.name), ...poolNames(db, userId), ...listed], fits)
    .sort((a, b) => rank(b)[0] - rank(a)[0] || rank(b)[1] - rank(a)[1] || byName(a.name, b.name))
    .slice(0, MAX_SUGGESTIONS)
    .map((person) => person.name);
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
