/**
 * The courses that have files, by subject, and the search over them. It stands beside a course and an open file, and is a
 * phone's first page. Nowhere does it say how much there is of anything.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { failedText, noFilesYet } from '../../lib/gallery/copy';
import { bySubject, matches, nothingFor, SEARCH_MAX, useCourses, type CourseSummary } from '../../lib/gallery/course-search';
import { GalleryLink } from '../../lib/gallery/nav';
import { inTab, keepInTab } from '../../lib/gallery/tab';
import { readJson, writeJson } from '../../lib/storage';
import { Message } from '../Field';
import { Search } from '../icons';
import { Fold } from './Fold';
import { FIRST_DAY, Intro, SHARE_IT, UploadFor } from './Home';

/** Up to so many courses all subjects are open. With more, only the one of the course on screen is. */
export const OPEN_ALL_UP_TO = 30;

/** The subjects somebody has opened (true) or closed here by hand. */
type Folds = Record<string, boolean>;
const FOLDS_KEY = 'triton-planner:gallery-folds:v1';
const isFolds = (v: unknown): v is Folds =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && Object.values(v).every((open) => typeof open === 'boolean');

export function CourseList({ courses, current, none = <p className="gal-none">No courses yet.</p> }: {
  courses: CourseSummary[];
  current: string | null;
  /** What stands there while there are none. */
  none?: ReactNode;
}): JSX.Element {
  const [typed, setTyped] = useState(() => inTab().search);
  const [folds, setFolds] = useState<Folds>(() => readJson(FOLDS_KEY, isFolds) ?? {});
  /** Closed among what a search has found: for as long as that is on screen. */
  const [shut, setShut] = useState<string[]>([]);
  const head = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const subjects = useMemo(() => bySubject(courses.map((c) => c.course)), [courses]);
  const newest = useMemo(() => new Map(courses.map((c) => [c.course, c.quarters[0] ?? null])), [courses]);
  const searching = typed.trim() !== '';
  const found = useMemo(() => {
    if (!searching) return subjects;
    const hit = matches(typed);
    return subjects.map(({ code, courses }) => ({ code, courses: courses.filter(hit) })).filter((s) => s.courses.length);
  }, [subjects, searching, typed]);
  const nothing = searching && !found.length ? nothingFor(typed) : null;

  const isOpen = (code: string) =>
    searching ? !shut.includes(code) : folds[code] ?? (courses.length <= OPEN_ALL_UP_TO || !!current?.startsWith(`${code} `));
  function toggle(code: string) {
    if (searching) {
      setShut(isOpen(code) ? [...shut, code] : shut.filter((c) => c !== code));
      return;
    }
    const next = { ...folds, [code]: !isOpen(code) };
    for (const kept of Object.keys(next)) if (!subjects.some((s) => s.code === kept)) delete next[kept];
    setFolds(next);
    writeJson(FOLDS_KEY, next);
  }

  function search(text: string) {
    setTyped(text);
    setShut([]);
    keepInTab({ search: text });
  }
  // Other hits are seen from the first one on.
  const last = useRef(typed);
  useEffect(() => {
    if (last.current === typed) return;
    last.current = typed;
    list.current!.scrollTop = 0;
    // On a phone the list scrolls together with what is above it. That goes too where it leaves the hits no room, which is
    // when the keyboard is up.
    const { top } = list.current!.getBoundingClientRect();
    const seen = window.visualViewport?.height ?? window.innerHeight;
    if (top < head.current!.getBoundingClientRect().bottom || top > seen / 2) list.current!.scrollIntoView({ block: 'start' });
  }, [typed]);
  // The course on screen is in sight, unless its subject is closed.
  useEffect(() => {
    if (!searching) list.current!.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [current, searching]);

  return (
    <>
      <div ref={head} className="rail__head">
        <div className="search">
          <span className="search__icon"><Search size={15} /></span>
          <input
            className="search__input"
            type="search"
            placeholder="Search courses"
            aria-label="Search courses"
            autoComplete="off"
            spellCheck={false}
            maxLength={SEARCH_MAX}
            value={typed}
            onChange={(e) => search(e.target.value)}
          />
        </div>
      </div>
      <div ref={list} className="rail__scroll" data-searching={searching || undefined}>
        {found.map(({ code, courses }) => (
          <Fold key={code} name={code} open={isOpen(code)} onToggle={() => toggle(code)}>
            <ul className="gal-list" aria-label={code}>
              {courses.map((course) => (
                <li key={course}>
                  <GalleryLink
                    to={{ page: 'course', course, quarter: newest.get(course) ?? null }}
                    className="gal-row"
                    aria-current={course === current ? 'page' : undefined}
                  >
                    {course}
                  </GalleryLink>
                </li>
              ))}
            </ul>
          </Fold>
        ))}
        {/* Always there: a screen reader reads out what changes in it, not what comes together with it. */}
        <div role="status">
          {nothing && ('course' in nothing ? (
            <p className="gal-nothing">{noFilesYet(nothing.course)}</p>
          ) : (
            <p className="gal-none">No course matches "{nothing.words}". Search by course code, like MATH 20D.</p>
          ))}
        </div>
        {nothing && 'course' in nothing && <Share text={SHARE_IT} course={nothing.course} />}
        {!searching && !found.length && none}
      </div>
    </>
  );
}

/** Under the words that there is nothing: what one could do about it. */
const Share = ({ text, course }: { text: string; course: string | null }) => (
  <div className="gal-share">
    <p>{text}</p>
    <UploadFor course={course} />
  </div>
);

const FirstDay = () => (
  <>
    <p className="gal-nothing">No courses yet</p>
    <Share text={FIRST_DAY} course={null} />
  </>
);

/**
 * The list at the left of a page, or a page of its own. While that is a phone's it stays, unseen, behind the course that
 * was opened from it, and is as it was when one comes back.
 */
export function CourseRail({ current, place }: {
  current: string | null;
  place: 'beside' | 'page' | 'behind';
}): JSX.Element {
  const { value, failed, again, waiting } = useCourses();
  return (
    <div
      className={`rail gal-rail${place === 'behind' ? ' rail--hidden' : ''}`}
      role={place === 'page' ? 'main' : 'navigation'}
      aria-label="Courses"
    >
      {place === 'page' && <Intro ready={!waiting} />}
      {value ? (
        <CourseList
          courses={value.courses}
          current={current}
          none={place === 'page' ? <FirstDay /> : undefined}
        />
      ) : failed && (
        <div className="gal-away">
          <Message tone="error">{failedText(failed)}</Message>
          <button type="button" className="btn" onClick={again}>Try again</button>
        </div>
      )}
    </div>
  );
}
