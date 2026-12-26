/** What there is of one course. */
import { courseSlug } from '@triton/shared';
import { useAnswer } from './answers';

export interface ListedFile { id: string; title: string | null; pages: number; addedOn: string }
/** `syllabi`: the newest first. `slides`: by title. */
export interface InstructorFiles { name: string; syllabi: ListedFile[]; slides: ListedFile[] }
/** `quarters`: the newest first. A file of two instructors is with both of them. */
export interface CourseListing { course: string; quarters: { quarter: string; instructors: InstructorFiles[] }[] }

/** A 404 says that the course has no files. */
export const useListing = (course: string) => useAnswer<CourseListing>(`/courses/${courseSlug(course)}`);
