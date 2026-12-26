/** What several of the gallery's pages say. */
import { quarterLabel } from '@triton/shared';
import { failureText, inMinutes } from '../../components/auth/copy';
import { pluralize } from '../format';
import type { Failed } from './answers';
import type { ListedFile, Place } from './listing';
import type { GalleryRoute } from './routes';

/** Why there is no answer, for whoever has nothing more exact to say about it. */
export function failedText(failed: Failed): string {
  if (failed.status === 429) return `Too many requests from this network. Try again in ${inMinutes(failed.retryAfter)}.`;
  if (failed.status === 0) return "Can't reach the gallery right now.";
  return failureText(failed);
}

/** There never was one, or it is not shown: which of them is nobody's business. */
export const FILE_GONE = 'This file is no longer in the gallery.';

/** Over the pages of a file, once the server gives no more of them. */
export const tooManyPages = (minutes: number): string =>
  `You've opened a lot of pages this hour. Try again in ${minutes} ${pluralize(minutes, 'minute')}.`;

/** What a file is called. Slides always have a title. */
export const fileName = ({ kind, title }: Pick<Place, 'kind' | 'title'>): string => title ?? (kind === 'slides' ? 'Slides' : 'Syllabus');
/** Under its name: 'MATH 20D, Winter 2027, Dana Whitfield'. */
export const fileFrom = ({ course, quarter, instructors }: Place): string => [course, quarterLabel(quarter), ...instructors].join(', ');
/** In the tab, where there is room for little. */
export const fileTitle = ({ course, title }: Place): string => (title ? `${title}, ${course}` : `${course} syllabus`);
/** One of several syllabi of the same instructor and quarter: 'Syllabus, added January 14'. */
export const datedName = ({ title, addedOn }: ListedFile): string =>
  `${title ?? 'Syllabus'}, added ${new Date(addedOn).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })}`;

/** Of a course nobody has added anything for. */
export const noFilesYet = (course: string) => `Nothing for ${course} yet`;

/** What the tab calls a page, as far as the address tells. null: the gallery's own name. */
export function pageTitle(route: GalleryRoute): string | null {
  switch (route.page) {
    case 'course':
      return route.quarter ? `${route.course} ${quarterLabel(route.quarter)}` : route.course;
    case 'upload':
      return 'Upload';
    case 'uploads':
      return 'Your uploads';
    case 'review':
      return 'Review';
    default:
      return null;
  }
}

/** Why a file is not added, or did not go up. */
export const NOT_A_DOCUMENT = "This isn't a PDF, PowerPoint or Word file.";
export const FILE_TOO_BIG = 'This file is over 500 MB.';
export const FILE_EMPTY = 'This file is empty.';
export const UPLOAD_STOPPED = 'The upload stopped.';
export const SIGNED_OUT_UPLOAD = "You're signed out. Sign in from another tab, then try again.";
export const DAILY_LIMIT = "That's as much as one account can add in a day. Try again tomorrow.";
export const GALLERY_FULL = "The gallery can't take more files right now. Try again later.";
export const UPLOADS_OFF = 'Uploading is turned off for this account.';
