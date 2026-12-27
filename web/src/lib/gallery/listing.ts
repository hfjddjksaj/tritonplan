/** What there is of one course. */
import { useEffect, useRef } from 'react';
import { courseSlug, type GalleryKind } from '@triton/shared';
import { retry, useAnswer } from './answers';

/** `number`: only of a syllabus whose instructor has several in that quarter. It says nothing of which came first. */
export interface ListedFile { id: string; title: string | null; pages: number; number?: number }
/** `syllabi`: by number. `slides`: by title. */
export interface InstructorFiles { name: string; syllabi: ListedFile[]; slides: ListedFile[] }
/** `quarters`: the newest first. A file of two instructors is with both of them. */
export interface CourseListing { course: string; quarters: { quarter: string; instructors: InstructorFiles[] }[] }

/**
 * A 404 says that the course has no files. `quarter`: the one to be shown; null: the newest. A listing kept from before is
 * shown only if it has that one. If not, the quarter may have come since, and one waits as if there were no listing; it is
 * kept all the same, for the quarters it does have.
 */
export function useListing(course: string, quarter: string | null) {
  const path = `/courses/${courseSlug(course)}`;
  const answer = useAnswer<CourseListing>(path);
  const { value, current } = answer;
  const useless = value !== null && !current && !value.quarters.some((q) => q.quarter === quarter);
  /** Which one has been asked for because of that: only a failure from then on is about it. */
  const asked = useRef<string | null>(null);
  useEffect(() => {
    asked.current = useless ? path : null;
    if (useless) retry(path);
  }, [path, useless]);
  if (!useless) return answer;
  return { ...answer, value: null, failed: asked.current === path ? answer.failed : null, again: () => retry(path) };
}

/** Where a file belongs, and what it is called. */
export interface Place { course: string; quarter: string; kind: GalleryKind; title: string | null; number?: number; instructors: string[] }

/** That of a file of the course, or null when it is not among them. */
export function placeOf({ course, quarters }: CourseListing, id: string): Place | null {
  for (const { quarter, instructors } of quarters) {
    for (const kind of ['syllabus', 'slides'] as const) {
      const files = (i: InstructorFiles) => (kind === 'slides' ? i.slides : i.syllabi);
      const theirs = instructors.filter((i) => files(i).some((f) => f.id === id));
      const file = theirs[0] && files(theirs[0]).find((f) => f.id === id);
      if (file) return { course, quarter, kind, title: file.title, number: file.number, instructors: theirs.map((i) => i.name) };
    }
  }
  return null;
}
