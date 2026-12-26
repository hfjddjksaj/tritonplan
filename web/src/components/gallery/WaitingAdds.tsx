/**
 * A course that somebody adds at TSS while the gallery is open. To the extension this is a planner tab like any other, so
 * the click can end here. It is stored for the planner before anything else (`deferPlanAdds`). Then the page leads there;
 * or, where that would interrupt something, says where the course is and stays until they go themselves.
 */
import { useEffect, useRef, useState } from 'react';
import { normalizeCourse } from '@triton/shared';
import { deferPlanAdds } from '../../lib/bridge';
import { isPlainClick } from '../../lib/gallery/nav';
import { nav } from '../../lib/nav';
import type { createDesk } from './session';

/** The codes by the id, written as in all of the gallery: another section of a course is no second course. */
type Courses = ReadonlyMap<string, string>;
const NONE: Courses = new Map();

/** Adds come one by one, and the page still stands for a moment after it has been told to go. */
const GOING_MS = 5000;

/** For GalleryApp, from its start: what came before that, or comes before it is known who this is, leads away at once. */
export function useWaitingAdds({ queue, isHalfDone }: Pick<ReturnType<typeof createDesk>, 'queue' | 'isHalfDone'>) {
  const [courses, setCourses] = useState(NONE);
  /** The browser would not store one of them: only a planner that opens in this very page is sure to get it. */
  const here = useRef(false);
  useEffect(() => {
    let going = false;
    deferPlanAdds(({ payload: { course } }, stored) => {
      here.current ||= !stored;
      // Asked now and not again: nobody is led away later, when an upload ends. The browser's "Leave site?" goes by
      // `busy` too, so it never comes up here. Whoever has a dialog open is in the middle of something.
      if (here.current || queue.busy() || isHalfDone() || document.querySelector('[aria-modal]')) {
        setCourses((was) => new Map(was).set(course.id, normalizeCourse(course.courseCode) ?? course.courseCode));
      } else if (!going) {
        going = true;
        setTimeout(() => { going = false; }, GOING_MS); // somebody may have stopped the browser
        nav.assign('/');
      }
    });
  }, [queue, isHalfDone]);
  return { courses, here: here.current, onOpened: () => setCourses(NONE) };
}

/** Under the top bar, where the planner says such things too. `onHere`: the planner is to open in this page. */
export function WaitingAdds({ courses, here, onOpened, onHere }: ReturnType<typeof useWaitingAdds> & { onHere: () => void }) {
  const opened = () => {
    onOpened();
    document.querySelector('h1')?.focus({ preventScroll: true }); // the link that has the focus is about to go
  };
  const [code] = courses.values();
  return (
    // Always there: what comes together with its words is not read out.
    <div role="status">
      {courses.size > 0 && (
        <div className="received received--active">
          <span className="received__text">
            <b className="mono">{courses.size === 1 ? code : courses.size}</b>
            {courses.size === 1 ? ' is' : ' courses are'} waiting in your planner.
          </span>
          <span className="received__spacer" />
          <a
            className="btn btn--sm btn--primary"
            href="/"
            {...(here
              ? {
                  onClick: (e) => {
                    if (!isPlainClick(e)) return;
                    e.preventDefault();
                    onHere();
                  },
                }
              : {
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  onClick: opened,
                  onAuxClick: (e) => { if (e.button === 1) opened(); },
                })}
          >
            Open planner
          </a>
        </div>
      )}
    </div>
  );
}
