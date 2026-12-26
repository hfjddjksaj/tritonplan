/** The list of courses by subject, and what is typed over it. */
import { useRef } from 'react';
import { normalizeCourse } from '@triton/shared';
import { useAnswer } from './answers';

/** A course that has files. `quarters`: newest first. */
export interface CourseSummary { course: string; syllabi: number; slides: number; quarters: string[] }

/**
 * The list. `waiting`: nothing has come yet, neither it nor a failure. It is over for good then: what a page shows does not
 * go because Try again was pressed beside it.
 */
export function useCourses() {
  const answer = useAnswer<{ courses: CourseSummary[] }>('/courses');
  const come = useRef(false);
  come.current ||= answer.value !== null || answer.failed !== null;
  return { ...answer, waiting: !come.current };
}

export interface Subject { code: string; courses: string[] }

const byNumber = new Intl.Collator('en', { numeric: true });

/** Subjects from A to Z, each with its courses in order: 2, 10A, 10B, 100. */
export function bySubject(courses: readonly string[]): Subject[] {
  const found = new Map<string, string[]>();
  for (const course of courses) {
    const [code] = course.split(' ') as [string];
    const list = found.get(code);
    if (list) list.push(course);
    else found.set(code, [course]);
  }
  return [...found]
    .map(([code, list]) => ({ code, courses: list.sort(byNumber.compare) }))
    .sort((a, b) => (a.code < b.code ? -1 : 1));
}

/** As much as the search takes. No code of a course is as long, not even with spaces and zeros typed into it. */
export const SEARCH_MAX = 100;

/** What `normalizeCourse` passes over too: spaces, hyphens, and what a phone puts in unseen. */
const PASSED_OVER = /[\s\u2010\u2011\p{Default_Ignorable_Code_Point}-]/gu;

/**
 * Whether what has been typed so far leads to a course: letters go by the start of the subject, digits by the start of
 * the number, so 20 finds MATH 20D and not CSE 120. The text is read once, however many courses are asked about.
 */
export function matches(typed: string): (course: string) => boolean {
  const text = typed.replace(PASSED_OVER, '').toUpperCase();
  // A text can be shared out among the parts of the pattern in one way only. Were there more, a long one that does not fit
  // would be tried in all of them.
  const m = text.length <= SEARCH_MAX ? /^([A-Z]*)0*((?:[1-9]\d*[A-Z]*)?)$/.exec(text) : null;
  if (!m) return () => false;
  const [, letters, number] = m as unknown as [string, string, string];
  return (course) => {
    const [subject, own] = course.split(' ') as [string, string];
    return subject.startsWith(letters) && own.startsWith(number);
  };
}

/** What to say when nothing matches: that this course has no files yet, or that these words are no course. */
export function nothingFor(typed: string): { course: string } | { words: string } {
  const course = normalizeCourse(typed);
  return course ? { course } : { words: typed.trim() };
}
