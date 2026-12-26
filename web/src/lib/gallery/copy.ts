/** What several of the gallery's pages say. */
import { quarterLabel } from '@triton/shared';
import { failureText, inMinutes } from '../../components/auth/copy';
import type { Failed } from './answers';
import type { GalleryRoute } from './routes';

/** Why there is no answer, for whoever has nothing more exact to say about it. */
export function failedText(failed: Failed): string {
  if (failed.status === 429) return `Too many requests from this network. Try again in ${inMinutes(failed.retryAfter)}.`;
  if (failed.status === 0) return "Can't reach the gallery right now.";
  return failureText(failed);
}

/** There never was one, or it is not shown: which of them is nobody's business. */
export const FILE_GONE = 'This file is no longer in the gallery.';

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
