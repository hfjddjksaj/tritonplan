/** What there is of one course. */
import { useEffect } from 'react';
import { courseSlug, type GalleryKind } from '@triton/shared';
import { drop, useAnswer } from './answers';

export interface ListedFile { id: string; title: string | null; pages: number; addedOn: string }
/** `syllabi`: the newest first. `slides`: by title. */
export interface InstructorFiles { name: string; syllabi: ListedFile[]; slides: ListedFile[] }
/** `quarters`: the newest first. A file of two instructors is with both of them. */
export interface CourseListing { course: string; quarters: { quarter: string; instructors: InstructorFiles[] }[] }

/**
 * A 404 says that the course has no files. `quarter`: the one to be shown; null: the newest. A listing kept from before is
 * shown only if it has that one. If not, the quarter may have come since, and one waits as if there were no listing.
 */
export function useListing(course: string, quarter: string | null) {
  const path = `/courses/${courseSlug(course)}`;
  const answer = useAnswer<CourseListing>(path);
  const { value, current } = answer;
  const useless = value !== null && !current && !value.quarters.some((q) => q.quarter === quarter);
  useEffect(() => {
    if (useless) drop(path);
  }, [path, useless]);
  return useless ? { ...answer, value: null, failed: null } : answer;
}

/** Where a file of the course belongs, or null when it is not among them. */
export function placeOf({ course, quarters }: CourseListing, id: string): { course: string; quarter: string; kind: GalleryKind; title: string | null } | null {
  for (const { quarter, instructors } of quarters) {
    for (const { syllabi, slides } of instructors) {
      for (const [kind, files] of [['syllabus', syllabi], ['slides', slides]] as const) {
        const file = files.find((f) => f.id === id);
        if (file) return { course, quarter, kind, title: file.title };
      }
    }
  }
  return null;
}
