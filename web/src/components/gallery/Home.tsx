/** The front page, and what is said where there is nothing yet. Words over the scenery stand on a card, never on the picture. */
import type { ReactNode } from 'react';
import { GALLERY_NAME } from '../../lib/brand';
import type { Failed } from '../../lib/gallery/answers';
import { failedText, noFilesYet } from '../../lib/gallery/copy';
import { useCourses } from '../../lib/gallery/course-search';
import { GalleryLink, PageHeading, useTitle } from '../../lib/gallery/nav';
import { Message } from '../Field';
import { ChevronLeft, Upload } from './icons';
import { SceneStrip } from './Scene';
import { useSession } from './session';

/** Under "Nothing for CSE 130 yet". */
export const SHARE_IT = "If you've taken it, its syllabus would help the next person.";
/** While there is no file at all. */
export const FIRST_DAY =
  "Soon this page will show syllabi and lecture slides from past quarters. It's brand new, so the first one could be yours.";

/** `ready`: false where it stands in for a page that may still come (`PageHeading`). */
export function Card({ title, ready, children }: { title: string; ready?: boolean; children: ReactNode }) {
  return (
    <section className="gal-hello">
      <PageHeading ready={ready} className="gal-title">{title}</PageHeading>
      {children}
    </section>
  );
}

/** Opens the upload with the course filled in. null: any. */
export function UploadFor({ course }: { course: string | null }): JSX.Element {
  return (
    <GalleryLink to={{ page: 'upload', course }} className="btn">
      <Upload size={15} /> {course ? `Upload for ${course}` : 'Upload a syllabus or slides'}
    </GalleryLink>
  );
}

/** What the gallery is, beside the list of courses. */
export function Home(): JSX.Element | null {
  useTitle(null);
  const { access } = useSession();
  const { value, waiting } = useCourses();
  if (waiting) return null; // what it says depends on whether there are any
  return (
    <Card title="See a course before you pick it">
      {value && !value.courses.length ? (
        <>
          <p className="gal-lede">{FIRST_DAY}</p>
          <UploadFor course={null} />
        </>
      ) : (
        <>
          <p className="gal-lede">
            Syllabi and lecture slides from past quarters, shared by students. See how a course is graded and what its lectures look
            like, then decide.
          </p>
          {!access && <p className="gal-lede">Anyone can look through the list. Opening a file takes a UCSD account.</p>}
        </>
      )}
    </Card>
  );
}

/** The page of a course nobody has added anything for. */
export function NothingYet({ course }: { course: string }): JSX.Element {
  return (
    <Card title={noFilesYet(course)}>
      <p className="gal-lede">{SHARE_IT}</p>
      <UploadFor course={course} />
    </Card>
  );
}

/** In the place of what could not be had: why, and another try. `what`: a sentence that says what it is, where the place does not. */
export function Away({ what, failed, again }: { what?: string; failed: Failed; again: () => void }): JSX.Element {
  return (
    <>
      <Message tone="error">{what && `${what} `}{failedText(failed)}</Message>
      <button type="button" className="btn gal-again" onClick={again}>Try again</button>
    </>
  );
}

/** Where there is no room for the list beside the page, the way back to it. */
export function AllCourses(): JSX.Element {
  return <GalleryLink to={{ page: 'home' }} className="gal-back"><ChevronLeft size={15} /> All courses</GalleryLink>;
}

/** The head of a phone's front page, over the list. `ready`: the list is there, and with it all that one may come back to. */
export function Intro({ ready }: { ready: boolean }): JSX.Element {
  useTitle(null);
  return (
    <header className="gal-intro">
      <PageHeading ready={ready} className="gal-title">{GALLERY_NAME}</PageHeading>
      <p className="gal-intro__text">See how a course is graded and what its lectures look like before you pick it.</p>
      <SceneStrip />
    </header>
  );
}
