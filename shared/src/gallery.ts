// The names the syllabus and slides gallery files things under. The server and the web app must
// agree on them, or one course or one person splits into two shelves.

export type GalleryKind = 'syllabus' | 'slides';

/** In the order they fall inside a calendar year. */
const SEASONS = ['WI', 'SP', 'S1', 'S2', 'FA'] as const;
type Season = (typeof SEASONS)[number];

const SEASON_NAMES: Record<Season, string> = {
  WI: 'Winter', SP: 'Spring', S1: 'Summer I', S2: 'Summer II', FA: 'Fall',
};

/** Reads the school's calendar-year codes: WI27 is January 2027. */
export function parseQuarter(code: string): { season: Season; year: number } | null {
  const m = /^(WI|SP|S1|S2|FA)(\d{2})$/.exec(code);
  return m ? { season: m[1] as Season, year: 2000 + Number(m[2]) } : null;
}

/** '2027 Winter'. The year first: a course's quarters are told apart by it before the season. */
export function quarterLabel(code: string): string {
  const q = parseQuarter(code);
  return q ? `${q.year} ${SEASON_NAMES[q.season]}` : code;
}

export function quarterOrder(code: string): number {
  const q = parseQuarter(code);
  return q ? q.year * SEASONS.length + SEASONS.indexOf(q.season) : 0;
}

export function isUploadQuarter(code: string, now: Date): boolean {
  const q = parseQuarter(code);
  return q !== null && q.year >= 2015 && q.year <= now.getUTCFullYear() + 1;
}

/**
 * Shows nothing, or turns the text around it: joiners, fillers that count as letters, direction marks (which are among
 * the ignorable ones), the empty braille cell. Text of these alone would be a name or a title nobody can see.
 */
const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\u2800]/gu;

/** 'math-020d' and 'MATH 20D' are one course, also with the other spaces and hyphens a page or a phone makes of them. */
export function normalizeCourse(raw: string): string | null {
  const m = /^([A-Z]{2,5})[\s\u2010\u2011-]*0*([1-9]\d{0,2})([A-Z]{0,3})$/.exec(raw.replace(INVISIBLE, '').trim().toUpperCase());
  return m ? `${m[1]} ${m[2]}${m[3]}` : null;
}

export function courseSlug(course: string): string {
  return course.replace(' ', '-');
}

/** The name as it will be shown, or null when it does not look like one. */
export function cleanInstructor(raw: string): string | null {
  const parts = raw.replace(INVISIBLE, '').normalize('NFC').replace(/\u2019/g, "'").split(',').map((p) => p.trim());
  if (parts.length > 2 || parts.includes('')) return null;
  const name = parts.reverse().join(' ').replace(/\s+/g, ' ');
  return name.length <= 100 && /^[\p{L}\p{M} .'-]+$/u.test(name) && /\p{L}/u.test(name) ? name : null;
}

/** The title as it will be shown; empty when there is nothing to see in it. */
export function cleanTitle(raw: string): string {
  const title = raw.replace(INVISIBLE, '').trim().replace(/\s+/g, ' ');
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(title) ? title : '';
}

/**
 * Folds like the server's RMP nameKey, but for the curly apostrophe, and ignores middle initials, which people rarely
 * type and sometimes write without a space after them.
 */
export function instructorKey(name: string): string {
  const words = foldName(name).split(' ');
  return words.filter((w, i) => i === 0 || i === words.length - 1 || !/^\p{L}\.?$/u.test(w)).join(' ');
}

/** instructorKey with the middle initials still in it. */
export function foldName(name: string): string {
  const spaced = name.replace(/\u2019/g, "'").replace(/\.(?=\p{L})/gu, '. ').trim().replace(/\s+/g, ' ');
  return spaced.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

export const GALLERY_LIMITS: {
  maxFileBytes: number;
  maxPages: number;
  perDayFiles: number;
  perDayBytes: number;
  /**
   * How much of the disk stays free, as the accounts' database is on it too. Below the first no upload is taken, below
   * the second no conversion begun, below the third no result taken in and nothing queued again. They step down
   * because one hostile file can take about 4 GB while it is converted, and because finishing a file frees space: what
   * is under way must be able to end when nothing new may begin.
   */
  minFreeBytes: number;
  minConvertingBytes: number;
  minWorkingBytes: number;
  maxInstructors: 4;
  titleMax: 80;
} = {
  maxFileBytes: 500_000_000,
  maxPages: 400,
  perDayFiles: 60,
  perDayBytes: 6_000_000_000,
  minFreeBytes: 8_000_000_000,
  minConvertingBytes: 6_000_000_000,
  minWorkingBytes: 4_000_000_000,
  maxInstructors: 4,
  titleMax: 80,
};

export interface GalleryPlacement {
  course: string;
  quarter: string;
  kind: GalleryKind;
  instructors: string[];
  title: string | null;
}

export type UploadStatus = 'working' | 'review' | 'question' | 'done' | 'failed' | 'refused' | 'removed';
