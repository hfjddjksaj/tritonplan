import { randomUUID } from 'node:crypto';
import { GALLERY_LIMITS, instructorKey, quarterOrder, type GalleryKind, type GalleryPlacement } from '@triton/shared';
import { tx, type Db } from '../db/db';

export type GalleryState =
  | 'uploading' | 'converting' | 'checking' | 'held' | 'asking' | 'shown'
  | 'merged' | 'hidden' | 'blocked' | 'refused' | 'failed';

export interface FileRow {
  id: string;
  kind: GalleryKind;
  course: string;
  quarter: string;
  title: string | null;
  state: GalleryState;
  reason: string | null;
  question: string | null;
  confirmed: 0 | 1;
  merged_into: string | null;
  ext: string;
  bytes: number;
  pages: number | null;
  /** JSON [[width, height], …], one pair per page. */
  sizes: string | null;
  /** When it first got into the gallery; `setState` writes it, once. Not sent to anybody. */
  shown_at: string | null;
  /** When its state last changed. `updated_at` moves with new labels too. null: a release that did not know this added the file. */
  state_at: string | null;
  doc_modified_at: string | null;
  uploader_id: string | null;
  created_at: string;
  updated_at: string;
  instructors: { key: string; name: string }[];
}

/**
 * What a listing says about one file: nothing about who sent it, what the original was, or when it came. By a day, or an
 * order that goes by age, whoever has just sent a copy could tell that the document had been there before.
 */
export interface ListedFile {
  id: string;
  title: string | null;
  pages: number;
  /** See `syllabusNumbers`. */
  number?: number;
}

export interface CourseListing {
  course: string;
  quarters: { quarter: string; instructors: { name: string; syllabi: ListedFile[]; slides: ListedFile[] }[] }[];
}

// Titles and course numbers count: 'Lecture 2' before 'Lecture 10'.
const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
/** 0 only for the very same text: what `natural` holds for equal, like Søren and Soren, would be left in the order of the rows, by age. */
export const byName = (a: string, b: string): number => natural.compare(a, b) || Number(a > b) - Number(a < b);
const newestQuarterFirst = (a: string, b: string) => quarterOrder(b) - quarterOrder(a);

function writeInstructors(db: Db, id: string, names: string[]): void {
  // listCourses would count such a file and listCourse would not show it.
  if (!names.length) throw new Error('A gallery file needs an instructor');
  // Two spellings of one person fold to one key; the first stands.
  const add = db.prepare('INSERT OR IGNORE INTO gallery_instructors (file_id, key, name, pos) VALUES (?, ?, ?, ?)');
  names.forEach((name, pos) => add.run(id, instructorKey(name), name, pos));
}

export function insertFile(db: Db, f: GalleryPlacement & { ext: string; bytes: number; uploaderId: string }, now: Date): string {
  const id = randomUUID();
  const at = now.toISOString();
  tx(db, () => {
    db.prepare(
      `INSERT INTO gallery_files (id, kind, course, quarter, title, state, ext, bytes, uploader_id, created_at, updated_at, state_at)
       VALUES (?, ?, ?, ?, ?, 'uploading', ?, ?, ?, ?, ?, ?)`,
    ).run(id, f.kind, f.course, f.quarter, f.title, f.ext, f.bytes, f.uploaderId, at, at, at);
    writeInstructors(db, id, f.instructors);
  });
  return id;
}

export function getFile(db: Db, id: string): FileRow | null {
  const row = db.prepare('SELECT * FROM gallery_files WHERE id = ?').get(id) as Omit<FileRow, 'instructors'> | undefined;
  if (!row) return null;
  const instructors = db.prepare('SELECT key, name FROM gallery_instructors WHERE file_id = ? ORDER BY pos').all(id) as FileRow['instructors'];
  // node:sqlite rows have no prototype; a copy is an ordinary object.
  return { ...row, instructors: instructors.map((i) => ({ ...i })) };
}

/**
 * The file a link means: the one asked for, or the one that stands in the place of a file merged away, however many
 * merges ago. Only a file that was in the gallery leads there for others than the owner: to the sender of any other
 * copy it would say that the document had been sent before. Such a copy comes back as it is, merged and not shown.
 */
export function standingFile(db: Db, id: string, isOwner: () => boolean): FileRow | null {
  let file = getFile(db, id);
  if (file?.state === 'merged' && !file.shown_at && !isOwner()) return file;
  for (const passed = new Set<string>(); file?.state === 'merged' && !passed.has(file.id); ) {
    passed.add(file.id);
    file = getFile(db, file.merged_into!);
  }
  return file;
}

/**
 * Whether a hidden file has been in the gallery. One that the owner hid while it was held keeps the reason it was held
 * for, and a file that is shown has none.
 */
export const wasShown = (file: FileRow): boolean => file.reason === null;

/**
 * SQL: finds for a merged file `f` the one it was merged into, as `m`, if that one was taken away. The merged file
 * then counts as taken away too, although it need not be like `m`: one can be merged after the other.
 */
export const JOIN_TAKEN_AWAY =
  "LEFT JOIN gallery_files m ON f.state = 'merged' AND m.id = f.merged_into AND m.state IN ('blocked', 'hidden')";

/**
 * SQL: finds for a file `f` the one that stands for it, as `s`: the one it was merged into, else itself. A file taken
 * down or refused takes along what was merged into it, and those still know which one it was.
 */
export const JOIN_STANDING =
  'JOIN gallery_files s ON s.id = COALESCE((SELECT id FROM gallery_files WHERE id = f.merged_into), f.id)';

/**
 * SQL: leaves out a file `f` that was refused as a copy of a blocked one. It counts only through that one, which the
 * owner may remove. Any other file that is `refused` was refused by the owner.
 */
export const NO_BLOCKED_COPY = "f.reason IS NOT 'taken_down'";

// Column names go into the SQL text, so they come from this list and never from the object handed in.
const SETTABLE = ['title', 'reason', 'question', 'merged_into', 'pages', 'sizes', 'doc_modified_at'] as const;

/**
 * Moves a file on only if it is still in one of `from`, so two workers cannot both act on it. Nothing else writes a
 * state, so `shown_at` and `state_at` can be relied on.
 */
export function setState(
  db: Db,
  id: string,
  from: GalleryState[],
  to: GalleryState,
  set: Partial<Pick<FileRow, (typeof SETTABLE)[number]>>,
  now: Date,
): boolean {
  const columns = SETTABLE.filter((column) => set[column] !== undefined);
  const at = now.toISOString();
  const first = to === 'shown' ? [at] : [];
  const res = db
    .prepare(
      `UPDATE gallery_files SET state = ?, updated_at = ?, state_at = CASE state WHEN ? THEN state_at ELSE ? END${first.length ? ', shown_at = COALESCE(shown_at, ?)' : ''}${columns.map((c) => `, ${c} = ?`).join('')}
       WHERE id = ? AND state IN (${from.map(() => '?').join(', ')})`,
    )
    .run(to, at, to, at, ...first, ...columns.map((c) => set[c]!), id, ...from);
  return res.changes > 0;
}

/**
 * A person chose these labels, so they are confirmed and there is nothing left to ask. With `from`, only while the file
 * is still in that state. No transaction of its own, so a move can hold it in one.
 */
export function writePlacement(db: Db, id: string, p: GalleryPlacement, now: Date, from?: GalleryState): boolean {
  const { changes } = db
    .prepare(
      `UPDATE gallery_files SET course = ?, quarter = ?, kind = ?, title = ?, confirmed = 1, question = NULL, updated_at = ?
       WHERE id = ? AND state = COALESCE(?, state)`,
    )
    .run(p.course, p.quarter, p.kind, p.title, now.toISOString(), id, from ?? null);
  if (!changes) return false;
  db.prepare('DELETE FROM gallery_instructors WHERE file_id = ?').run(id);
  writeInstructors(db, id, p.instructors);
  return true;
}

/** writePlacement in a transaction, in which the file also goes on to `to`, if that is given. */
export function setPlacement(db: Db, id: string, p: GalleryPlacement, now: Date, from?: GalleryState, to?: GalleryState): boolean {
  return tx(db, () => writePlacement(db, id, p, now, from) && (!from || !to || setState(db, id, [from], to, {}, now)));
}

/** Adds whoever is not on the file yet, while there is room. No transaction of its own, so a merge can hold it in one. */
export function addInstructors(db: Db, id: string, more: { key: string; name: string }[]): void {
  const add = db.prepare(
    `INSERT OR IGNORE INTO gallery_instructors (file_id, key, name, pos)
     SELECT file_id, ?, ?, MAX(pos) + 1 FROM gallery_instructors WHERE file_id = ? GROUP BY file_id HAVING COUNT(*) < ?`,
  );
  for (const { key, name } of more) add.run(key, name, id, GALLERY_LIMITS.maxInstructors);
}

export function listCourses(db: Db): { course: string; syllabi: number; slides: number; quarters: string[] }[] {
  const rows = db
    .prepare("SELECT course, quarter, kind, COUNT(*) AS n FROM gallery_files WHERE state = 'shown' GROUP BY course, quarter, kind")
    .all() as { course: string; quarter: string; kind: GalleryKind; n: number }[];
  const courses = new Map<string, { syllabi: number; slides: number; quarters: Set<string> }>();
  for (const row of rows) {
    const c = courses.get(row.course) ?? { syllabi: 0, slides: 0, quarters: new Set<string>() };
    courses.set(row.course, c);
    c[row.kind === 'syllabus' ? 'syllabi' : 'slides'] += row.n;
    c.quarters.add(row.quarter);
  }
  return [...courses]
    .sort(([a], [b]) => byName(a, b))
    .map(([course, c]) => ({ course, syllabi: c.syllabi, slides: c.slides, quarters: [...c.quarters].sort(newestQuarterFirst) }));
}

/**
 * The syllabi of a course that need a number to be told apart, because one of their instructors has several in that
 * quarter: "Syllabus 1", "Syllabus 2". They go by the random ids: counted by age, they would tell the sender of a copy
 * that the document had been there before. A file has one number, also with two instructors, and nobody has two of the same.
 */
export function syllabusNumbers(db: Db, course: string): Map<string, number> {
  const rows = db
    .prepare(
      `SELECT f.id, f.quarter || ' ' || i.key AS shelf FROM gallery_files f JOIN gallery_instructors i ON i.file_id = f.id
       WHERE f.course = ? AND f.kind = 'syllabus' AND f.state = 'shown' ORDER BY f.id`,
    )
    .all(course) as { id: string; shelf: string }[];
  const shelvesOf = new Map<string, string[]>();
  for (const { id, shelf } of rows) shelvesOf.set(id, [...(shelvesOf.get(id) ?? []), shelf]);
  const shelves = new Map<string, { last: number; files: number }>();
  const numbers = new Map<string, number>();
  for (const [id, its] of shelvesOf) {
    const number = 1 + Math.max(...its.map((shelf) => shelves.get(shelf)?.last ?? 0));
    numbers.set(id, number);
    for (const shelf of its) shelves.set(shelf, { last: number, files: (shelves.get(shelf)?.files ?? 0) + 1 });
  }
  return new Map([...numbers].filter(([id]) => shelvesOf.get(id)!.some((shelf) => shelves.get(shelf)!.files > 1)));
}

/**
 * The instructors on a course's shown files, by key, each in the spelling that was there first: a new file changes none.
 * Whoever is not the owner reads them so everywhere. In their own spelling, a sender could tell their file from a copy.
 */
export function courseNames(db: Db, course: string): Map<string, string> {
  const rows = db
    .prepare(
      `SELECT i.key, i.name FROM gallery_files f JOIN gallery_instructors i ON i.file_id = f.id
       WHERE f.course = ? AND f.state = 'shown' ORDER BY f.created_at, f.rowid`,
    )
    .all(course) as { key: string; name: string }[];
  const names = new Map<string, string>();
  for (const { key, name } of rows) if (!names.has(key)) names.set(key, name);
  return names;
}

export function listCourse(db: Db, course: string): CourseListing {
  const rows = db
    .prepare(
      `SELECT f.id, f.quarter, f.kind, f.title, f.pages, i.key
       FROM gallery_files f JOIN gallery_instructors i ON i.file_id = f.id
       WHERE f.course = ? AND f.state = 'shown'`,
    )
    .all(course) as { id: string; quarter: string; kind: GalleryKind; title: string | null; pages: number; key: string }[];
  const names = courseNames(db, course);
  const numbers = syllabusNumbers(db, course);
  const byId = (a: ListedFile, b: ListedFile) => (a.id < b.id ? -1 : 1);
  const quarters = new Map<string, Map<string, { syllabi: ListedFile[]; slides: ListedFile[] }>>();
  for (const row of rows) {
    const instructors = quarters.get(row.quarter) ?? new Map<string, { syllabi: ListedFile[]; slides: ListedFile[] }>();
    quarters.set(row.quarter, instructors);
    const shelf = instructors.get(row.key) ?? { syllabi: [], slides: [] };
    instructors.set(row.key, shelf);
    shelf[row.kind === 'syllabus' ? 'syllabi' : 'slides'].push({
      id: row.id, title: row.title, pages: row.pages, ...(numbers.has(row.id) && { number: numbers.get(row.id) }),
    });
  }
  return {
    course,
    quarters: [...quarters.keys()].sort(newestQuarterFirst).map((quarter) => ({
      quarter,
      instructors: [...quarters.get(quarter)!]
        .map(([key, shelf]) => ({
          name: names.get(key)!,
          syllabi: shelf.syllabi.sort(byId),
          slides: shelf.slides.sort((a, b) => byName(a.title ?? '', b.title ?? '') || byId(a, b)),
        }))
        .sort((a, b) => byName(a.name, b.name)),
    })),
  };
}
