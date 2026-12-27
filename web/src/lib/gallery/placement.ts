/** Where a file belongs, as a form has it while it is filled in: course, quarter and who taught it. */
import {
  cleanInstructor, GALLERY_LIMITS, instructorKey, isUploadQuarter, normalizeCourse, type GalleryKind, type GalleryPlacement,
} from '@triton/shared';
import { NO_COURSE, NO_NAME, NO_QUARTER, TOO_MANY_NAMES } from './copy';
import { readTitle } from './file-check';

export interface PlacementDraft {
  course: string;
  quarter: string | null;
  instructors: string[];
  /** A name in the box that has not been entered. It counts like the others. */
  typing: string;
}

/** What is wrong with a draft, in the words that stand under the field. */
export interface PlacementProblems { course?: string; quarter?: string; instructors?: string }

export const BLANK: PlacementDraft = { course: '', quarter: null, instructors: [], typing: '' };

/** The names and one more, or what is wrong with that one. Somebody who is there already is not put down twice. */
export function withName(names: string[], raw: string): { names: string[] } | { problem: string } {
  const name = cleanInstructor(raw);
  if (!name) return { problem: NO_NAME };
  if (names.some((n) => instructorKey(n) === instructorKey(name))) return { names };
  return names.length < GALLERY_LIMITS.maxInstructors ? { names: [...names, name] } : { problem: TOO_MANY_NAMES };
}

export function readDraft(
  d: PlacementDraft,
  now: Date,
): { course: string; quarter: string; instructors: string[] } | { problems: PlacementProblems } {
  const course = normalizeCourse(d.course);
  const quarter = d.quarter !== null && isUploadQuarter(d.quarter, now) ? d.quarter : null;
  let instructors: string[] = [];
  let wrong: string | undefined;
  for (const raw of d.typing.trim() ? [...d.instructors, d.typing] : d.instructors) {
    const more = withName(instructors, raw);
    if ('problem' in more) wrong ??= more.problem;
    else instructors = more.names;
  }
  if (!instructors.length) wrong ??= NO_NAME;
  if (course && quarter && !wrong) return { course, quarter, instructors };
  return {
    problems: {
      ...(!course && { course: NO_COURSE }),
      ...(!quarter && { quarter: NO_QUARTER }),
      ...(wrong && { instructors: wrong }),
    },
  };
}

/** All that is said of one file, to be sent, or what is missing in it. A syllabus has no title. */
export function readPlacement(
  draft: PlacementDraft,
  title: string,
  kind: GalleryKind,
): GalleryPlacement | { problems: PlacementProblems & { title?: string } } {
  const place = readDraft(draft, new Date());
  const named = kind === 'slides' ? readTitle(title) : { title: null };
  if (!('problems' in place || 'problem' in named)) return { ...place, kind, title: named.title };
  return { problems: { ...('problems' in place && place.problems), ...('problem' in named && { title: named.problem }) } };
}

/** Whether nothing has been filled in, or taken out, between the one and the other. */
export function sameDraft(a: PlacementDraft, b: PlacementDraft): boolean {
  const said = (d: PlacementDraft) => JSON.stringify([d.course.trim(), d.quarter, d.instructors, d.typing.trim()]);
  return said(a) === said(b);
}
