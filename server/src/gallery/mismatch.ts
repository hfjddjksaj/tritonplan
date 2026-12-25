// Notices when a document's text names another quarter, course or instructor than its uploader
// entered, so the uploader can be asked. The text is a stranger's: every expression stays linear.

import { instructorKey, normalizeCourse, parseQuarter, type GalleryPlacement } from '@triton/shared';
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
const QUARTER_CODE = /\b(WI|SP|FA|S1|S2) ?(?:20)?(\d\d)\b/g;

/** Every quarter the text names, in reading order; each as the codes it could mean. */
function quarterMentions(text: string): string[][] {
  const found: { at: number; codes: string[] }[] = [];
  for (const m of text.matchAll(SEASON_YEAR)) {
    const year = m[2] ?? m[3]!;
    found.push({ at: m.index, codes: SEASON_CODES[m[1]!.toLowerCase()]!.map((s) => s + year) });
  }
  for (const m of text.matchAll(SESSION_YEAR)) {
    const session = m[1]!.toLowerCase();
    found.push({ at: m.index, codes: [(session === 'i' || session === '1' ? 'S1' : 'S2') + m[2]!] });
  }
  for (const m of text.matchAll(QUARTER_CODE)) found.push({ at: m.index, codes: [m[1]! + m[2]!] });
  return found.sort((a, b) => a.at - b.at).map((f) => f.codes);
}

function otherQuarter(text: string, claimed: string): string | null {
  const times = new Map<string, number>();
  for (const codes of quarterMentions(text)) {
    if (codes.includes(claimed)) return null;
    const code = codes[0]!;
    if (parseQuarter(code)) times.set(code, (times.get(code) ?? 0) + 1);
  }
  let said: string | null = null;
  // A map keeps the order of first mention, which decides a tie.
  for (const [code, n] of times) if (said === null || n > times.get(said)!) said = code;
  return said;
}

// A capital first letter keeps prose such as "math 20 minutes" out; no line break before the number.
const COURSE = /\b([A-Z][A-Za-z]{1,4})[ \t\u00a0-]{0,3}0*([1-9]\d{0,2})([A-Z]{0,3})\b/g;
/** The rest of "8A / 8B", "8A/B", "8A & 8B" or "8A and 8B". */
const ALSO = /[ \t\u00a0]{0,3}(?:(?:\/|&|and\b)[ \t\u00a0]{0,3}0*([1-9]\d{0,2})([A-Z]{0,3})|\/([A-Z]))\b/y;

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

/** A course named only further down is a prerequisite or a reference, not what the document is. */
function otherCourse(text: string, claimed: string, subjects: ReadonlySet<string>): string | null {
  const end = headingEnd(text);
  let said: string | null = null;
  for (const { at, course } of courseMentions(text, subjects)) {
    if (course === claimed) return null;
    if (at < end) said ??= course;
  }
  return said;
}

/** Any part of the name but the first counts: documents say "Professor Porter". */
function missingInstructor(text: string, instructors: string[]): string | null {
  const words = wordsOf(text);
  if (words.length < SIGNED_WORDS) return null;
  const all = ` ${words.join(' ')} `;
  const named = (name: string) => {
    const parts = instructorKey(name).split(' ');
    return (parts.length > 1 ? parts.slice(1) : parts).some((part) => all.includes(` ${wordsOf(part).join(' ')} `));
  };
  return instructors.find((name) => !named(name)) ?? null;
}

/** `subjects` are those of the known courses, so that "ROOM 101" is not taken for one. */
export function findMismatch(text: string, p: GalleryPlacement, subjects: ReadonlySet<string>): Question | null {
  const question: Question = {};
  const quarter = otherQuarter(text, p.quarter);
  if (quarter) question.quarter = { said: quarter };
  const course = otherCourse(text, p.course, subjects);
  if (course) question.course = { said: course };
  // Slides rarely name who teaches.
  const missing = p.kind === 'syllabus' ? missingInstructor(text, p.instructors) : null;
  if (missing !== null) question.instructor = { missing };
  return Object.keys(question).length > 0 ? question : null;
}
