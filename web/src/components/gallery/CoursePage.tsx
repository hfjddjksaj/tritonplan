/** A course, one quarter at a time: who taught it, and what there is of each of them. */
import { useEffect, useMemo } from 'react';
import { pageTitle } from '../../lib/gallery/copy';
import { useCourses } from '../../lib/gallery/course-search';
import { useListing, type InstructorFiles, type ListedFile } from '../../lib/gallery/listing';
import { GalleryLink, go, useTitle } from '../../lib/gallery/nav';
import type { GalleryRoute } from '../../lib/gallery/routes';
import { Album } from './Album';
import { AllCourses, Away, NothingYet } from './Home';
import { Page, Slide } from './icons';
import { useSceneryOf } from './Scene';

export function CoursePage({ route, phone }: { route: Extract<GalleryRoute, { page: 'course' }>; phone: boolean }): JSX.Element {
  const { course } = route;
  const { value, failed, again } = useListing(course, route.quarter);
  const list = useCourses().value;
  const nothing = failed?.status === 404;

  // The list of courses knows the quarters too, and is there already when one comes from it.
  const quarters = useMemo(
    () => value?.quarters.map((q) => q.quarter) ?? list?.courses.find((c) => c.course === course)?.quarters ?? [],
    [value, list, course],
  );
  const there = route.quarter !== null && quarters.includes(route.quarter);
  // But only the course's own answer sends one elsewhere: the list may be older.
  const newest = value && !there ? quarters[0]! : null;
  const quarter = there ? route.quarter : newest;
  useEffect(() => {
    if (newest) go({ page: 'course', course, quarter: newest }, 'replace');
  }, [course, newest]);

  useSceneryOf(nothing ? null : undefined);
  useTitle(quarter && !nothing ? pageTitle({ ...route, quarter }) : course);

  const instructors = value?.quarters.find((q) => q.quarter === quarter)?.instructors;
  const away = value ? null : failed;
  return (
    <>
      {phone && <AllCourses />}
      {nothing ? (
        <NothingYet course={course} />
      ) : (
        <>
          {(quarter || away) && <Album course={course} quarter={quarter} quarters={quarters} ready={!!(value || away)} />}
          {away && <div className="gal-card"><Away failed={away} again={again} /></div>}
          {instructors && (
            <ul className="gal-list gal-people">
              {instructors.map((person) => <Person key={person.name} {...person} />)}
            </ul>
          )}
        </>
      )}
    </>
  );
}

function Person({ name, syllabi, slides }: InstructorFiles) {
  return (
    <li className="gal-card">
      <h2 className="gal-person__name">{name}</h2>
      <div className="gal-person__files">
        <Pile kind="syllabus" files={syllabi} />
        <Pile kind="slides" files={slides} />
      </div>
    </li>
  );
}

/** All of one kind, in its own shape: a syllabus stands, slides lie, and several lie on each other. It opens the first. */
function Pile({ kind, files }: { kind: 'syllabus' | 'slides'; files: ListedFile[] }) {
  const [first] = files;
  if (!first) return null;
  const [name, more] = kind === 'syllabus' ? ['Syllabus', ` ${first.number}, one of ${files.length}`] : ['Slides', `, ${files.length} decks`];
  const several = files.length > 1;
  return (
    <GalleryLink to={{ page: 'file', id: first.id }} className={`gal-pile gal-pile--${kind}`} data-pile={several || undefined}>
      {kind === 'syllabus' ? <Page size={22} strokeWidth={1.7} /> : <Slide size={24} strokeWidth={1.7} />}
      {/* How many there are is seen, not read, where it can be seen. */}
      <span>{name}{several && <span className="sr-only">{more}</span>}</span>
    </GalleryLink>
  );
}
