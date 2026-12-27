/** What the form is told by the server while it is filled in. */
import { courseSlug } from '@triton/shared';
import { ask, type Answer } from './answers';

export interface AboutCourse {
  /** Whether anybody has had this course, here or in the planner. Without that it may be a slip of the finger. */
  known: boolean;
  /** Who taught it before. */
  instructors: string[];
}

const courses = new Map<string, Promise<Answer<AboutCourse>>>();

/** So long an answer is waited for: the button that uploads waits with it. */
const GIVE_UP_MS = 10_000;

async function askAbout(course: string): Promise<Answer<AboutCourse>> {
  const ctl = new AbortController();
  const limit = setTimeout(() => ctl.abort(), GIVE_UP_MS);
  const r = await ask<AboutCourse>(`/suggest?course=${courseSlug(course)}`, ctl.signal);
  clearTimeout(limit);
  return r;
}

/** Asked once for each course while the page is open; again if there was no answer, or if nobody had had it: that changes. */
export function aboutCourse(course: string): Promise<Answer<AboutCourse>> {
  const asked = courses.get(course) ?? askAbout(course);
  courses.set(course, asked);
  void asked.then((r) => { if (!(r.ok && r.body.known) && courses.get(course) === asked) courses.delete(course); });
  return asked;
}

/** So many letters of a name it takes. */
const LETTERS = 2;

/** The names that begin like this. None where there is no answer: any name can be typed. */
export async function namesLike(typed: string, signal: AbortSignal): Promise<string[]> {
  const r = await ask<string[]>(`/suggest/instructors?q=${encodeURIComponent(typed)}`, signal);
  return r.ok && Array.isArray(r.body) ? r.body : [];
}
export const isEnough = (typed: string): boolean => (typed.match(/\p{L}/gu)?.length ?? 0) >= LETTERS;

/** Tests only: what a page load does. */
export function resetSuggestionsForTests(): void {
  courses.clear();
}
