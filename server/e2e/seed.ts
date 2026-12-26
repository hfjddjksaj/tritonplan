/**
 * Fills the gallery of a scratch server with invented files, so that its pages can be looked at beside their drawings.
 * The server may be running. It refuses a database without exactly the four accounts of accounts.mjs, and run again it
 * replaces what it made and leaves the rest.
 *
 *   TP_DB_PATH=<db> TP_GALLERY_DIR=<dir> npx tsx server/e2e/seed.ts <folder of page images> [--big]
 *
 * The folder holds syllabus-*.jpg and slides-*.jpg. Page n of a file is the nth image of its kind, round and round,
 * hard-linked.
 */
import { randomUUID } from 'node:crypto';
import { closeSync, copyFileSync, existsSync, linkSync, mkdirSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { cleanInstructor, cleanTitle, normalizeCourse, quarterLabel, quarterOrder, type GalleryKind } from '@triton/shared';
import { openDb } from '../src/db/db';
import { galleryFiles } from '../src/gallery/files';
import { jpegSize } from '../src/gallery/jpeg';
import type { Question } from '../src/gallery/mismatch';
import { printOf } from '../src/gallery/prints';
import { insertFile, setState, type GalleryState } from '../src/gallery/store';

/* ------------------------------------------------------------------ what goes in, as the drawings show it */

/** The course list of the drawings. MATH 18 and MATH 20D are filled below; every other one gets one syllabus. */
const COURSES: Record<string, string> = {
  BICD: '100 110',
  BILD: '1 2 3',
  CHEM: '6A 6B 6C 7L 40A 40B',
  COGS: '9 10 108',
  CSE: '8A 8B 11 12 15L 20 21 30 100 101 110',
  DSC: '10 20 30 40A',
  ECE: '35 45 65',
  ECON: '1 2 3 100A 100B 120A',
  MATH: '10A 20A 20B 20C 20E 183',
  MMW: '12 13',
  PHIL: '10',
  PHYS: '2A 2B 2C',
  PSYC: '60 70',
  WCWP: '10A 10B',
};
const OTHER_TEACHERS = ['Ada Brandt', 'Ines Caldera', 'Theo Lindqvist', 'Marcus Oyelaran', 'Rosalind Achterberg', 'Joon Haneul'];

/** [title, pages]; a syllabus has no title. */
type Deck = [title: string | null, pages: number];
const syllabus = (pages: number): Deck => [null, pages];
const numbered = (word: string, titles: string[], pages: number, from = 1): Deck[] =>
  titles.map((title, i) => [`${word} ${from + i}: ${title}`, pages + ((i * 7) % 11)]);

// Dana's Winter syllabus is the first account's upload, and Lecture 2 the reported deck: both are further down.
const MATH20D: [quarter: string, instructor: string, files: Deck[]][] = [
  ['Winter 2027', 'Dana Whitfield', [['Lecture 1: What a differential equation says', 34]]],
  ['Winter 2027', 'Marcus Oyelaran', [syllabus(5)]],
  ['Fall 2026', 'Dana Whitfield', [
    syllabus(6), ['Lecture 1: Introduction', 31], ['Lecture 2: Separable equations', 38], ['Lecture 3: Linear equations', 35],
    // With the copy of the reported deck below, the 14 decks that "Show all" counts.
    ...numbered('Lecture', [
      'Models', 'Exact equations', 'Existence and uniqueness', 'Second-order equations', 'Complex roots',
      'Repeated roots', 'Undetermined coefficients', 'Variation of parameters', 'Laplace transforms', 'Systems',
    ], 28, 4),
  ]],
  ['Fall 2026', 'Ines Caldera', [syllabus(4)]],
  // With the other copy, 10 decks.
  ['Spring 2026', 'Theo Lindqvist', [
    syllabus(7), ['Week 1: First-order equations', 88], ['Week 2: Second-order equations', 94],
    ...numbered('Week', ['Forced motion', 'Series solutions', 'Laplace transforms', 'Step inputs', 'Linear systems', 'Eigenvalues', 'Phase planes'], 60, 3),
  ]],
];

/** The course that everybody takes. Who teaches in a quarter follows the rule of the drawing. */
const MATH18_QUARTERS = [
  'Winter 2027',
  'Fall 2026', 'Summer II 2026', 'Summer I 2026', 'Spring 2026', 'Winter 2026',
  'Fall 2025', 'Summer I 2025', 'Spring 2025', 'Winter 2025',
  'Fall 2024', 'Spring 2024', 'Winter 2024',
  'Fall 2023', 'Summer I 2023', 'Spring 2023',
  'Fall 2022', 'Winter 2022',
  'Fall 2021',
];
const MATH18_PEOPLE: [who: string[], syllabi: number, slides: number][] = [
  [['Dana Whitfield'], 1, 9],
  [['Marcus Oyelaran'], 1, 0],
  [['Ines Caldera'], 1, 3],
  [['Theo Lindqvist'], 1, 12],
  [['Priyanka Venkataraman', 'Joon Haneul'], 0, 5],
  [['Ada Brandt'], 2, 0],
];

interface Spec {
  course: string;
  quarter: string;
  /** A title makes it slides. */
  title?: string | null;
  who: string[];
  state: GalleryState;
  pages?: number;
  reason?: string | null;
  question?: Question;
  /** Whose upload it is; nobody's means the account is gone. */
  from?: 'ada' | 'ben' | 'cat' | 'owner';
  /** Days since it was uploaded. */
  age?: number;
  /** Files with the same `doc` hold the same text, so the server takes them for one document. */
  doc?: string;
  ext?: string;
}

const minutes = (n: number) => n / 1440;

/** The first UCSD account's own uploads, newest first: one in each status, and one for each reason. */
const MY_UPLOADS: Spec[] = [
  { course: 'MATH 20D', quarter: 'Winter 2027', title: 'Lecture 4: Mixing problems', who: ['Dana Whitfield'], state: 'converting', age: minutes(1) },
  { course: 'MATH 20D', quarter: 'Winter 2027', title: 'Lecture 3: Linear equations', who: ['Dana Whitfield'], state: 'converting', age: minutes(2) },
  // All three things differ.
  { course: 'MATH 20C', quarter: 'Winter 2027', who: ['Marcus Oyelaran'], state: 'asking', pages: 4, age: minutes(9), question: { quarter: { said: 'FA26' }, course: { said: 'MATH 20E' }, instructor: { missing: 'Marcus Oyelaran' } } },
  { course: 'MATH 20D', quarter: 'Winter 2027', who: ['Dana Whitfield'], state: 'shown', pages: 6, age: minutes(30) },
  { course: 'CSE 12', quarter: 'Fall 2026', title: 'Lecture 9: Hash tables', who: ['Theo Lindqvist'], state: 'held', reason: 'exam', pages: 8, age: 6 },
  { course: 'BILD 3', quarter: 'Fall 2026', title: 'Week 4: Cells', who: ['Ada Brandt'], state: 'failed', reason: 'locked', age: 7 },
  { course: 'COGS 108', quarter: 'Fall 2026', title: 'Practice set 2', who: ['Ines Caldera'], state: 'refused', reason: 'exam', age: 8, doc: 'practice' },
  { course: 'PHYS 2A', quarter: 'Spring 2026', who: ['Joon Haneul'], state: 'blocked', pages: 5, age: 9 },
  // One thing differs, then two.
  { course: 'CSE 11', quarter: 'Winter 2027', title: 'Lecture 2: Loops', who: ['Ada Brandt'], state: 'asking', pages: 12, age: 10, question: { quarter: { said: 'FA26' } } },
  { course: 'MATH 20A', quarter: 'Winter 2027', title: 'Lecture 5: Limits', who: ['Ines Caldera'], state: 'asking', pages: 9, age: 11, question: { quarter: { said: 'FA26' }, course: { said: 'MATH 20B' } } },
  { course: 'DSC 10', quarter: 'Fall 2026', title: 'Week 3: Tables', who: ['Ada Brandt'], state: 'failed', reason: 'broken', age: 12 },
  { course: 'CHEM 6A', quarter: 'Fall 2026', title: 'The whole course', who: ['Marcus Oyelaran'], state: 'failed', reason: 'too_many_pages', age: 13, ext: 'pptx' },
  { course: 'PHYS 2B', quarter: 'Fall 2026', title: 'Week 5: Fields', who: ['Joon Haneul'], state: 'failed', reason: 'too_heavy', age: 14, ext: 'ppt' },
  { course: 'PHYS 2C', quarter: 'Fall 2026', title: 'Week 6: Waves', who: ['Joon Haneul'], state: 'failed', reason: 'too_heavy', age: 15, ext: 'pptx' },
  { course: 'ECE 35', quarter: 'Fall 2026', title: 'Lab notes scanned', who: ['Theo Lindqvist'], state: 'failed', reason: 'too_heavy', age: 16 },
  { course: 'ECE 45', quarter: 'Fall 2026', title: 'Lecture 8: Filters', who: ['Theo Lindqvist'], state: 'failed', reason: 'too_slow', age: 17 },
  { course: 'PSYC 70', quarter: 'Fall 2026', title: 'Study group list', who: ['Ada Brandt'], state: 'refused', reason: 'personal', age: 18 },
  { course: 'MMW 12', quarter: 'Fall 2026', title: 'Holiday photos', who: ['Ines Caldera'], state: 'refused', reason: 'unrelated', age: 19 },
  { course: 'MMW 13', quarter: 'Fall 2026', title: 'Week 2: Images', who: ['Ines Caldera'], state: 'refused', reason: 'explicit', age: 20 },
  { course: 'BILD 1', quarter: 'Fall 2024', title: 'Week 2: Membranes', who: ['Ada Brandt'], state: 'refused', reason: 'taken_down', age: 21, doc: 'membranes' },
  { course: 'WCWP 10A', quarter: 'Fall 2026', title: 'Draft handout', who: ['Marcus Oyelaran'], state: 'refused', reason: null, age: 22 },
];

/** What waits for the owner besides the first account's exam, oldest first as the drawing lists them. */
const HELD: Spec[] = [
  { course: 'COGS 108', quarter: 'Winter 2027', who: ['Ines Caldera'], state: 'held', reason: 'unsure', pages: 4, from: 'owner', age: 5 },
  { course: 'BILD 1', quarter: 'Fall 2026', title: 'Week 2: Membranes', who: ['Ada Brandt'], state: 'held', reason: 'like_blocked', pages: 14, age: 4, doc: 'membranes' },
  { course: 'PSYC 60', quarter: 'Fall 2026', title: 'Unit 5', who: ['Joon Haneul'], state: 'held', reason: 'explicit', pages: 18, from: 'cat', age: 3 },
  // Four from one person.
  { course: 'CSE 20', quarter: 'Fall 2026', title: 'Club flyer', who: ['Theo Lindqvist'], state: 'held', reason: 'unrelated', pages: 2, from: 'ben', age: 2.9 },
  { course: 'CSE 21', quarter: 'Fall 2026', title: 'Section roster', who: ['Theo Lindqvist'], state: 'held', reason: 'personal', pages: 3, from: 'ben', age: 2.8 },
  { course: 'ECON 1', quarter: 'Winter 2027', title: 'Week 6: Markets', who: ['Marcus Oyelaran'], state: 'held', reason: 'like_hidden', pages: 11, from: 'ben', age: 2.7, doc: 'markets' },
  { course: 'COGS 108', quarter: 'Winter 2027', title: 'Practice set 2', who: ['Ines Caldera'], state: 'held', reason: 'like_refused', pages: 6, from: 'ben', age: 2.6, doc: 'practice' },
  // The sender is gone, so the question is the owner's to decide.
  { course: 'MATH 20B', quarter: 'Winter 2027', who: ['Dana Whitfield'], state: 'held', reason: 'unsure', pages: 4, age: 2.5, question: { quarter: { said: 'FA26' } } },
  // What an outage of the review leaves behind.
  ...Array.from({ length: 12 }, (_, i): Spec => ({
    course: 'DSC 20', quarter: 'Winter 2027', title: `Lecture ${i + 1}: Recursion, part ${i + 1}`, who: ['Rosalind Achterberg'],
    state: 'held', reason: 'unavailable', pages: 3 + (i % 4), age: 2 - i / 100,
  })),
];

/** Hidden, taken down and refused. `age` is also how long ago the owner decided. */
const DECIDED: Spec[] = [
  { course: 'ECON 1', quarter: 'Fall 2026', title: 'Week 6: Markets', who: ['Marcus Oyelaran'], state: 'hidden', pages: 11, age: 14, doc: 'markets' },
  { course: 'PHIL 10', quarter: 'Winter 2027', who: ['Ada Brandt'], state: 'hidden', pages: 4, age: 16 },
  // One document, taken down in two quarters.
  { course: 'BILD 1', quarter: 'Spring 2026', title: 'Week 2: Membranes', who: ['Ada Brandt'], state: 'blocked', pages: 14, age: 40, doc: 'membranes' },
  { course: 'BILD 1', quarter: 'Fall 2025', title: 'Week 2: Membranes', who: ['Ada Brandt'], state: 'blocked', pages: 14, age: 41, doc: 'membranes' },
];

/** The reported deck, and two more places that show the same one. */
const REPORTED: Spec[] = [
  { course: 'MATH 20D', quarter: 'Winter 2027', title: 'Lecture 2: Direction fields', who: ['Dana Whitfield'], state: 'shown', pages: 42, age: 30, doc: 'fields' },
  { course: 'MATH 20D', quarter: 'Fall 2026', title: 'Lecture 2: Direction fields', who: ['Dana Whitfield'], state: 'shown', pages: 42, age: 100, doc: 'fields' },
  { course: 'MATH 20D', quarter: 'Spring 2026', title: 'Lecture 2: Direction fields', who: ['Theo Lindqvist'], state: 'shown', pages: 42, age: 200, doc: 'fields' },
];

/** Newest first. `on` picks the reported file. */
const REPORTS: { on: [course: string, quarter: string, title: string | null]; reason: string; message: string; contact: string | null; age: number }[] = [
  { on: ['MATH 20D', 'Winter 2027', 'Lecture 2: Direction fields'], reason: 'instructor', message: 'These are my materials from this quarter. Please remove them.', contact: 'dwhitfield@example.edu', age: 1 },
  { on: ['MATH 20D', 'Winter 2027', 'Lecture 2: Direction fields'], reason: 'other', message: 'The second half is missing. See http://example.com/full', contact: null, age: 2 },
  { on: ['ECON 1', 'Spring 2026', null], reason: 'wrong', message: 'The grading weights changed in week two.', contact: null, age: 3 },
];

/* ------------------------------------------------------------------ the tables as files */

const SEASONS: Record<string, string> = { Winter: 'WI', Spring: 'SP', 'Summer I': 'S1', 'Summer II': 'S2', Fall: 'FA' };
/** 'Winter 2027' is WI27. */
const code = (label: string) => `${SEASONS[label.slice(0, -5)]}${label.slice(-2)}`;
/** Older quarters were uploaded longer ago. */
const ageOf = (quarter: string) => 20 + Math.max(0, quarterOrder('WI27') - quarterOrder(quarter)) * 18;
const shown = (course: string, quarter: string, who: string[], [title, pages]: Deck): Spec =>
  ({ course, quarter: code(quarter), title, who, state: 'shown', pages, age: ageOf(code(quarter)) });

function drawn(): Spec[] {
  const others = Object.entries(COURSES)
    .flatMap(([subject, numbers]) => numbers.split(' ').map((n) => `${subject} ${n}`))
    .map((course, i) => shown(course, i % 3 ? 'Winter 2027' : 'Fall 2026', [OTHER_TEACHERS[i % OTHER_TEACHERS.length]!], syllabus(3 + (i % 4))));
  const busy = MATH18_QUARTERS.flatMap((quarter, i) =>
    MATH18_PEOPLE.filter((_, j) => i === 1 || (i * 5 + j * 7) % 6 < 2 + (i % 3)).flatMap(([who, syllabi, slides]) => [
      ...Array.from({ length: syllabi }, () => shown('MATH 18', quarter, who, syllabus(5))),
      ...Array.from({ length: slides }, (_, k) => shown('MATH 18', quarter, who, [`Lecture ${k + 1}`, 30])),
    ]),
  );
  const own = MATH20D.flatMap(([quarter, who, files]) => files.map((deck) => shown('MATH 20D', quarter, [who], deck)));
  // "Wrong or out of date" is about an ECON 1 syllabus of Spring 2026.
  const reported = shown('ECON 1', 'Spring 2026', ['Marcus Oyelaran'], syllabus(3));
  // These tables name their quarters in words, as `COURSES` and the like do above, where `shown` makes codes of them.
  const byLabel = (list: Spec[]) => list.map((spec) => ({ ...spec, quarter: code(spec.quarter) }));
  return [
    ...others, ...busy, ...own, reported,
    ...byLabel(REPORTED), ...byLabel(MY_UPLOADS).map((s): Spec => ({ ...s, from: 'ada' })), ...byLabel(HELD), ...byLabel(DECIDED),
  ];
}

/** 80 characters, the most a title may have. */
const longTitle = (n: number) => `Lecture ${n}: ${'an unreasonably thorough treatment of one small and stubborn matter '.repeat(2)}`.slice(0, 79) + '.';
/** 100 characters, the most a name may have. */
const LONG_NAME = 'Maximiliana Wilhelmina Theodosia Bartholomea Featherstonehaugh-Cholmondeley Vanderschoot-Oyelaranson';

/** Everything holds up when there is much more of it: made by rule, not by table. */
function big(): Spec[] {
  const file = (course: string, quarter: string, who: string, title: string | null, pages: number): Spec =>
    ({ course, quarter, title, who: [who], state: 'shown', pages, age: ageOf(quarter), doc: '' });
  // 1,000 courses in 60 subjects, XAA to XCH, which no drawing has.
  const courses = Array.from({ length: 1000 }, (_, i) => {
    const s = i % 60;
    const subject = `X${String.fromCharCode(65 + Math.floor(s / 26))}${String.fromCharCode(65 + (s % 26))}`;
    return file(`${subject} ${1 + Math.floor(i / 60)}`, 'WI27', OTHER_TEACHERS[i % OTHER_TEACHERS.length]!, null, 2);
  });
  const quarters = Array.from({ length: 13 }, (_, y) => ['WI', 'SP', 'S1', 'S2', 'FA'].map((season) => `${season}${15 + y}`))
    .flat()
    .filter((q) => quarterOrder(q) <= quarterOrder('WI27'));
  return [
    ...courses,
    ...quarters.map((q) => file('HIST 10', q, 'Ada Brandt', null, 2)),
    ...Array.from({ length: 60 }, (_, i) => file('HIST 20', 'WI27', 'Rosalind Achterberg', `Lecture ${i + 1}`, 5)),
    file('HIST 30', 'WI27', 'Theo Lindqvist', 'Weeks 1 to 10: the whole course', 400),
    file('HIST 40', 'WI27', LONG_NAME, null, 3),
    file('HIST 40', 'WI27', LONG_NAME, 'Lecture 1', 3),
    ...Array.from({ length: 5 }, (_, i) => file('HIST 50', 'WI27', 'Ines Caldera', longTitle(i + 1), 3)),
  ];
}

/* ------------------------------------------------------------------ writing it */

const fail = (why: string): never => {
  console.error(why);
  process.exit(1);
};

const args = process.argv.slice(2);
const isBig = args.includes('--big');
const source = args.find((a) => a !== '--big');
const { TP_DB_PATH: dbPath, TP_GALLERY_DIR: galleryDir } = process.env;
if (!source || !dbPath || !galleryDir) fail('usage: TP_DB_PATH=<db> TP_GALLERY_DIR=<dir> npx tsx server/e2e/seed.ts <folder of page images> [--big]');

const images = (kind: GalleryKind) => {
  const found = readdirSync(source!).filter((name) => name.startsWith(`${kind}-`) && name.endsWith('.jpg')).sort();
  if (!found.length) fail(`${source} holds no ${kind}-*.jpg`);
  return found.map((name) => {
    const path = join(source!, name);
    const head = Buffer.alloc(65_536);
    const fd = openSync(path, 'r');
    const read = readSync(fd, head);
    closeSync(fd);
    return { path, size: jpegSize(head.subarray(0, read)) ?? fail(`${path} is no JPEG whose size can be read`) };
  });
};
const PAGES = { syllabus: images('syllabus'), slides: images('slides') };

/** Copied from accounts.mjs, which cannot be imported: it does its work as soon as it is loaded. */
const ACCOUNTS = {
  ada: 'ada.e2e@ucsd.edu',
  ben: 'ben.e2e@ucsd.edu',
  cat: 'cat.e2e@gmail.com',
  owner: process.env.TP_GALLERY_ADMIN_EMAIL || 'owner.e2e@example.com',
};
/** Before the first write, and before openDb, which would migrate a database that may be anybody's. */
function accountIds(): Record<keyof typeof ACCOUNTS, string> {
  const how =
    'Start the server once on an empty database of its own, then run: node server/e2e/accounts.mjs <database>';
  if (!existsSync(dbPath!)) fail(`${dbPath} is not there. ${how}`);
  const look = new DatabaseSync(dbPath!, { readOnly: true });
  const users = look.prepare('SELECT id, email FROM users').all() as { id: string; email: string }[];
  look.close();
  const ids = Object.entries(ACCOUNTS).map(([who, email]) => [who, users.find((u) => u.email === email)?.id] as const);
  if (users.length !== ids.length || ids.some(([, id]) => !id)) {
    fail(`${dbPath} does not hold exactly the four accounts of accounts.mjs, so nothing was changed. ${how}`);
  }
  return Object.fromEntries(ids) as Record<keyof typeof ACCOUNTS, string>;
}
const people = accountIds();

const db = openDb(dbPath!);
const files = galleryFiles(galleryDir!);
const now = Date.now();
const daysAgo = (days: number) => new Date(now - days * 86_400_000);
/** The server queues a converting file again once it is two minutes old, and there is nothing to queue. */
const NEVER_OLD = new Date(now + 365 * 86_400_000);

// What an earlier run made is known by its print: no real file has such a digest.
const made = db.prepare("SELECT file_id FROM gallery_prints WHERE sha256 LIKE 'seed:%'").all() as { file_id: string }[];
for (const { file_id } of made) {
  db.prepare('DELETE FROM gallery_files WHERE id = ?').run(file_id);
  files.drop(file_id, 'all');
}

/** Words that only this document has, so that two documents are never taken for one. */
function textOf(doc: string): string {
  let seed = 2166136261;
  for (const c of doc) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
  return Array.from({ length: 200 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return `w${(seed >>> 4).toString(36)}`;
  }).join(' ');
}

/** Where the next link to each image points. */
const linked = new Map<string, string>();
function link(image: string, to: string): void {
  try {
    linkSync(linked.get(image) ?? image, to);
  } catch (e) {
    // NTFS takes 1023 links to one file, and says UNKNOWN to one more; EXDEV: the images are on another disk. Either
    // way a copy takes over.
    if (!['EMLINK', 'UNKNOWN', 'EXDEV'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
    copyFileSync(image, to);
    linked.set(image, to);
  }
}

/** Fails on a label the server would have stored differently, or turned away. */
function check({ course, quarter, title, who }: Spec): void {
  const bad =
    normalizeCourse(course) !== course || quarterLabel(quarter) === quarter || (title != null && cleanTitle(title) !== title) ||
    (title?.length ?? 0) > 80 || who.some((name) => cleanInstructor(name) !== name);
  if (bad) fail(`The table holds a label no upload could have: ${course}, ${quarter}, ${title ?? 'Syllabus'}, ${who.join(', ')}`);
}

const ids = new Map<string, string>();
let count = 0;

function add(spec: Spec): void {
  check(spec);
  const { course, quarter, who, state, pages, from, question, age = 1 } = spec;
  const title = spec.title ?? null;
  const kind: GalleryKind = title === null ? 'syllabus' : 'slides';
  const created = daysAgo(age);
  const id = insertFile(
    db,
    { course, quarter, kind, title, instructors: who, ext: spec.ext ?? 'pdf', bytes: 120_000 * (pages ?? 10), uploaderId: people[from ?? 'ada'] },
    created,
  );
  if (!from) db.prepare('UPDATE gallery_files SET uploader_id = NULL WHERE id = ?').run(id);

  // The many files of --big have no text: the server would compare the owner's every decision with each of them.
  const doc = spec.doc ?? `${course}|${quarter}|${title}|${who.join()}|${count}`;
  const print = doc ? printOf(textOf(doc)) : { words: 0, shingles: null };
  db.prepare('INSERT INTO gallery_prints (file_id, sha256, words, shingles) VALUES (?, ?, ?, ?)').run(
    id, `seed:${count++}`, print.words, print.shingles && new Uint8Array(print.shingles.buffer),
  );

  const sizes = pages ? Array.from({ length: pages }, (_, i) => PAGES[kind][i % PAGES[kind].length]!.size) : undefined;
  if (pages && state !== 'blocked' && state !== 'refused') {
    mkdirSync(files.pagesDir(id), { recursive: true });
    for (let i = 0; i < pages; i++) link(PAGES[kind][i % PAGES[kind].length]!.path, files.page(id, i + 1));
  }

  const set = {
    reason: spec.reason,
    question: question && JSON.stringify(question),
    pages,
    sizes: sizes && JSON.stringify(sizes),
  };
  // Hidden and taken down were in the gallery first.
  if (state === 'hidden' || state === 'blocked') {
    setState(db, id, ['uploading'], 'shown', set, created);
    setState(db, id, ['shown'], state, {}, daysAgo(age / 2));
  } else {
    setState(db, id, ['uploading'], state, set, state === 'converting' ? NEVER_OLD : created);
  }
  ids.set(`${course}|${quarter}|${title}`, id);
}

const specs = [...drawn(), ...(isBig ? big() : [])];
specs.forEach(add);

for (const { on: [course, quarter, title], reason, message, contact, age } of REPORTS) {
  const id = ids.get(`${course}|${code(quarter)}|${title}`) ?? fail(`No file to report: ${course}, ${quarter}`);
  db.prepare('INSERT INTO gallery_reports (id, file_id, reason, message, contact, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    randomUUID(), id, reason, message, contact, daysAgo(age).toISOString(),
  );
}

const states = db.prepare('SELECT state, COUNT(*) AS n FROM gallery_files GROUP BY state ORDER BY state').all() as { state: string; n: number }[];
db.close();
console.log(`${specs.length} files${made.length ? ` in place of ${made.length}` : ''}, ${REPORTS.length} reports. Now in the database: ${states.map((s) => `${s.n} ${s.state}`).join(', ')}.`);
