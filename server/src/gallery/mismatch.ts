// Notices when a document's text names another quarter, course or instructor than its uploader
// entered, so the uploader can be asked. The text is a stranger's: every expression stays linear.

import { instructorKey, isUploadQuarter, normalizeCourse, type GalleryPlacement } from '@triton/shared';
import { wordsOf } from './prints';

export interface Question {
  quarter?: { said: string };
  course?: { said: string };
  instructor?: { missing: string };
}

const HEADING_WORDS = 100;
const SIGNED_WORDS = 300;

const SEASON_CODES: Record<string, string[]> = {
  winter: ['WI'],
  spring: ['SP'],
  fall: ['FA'],
  // Summer without a session fits either one, and is called the first.
  summer: ['S1', 'S2'],
};

// No two of the optional gaps may sit next to each other: that would backtrack quadratically.
const SEASON_YEAR = /\b(winter|spring|summer|fall)(?:\s+quarter)?\s*(?:,\s*)?(?:20(\d\d)|['\u2019](\d\d))\b/gi;
const SESSION_YEAR = /\bsummer\s+session\s+(ii|i|1|2)\b\s*(?:,\s*)?20(\d\d)\b/gi;
/** What can follow "Summer 2026" on its line. */
const SESSION_AFTER = /[ \t\u00a0,(:-]{0,3}session\s{1,3}(ii|i|1|2)\b/iy;
const QUARTER_CODE = /\b(WI|SP|FA|S1|S2)( ?)(?:20)?(\d\d)\b/g;
/** "FA 20 points" is a score. */
const SCORE = /^\s{0,3}(?:points?\b|pts?\b|%)/i;

const summerSession = (written: string) => (['i', '1'].includes(written.toLowerCase()) ? 'S1' : 'S2');

/** Every quarter the text names, in reading order; each as the codes it could mean. */
function quarterMentions(text: string): string[][] {
  const found: { at: number; codes: string[] }[] = [];
  for (const m of text.matchAll(SEASON_YEAR)) {
    const year = m[2] ?? m[3]!;
    const season = m[1]!.toLowerCase();
    SESSION_AFTER.lastIndex = m.index + m[0].length;
    const session = season === 'summer' && SESSION_AFTER.exec(text)?.[1];
    found.push({ at: m.index, codes: (session ? [summerSession(session)] : SEASON_CODES[season]!).map((s) => s + year) });
  }
  for (const m of text.matchAll(SESSION_YEAR)) found.push({ at: m.index, codes: [summerSession(m[1]!) + m[2]!] });
  for (const m of text.matchAll(QUARTER_CODE)) {
    const end = m.index + m[0].length;
    if (m[2] && SCORE.test(text.slice(end, end + 12))) continue;
    found.push({ at: m.index, codes: [m[1]! + m[3]!] });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.codes);
}

/** Only one that could have been entered: "SPRING 2001" on an old picture is not when the course was taught. */
function otherQuarter(text: string, claimed: string, now: Date): string | null {
  const times = new Map<string, number>();
  for (const codes of quarterMentions(text)) {
    if (codes.includes(claimed)) return null;
    const code = codes[0]!;
    if (isUploadQuarter(code, now)) times.set(code, (times.get(code) ?? 0) + 1);
  }
  let said: string | null = null;
  // A map keeps the order of first mention, which decides a tie.
  for (const [code, n] of times) if (said === null || n > times.get(said)!) said = code;
  return said;
}

// A capital first letter keeps prose such as "math 20 minutes" out; no line break before the number.
const COURSE = /\b([A-Z][A-Za-z]{1,4})[ \t\u00a0\u202f\u2010\u2011-]{0,9}0*([1-9]\d{0,2})([A-Z]{0,3})\b/g;
/** The rest of "8A / 8B", "8A/B", "8A & 8B", "8A and 8B" or "8A, 8B, and 9". */
const ALSO = /[ \t\u00a0]{0,3}(?:(?:,[ \t\u00a0]{0,3}(?:and\b|&)?|\/|&|and\b)[ \t\u00a0]{0,3}0*([1-9]\d{0,2})([A-Z]{0,3})|\/([A-Z]))\b/y;

function* courseMentions(text: string, subjects: ReadonlySet<string>): Generator<{ at: number; course: string }> {
  for (const m of text.matchAll(COURSE)) {
    const subject = m[1]!.toUpperCase();
    if (!subjects.has(subject)) continue;
    let number = m[2]!;
    let letters = m[3]!;
    ALSO.lastIndex = m.index + m[0].length;
    for (;;) {
      const course = normalizeCourse(`${subject} ${number}${letters}`);
      if (course) yield { at: m.index, course };
      const more = ALSO.exec(text);
      // A bare letter ("8A/B") only continues a number that had one.
      if (!more || (more[3] && !letters)) break;
      number = more[1] ?? number;
      letters = more[2] ?? more[3]!;
    }
  }
}

/** Where the heading ends: just past its last word. */
function headingEnd(text: string): number {
  let words = 0;
  // Marks belong to their word here, as the text is not folded.
  for (const m of text.matchAll(/[\p{L}\p{M}\p{N}]{1,1000}/gu)) {
    if (++words === HEADING_WORDS) return m.index + m[0].length;
  }
  return text.length;
}

/** "Economics 101" or "Philosophy 28" for ECON 101 and PHIL 28: most subjects begin like their names. */
function namesInFull(text: string, claimed: string): boolean {
  const [subject, number] = claimed.split(' ') as [string, string];
  return new RegExp(`\\b${subject}[a-z]{1,12}[ \\t\\u00a0]{1,3}0*${number}\\b`, 'i').test(text);
}

/** A course named only further down is a prerequisite or a reference, not what the document is. */
function otherCourse(text: string, claimed: string, subjects: ReadonlySet<string>): string | null {
  if (namesInFull(text, claimed)) return null;
  const end = headingEnd(text);
  let said: string | null = null;
  // Nobody else may have a course of its subject, and the document's own code must not go unnoticed for that.
  for (const { at, course } of courseMentions(text, new Set([...subjects, claimed.split(' ')[0]!]))) {
    if (course === claimed) return null;
    if (at < end) said ??= course;
  }
  return said;
}

/** Says nothing about who somebody is: a text can name Henry III, or call its last part III. */
const SUFFIX = /^(?:jr|sr|ii|iii|iv|v)\.?$/;

/** Any part of the name but the first counts: documents say "Professor Porter". */
function missingInstructor(text: string, instructors: string[]): string | null {
  const words = wordsOf(text);
  if (words.length < SIGNED_WORDS) return null;
  const all = ` ${words.join(' ')} `;
  const named = (name: string) => {
    const [first, ...rest] = instructorKey(name).split(' ');
    const parts = [first!, ...rest.filter((part) => !SUFFIX.test(part))];
    return (parts.length > 1 ? parts.slice(1) : parts).some((part) => all.includes(` ${wordsOf(part).join(' ')} `));
  };
  return instructors.find((name) => !named(name)) ?? null;
}

/** `subjects` are those of the known courses, so that "ROOM 101" is not taken for one. */
export function findMismatch(text: string, p: GalleryPlacement, subjects: ReadonlySet<string>, now: Date): Question | null {
  const question: Question = {};
  const quarter = otherQuarter(text, p.quarter, now);
  if (quarter) question.quarter = { said: quarter };
  const course = otherCourse(text, p.course, subjects);
  if (course) question.course = { said: course };
  // Slides rarely name who teaches.
  const missing = p.kind === 'syllabus' ? missingInstructor(text, p.instructors) : null;
  if (missing !== null) question.instructor = { missing };
  return Object.keys(question).length > 0 ? question : null;
}
