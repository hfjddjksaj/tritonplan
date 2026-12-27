/** What several of the gallery's pages say. */
import { quarterLabel, type UploadStatus } from '@triton/shared';
import { failureText, inMinutes, SOMETHING_WRONG } from '../../components/auth/copy';
import { pluralize } from '../format';
import type { Failed } from './answers';
import type { Place } from './listing';
import type { OwnUpload } from './own-uploads';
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

/** So many files have a line of their own when there is something to say of several at once. */
const NAMED = 3;
export const firstOf = (lines: string[]): string[] =>
  lines.length > NAMED + 1 ? [...lines.slice(0, NAMED), `And ${lines.length - NAMED} more files.`] : lines;

/** What a file is called, 'Syllabus 2' if its instructor has several in that quarter. Slides always have a title. */
export const fileName = ({ kind, title, number }: Pick<Place, 'kind' | 'title' | 'number'>): string =>
  `${title ?? (kind === 'slides' ? 'Slides' : 'Syllabus')}${number ? ` ${number}` : ''}`;
/** Under its name: 'MATH 20D, 2027 Winter, Dana Whitfield'. */
export const fileFrom = ({ course, quarter, instructors }: Place): string => [course, quarterLabel(quarter), ...instructors].join(', ');
/** In the tab, where there is room for little. */
export const fileTitle = (place: Place): string => (place.title || place.number ? `${fileName(place)}, ${place.course}` : `${place.course} syllabus`);
/** 'January 14', of a date like '2027-01-14'. */
export const monthDay = (date: string): string => new Date(date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });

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
/** Its UCSD account has confirmed another one meanwhile. */
export const UNCONFIRMED_UPLOAD = 'Your UCSD account now opens the gallery for another TritonPlan account. Confirm this one from another tab, then try again.';
export const DAILY_LIMIT = "That's as much as one person can add in a day. Try again tomorrow.";
export const GALLERY_FULL = "The gallery can't take more files right now. Try again later.";
export const UPLOADS_OFF = 'Uploading is turned off for this account.';

/** Under 'Is CSE 999 right?', before anything goes under that code. */
export const NEW_COURSE = "We haven't seen this course before. Files go under exactly this code.";

/** Under a field of the form. */
export const NO_COURSE = 'Enter a course code, like MATH 20D.';
export const NO_QUARTER = 'Choose a quarter.';
export const NO_NAME = "Enter the instructor's first and last name.";
export const TOO_MANY_NAMES = 'Up to 4 instructors.';
export const NO_FILE = 'Choose a file.';
export const NO_TITLE = 'Give each file a title, like Lecture 3.';
export const TITLE_TOO_LONG = 'Titles can be up to 80 characters.';

/** What the server says of a part that will not do, in the words the form has for it. */
export const REFUSED = new Map([
  ['bad_course', NO_COURSE],
  ['bad_quarter', NO_QUARTER],
  ['bad_instructor', NO_NAME],
  ['title_required', NO_TITLE],
  ['bad_title', TITLE_TOO_LONG],
  ['uploads_off', UPLOADS_OFF],
]);

/** '6.2 MB', counted as the limit of 500 MB is. */
export function fileSize(bytes: number): string {
  if (bytes < 999_500) return `${Math.max(1, Math.round(bytes / 1000))} KB`;
  const mb = bytes / 1e6;
  return `${mb < 99.95 ? Number(mb.toFixed(1)) : Math.round(mb)} MB`;
}

/** What has become of a file, where that is all there is to say. A newer server may know more of them than this page. */
const LINES = new Map<UploadStatus, string>([
  ['question', 'We have a question about this one'],
  ['review', "We're taking a closer look at this one"],
  ['done', 'In the gallery'],
  ['removed', 'No longer in the gallery'],
]);
const FAILURES = new Map([
  ['locked', 'This file needs a password. Upload a copy without one.'],
  ['broken', "We couldn't open this file. Check that it opens on your computer, then upload it again."],
  ['too_many_pages', 'This file has more than 400 pages. Upload it in parts.'],
]);
const REFUSALS = new Map([
  ['exam', " Exams, quizzes, homework and answers can't go in the gallery."],
  ['personal', " It shows students' personal information."],
  ['unrelated', " It doesn't look like a syllabus or slides."],
  ['explicit', " It has images that can't go in the gallery."],
  ['taken_down', " This document was taken down and can't be added again."],
]);
/** What an old format is saved as, so that less work is left to the server. A PDF needs none. */
const LIGHTER: Partial<Record<OwnUpload['format'], string>> = {
  ppt: 'Save it as PPTX or PDF', doc: 'Save it as DOCX or PDF', pptx: 'Save it as a PDF', docx: 'Save it as a PDF',
};

export function uploadLine({ status, reason = '', format }: Pick<OwnUpload, 'status' | 'reason' | 'format'>): string {
  if (status === 'refused') return `Not added.${REFUSALS.get(reason) ?? ''}`;
  if (status !== 'failed') return LINES.get(status) ?? "We're getting it ready";
  if (reason !== 'too_heavy' && reason !== 'too_slow') return FAILURES.get(reason) ?? SOMETHING_WRONG;
  const lighter = LIGHTER[format];
  return `This file was too big to convert. ${lighter ? `${lighter} and try again` : 'Upload it in parts'}.`;
}

export const thanksLine = ({ course, quarter, kind }: Pick<OwnUpload, 'course' | 'quarter' | 'kind'>): string =>
  `Thanks! The ${course} ${kind} for ${quarterLabel(quarter)} ${kind === 'slides' ? 'are' : 'is'} in the gallery.`;
