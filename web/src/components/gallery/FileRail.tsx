/** What stands beside an open file: the other quarters, instructors and files of its course. */
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { courseSlug, quarterLabel, type GalleryKind } from '@triton/shared';
import { pluralize } from '../../lib/format';
import { useAnswer } from '../../lib/gallery/answers';
import { fileName } from '../../lib/gallery/copy';
import type { CourseListing, InstructorFiles, ListedFile } from '../../lib/gallery/listing';
import { GalleryLink } from '../../lib/gallery/nav';
import { DECKS, instructorKey, railPlan } from '../../lib/gallery/rail-plan';
import { Fold } from './Fold';
import { AllCourses, Away } from './Home';
import { Page, Slide } from './icons';

interface Open {
  /** The open file. */
  id: string;
  /** Its quarter, once it is known. */
  quarter: string | null;
}

export const FileRail = memo(function FileRail({ course, ...file }: { course: string | null } & Open): JSX.Element {
  return (
    <div className="rail gal-rail" role="navigation" aria-label={course ? `Files of ${course}` : 'Files'}>
      <div className="rail__head">
        <AllCourses />
        {course && <h2 className="gal-rail__title">{course}</h2>}
      </div>
      {course && <Outline key={course} course={course} {...file} />}
    </div>
  );
});

function Outline({ course, id, quarter }: { course: string } & Open) {
  // Not `useListing`: that takes a listing without the quarter off the screen, and the owner may read a file of one that has
  // nothing in the gallery yet.
  const { value, failed, again } = useAnswer<CourseListing>(`/courses/${courseSlug(course)}`);
  const quarters = value?.quarters ?? [];
  /** Quarters that have been opened (true) or closed. Those that are not in it are closed. */
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  /** The instructors all of whose decks are listed. */
  const [whole, setWhole] = useState<string[]>([]);

  const box = useRef<HTMLDivElement>(null);
  const listed = value !== null;
  /** How high the list may be before it scrolls, and the most that it was laid out for. */
  const [room, setRoom] = useState(0);
  const [planned, setPlanned] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setRoom(el.clientHeight - parseFloat(getComputedStyle(el).paddingBottom || '0'));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [listed]);
  // In more room more opens. Nothing folds up by itself, and what somebody has closed stays closed.
  if (value && room > planned) {
    setPlanned(room);
    const plan = railPlan(quarters, { id, quarter }, room);
    setFolds((now) => ({ ...Object.fromEntries(plan.open.map((q) => [q, true])), ...now }));
    setWhole((now) => [...now, ...plan.whole]);
  }

  // Where the open file is, is open: from now on, or it would all fold up when the next one is opened from there.
  const [opened, setOpened] = useState<string | null>(null);
  if (value && quarter && opened !== id) {
    setOpened(id);
    setFolds((now) => ({ ...now, [quarter]: true }));
    const people = quarters.find((q) => q.quarter === quarter)?.instructors ?? [];
    const further = people.filter((p) => p.slides.findIndex((f) => f.id === id) >= DECKS);
    setWhole((now) => [...now, ...further.map((p) => instructorKey(quarter, p))]);
  }
  useEffect(() => {
    box.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [id, listed]);

  if (!value) return failed && failed.status !== 404 ? <div className="gal-away"><Away failed={failed} again={again} /></div> : null;
  return (
    <div ref={box} className="rail__scroll">
      {quarters.map(({ quarter: code, instructors }) => {
        const open = folds[code] ?? false;
        return (
          <Fold key={code} name={quarterLabel(code)} open={open} onToggle={() => setFolds({ ...folds, [code]: !open })}>
            <div>
              {instructors.map((person) => {
                const key = instructorKey(code, person);
                return <Person key={key} {...person} id={id} whole={whole.includes(key)} onWhole={() => setWhole([...whole, key])} />;
              })}
            </div>
          </Fold>
        );
      })}
    </div>
  );
}

function Person({ name, syllabi, slides, id, whole, onWhole }: InstructorFiles & { id: string; whole: boolean; onWhole: () => void }) {
  const decks = whole ? slides : slides.slice(0, DECKS);
  const list = useRef<HTMLUListElement>(null);
  const pressed = useRef(false);
  // The button is gone: the focus goes on to the first of those that have come.
  useLayoutEffect(() => {
    if (pressed.current && whole) list.current!.querySelectorAll('a')[syllabi.length + DECKS]?.focus();
    pressed.current = false;
  }, [whole, syllabi.length]);
  const row = (kind: GalleryKind, file: ListedFile) => (
    <li key={file.id}>
      <GalleryLink to={{ page: 'file', id: file.id }} className={`gal-file gal-file--${kind}`} aria-current={file.id === id ? 'page' : undefined}>
        <span className="gal-file__icon">{kind === 'syllabus' ? <Page size={16} /> : <Slide size={17} />}</span>
        <span className="gal-file__name">{fileName({ kind, ...file })}</span>
        <span className="gal-file__pages">{file.pages} {pluralize(file.pages, 'page')}</span>
      </GalleryLink>
    </li>
  );
  return (
    <section className="gal-outline">
      <h3 className="gal-outline__who">{name}</h3>
      <ul ref={list} className="gal-list">
        {syllabi.map((f) => row('syllabus', f))}
        {decks.map((f) => row('slides', f))}
      </ul>
      {decks.length < slides.length && (
        <button type="button" className="tlink gal-more" onClick={() => { pressed.current = true; onWhole(); }}>
          Show all {slides.length} slide decks
        </button>
      )}
    </section>
  );
}
