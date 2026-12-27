import { describe, expect, test } from 'vitest';
import type { GalleryPlacement } from '@triton/shared';
import { createUser } from '../auth/users';
import { testDeps } from '../test-helpers';
import { addInstructors, getFile, insertFile, listCourse, listCourses, setPlacement, setState, type GalleryState } from './store';

const at = (day: string) => new Date(`${day}T12:00:00.000Z`);

function setup() {
  const { db } = testDeps();
  const uploaderId = createUser(db, { email: 'up@ucsd.edu', verified: true }, at('2026-01-01')).id;
  const add = (over: Partial<GalleryPlacement> = {}, day = '2026-01-15', state: 'shown' | 'held' = 'shown') => {
    const id = insertFile(
      db,
      { course: 'MATH 20D', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], title: null, ...over, ext: 'pdf', bytes: 10, uploaderId },
      at(day),
    );
    expect(setState(db, id, ['uploading'], state, { pages: 3 }, at(day))).toBe(true);
    return id;
  };
  return { db, uploaderId, add };
}

describe('a file row', () => {
  test('starts as uploading, with its instructors in order', () => {
    const { db, uploaderId } = setup();
    const id = insertFile(
      db,
      { course: 'MATH 20D', quarter: 'WI26', kind: 'slides', instructors: ['Zed Young', 'Jane Q Doe'], title: 'Lecture 1', ext: 'pptx', bytes: 99, uploaderId },
      at('2026-01-15'),
    );
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(getFile(db, id)).toEqual({
      id, kind: 'slides', course: 'MATH 20D', quarter: 'WI26', title: 'Lecture 1',
      state: 'uploading', reason: null, question: null, confirmed: 0, merged_into: null,
      ext: 'pptx', bytes: 99, pages: null, sizes: null, shown_at: null, doc_modified_at: null, uploader_id: uploaderId,
      state_at: '2026-01-15T12:00:00.000Z', created_at: '2026-01-15T12:00:00.000Z', updated_at: '2026-01-15T12:00:00.000Z',
      instructors: [{ key: 'zed young', name: 'Zed Young' }, { key: 'jane doe', name: 'Jane Q Doe' }],
    });
    expect(getFile(db, 'nothing')).toBeNull();
  });

  test('keeps when it first got into the gallery, whatever happens to it later', () => {
    const { db, uploaderId } = setup();
    const labels = { course: 'MATH 20D', quarter: 'WI26', kind: 'syllabus' as const, instructors: ['Jane Doe'], title: null };
    const id = insertFile(db, { ...labels, ext: 'pdf', bytes: 10, uploaderId }, at('2026-01-15'));
    const moveTo = (from: GalleryState, to: GalleryState, day: number) =>
      expect(setState(db, id, [from], to, {}, new Date(`2026-02-0${day}T00:00:00.000Z`))).toBe(true);
    moveTo('uploading', 'checking', 1);
    expect(getFile(db, id)!.shown_at).toBeNull();
    moveTo('checking', 'shown', 2);
    moveTo('shown', 'hidden', 3);
    moveTo('hidden', 'shown', 4);
    moveTo('shown', 'merged', 5);
    expect(getFile(db, id)!.shown_at).toBe('2026-02-02T00:00:00.000Z');
  });

  test('keeps when its state last changed, whatever else is written meanwhile', () => {
    const { db, add } = setup();
    const id = add({}, '2026-01-15');
    const since = () => getFile(db, id)!.state_at!.slice(0, 10);
    setState(db, id, ['shown'], 'hidden', {}, at('2026-01-16'));
    expect(since()).toBe('2026-01-16');
    setPlacement(db, id, { course: 'CSE 12', quarter: 'FA25', kind: 'slides', instructors: ['Leo Porter'], title: 'Week 1' }, at('2026-01-17'));
    setState(db, id, ['hidden'], 'hidden', { title: 'Week 2' }, at('2026-01-18'));
    expect(getFile(db, id)).toMatchObject({ title: 'Week 2', updated_at: '2026-01-18T12:00:00.000Z' });
    expect(since()).toBe('2026-01-16');
    setState(db, id, ['hidden'], 'shown', {}, at('2026-01-19'));
    expect(since()).toBe('2026-01-19');
  });

  test('one person named twice is filed once', () => {
    const { db, add } = setup();
    const id = add({ instructors: ['Jane Doe', 'Jane Q. Doe'] });
    expect(getFile(db, id)!.instructors).toEqual([{ key: 'jane doe', name: 'Jane Doe' }]);
  });

  test('a file without an instructor is refused, and nothing of it is written', () => {
    const { db, add } = setup();
    expect(() => add({ instructors: [] })).toThrow('instructor');
    expect(db.prepare('SELECT COUNT(*) AS n FROM gallery_files').get()).toEqual({ n: 0 });
    const id = add();
    const before = getFile(db, id);
    expect(() => setPlacement(db, id, { course: 'CSE 12', quarter: 'FA25', kind: 'slides', instructors: [], title: 'x' }, at('2026-02-01'))).toThrow('instructor');
    expect(getFile(db, id)).toEqual(before);
  });

  test('addInstructors appends whoever is new, up to four', () => {
    const { db, add } = setup();
    const id = add({ instructors: ['Jane Doe', 'Zed Young'] });
    addInstructors(db, id, [{ key: 'jane doe', name: 'JANE DOE' }, { key: 'amy adams', name: 'Amy Adams' }]);
    addInstructors(db, id, []);
    addInstructors(db, id, [{ key: 'amy adams', name: 'Amy Adams' }, { key: 'leo porter', name: 'Leo Porter' }, { key: 'too many', name: 'Too Many' }]);
    expect(getFile(db, id)!.instructors.map((i) => i.name)).toEqual(['Jane Doe', 'Zed Young', 'Amy Adams', 'Leo Porter']);
  });

  test('setState moves only from the states given, and writes what it was handed', () => {
    const { db, add } = setup();
    const id = add({}, '2026-01-15', 'held');
    expect(setState(db, id, ['shown', 'hidden'], 'blocked', { reason: 'no' }, at('2026-02-01'))).toBe(false);
    expect(getFile(db, id)).toMatchObject({ state: 'held', reason: null, updated_at: '2026-01-15T12:00:00.000Z' });
    const set = { title: 'Week 1', reason: 'why', question: 'which?', merged_into: 'other', pages: 5, doc_modified_at: '2025-12-01' };
    expect(setState(db, id, ['held'], 'asking', set, at('2026-02-01'))).toBe(true);
    expect(getFile(db, id)).toMatchObject({ state: 'asking', ...set, updated_at: '2026-02-01T12:00:00.000Z' });
    // Left alone when not given, cleared when given as null.
    expect(setState(db, id, ['asking'], 'shown', { reason: null }, at('2026-02-02'))).toBe(true);
    expect(getFile(db, id)).toMatchObject({ reason: null, question: 'which?', pages: 5 });
  });

  test('setPlacement replaces the labels, confirms them and drops the question', () => {
    const { db, add } = setup();
    const id = add();
    setState(db, id, ['shown'], 'asking', { question: 'which?' }, at('2026-01-16'));
    setPlacement(db, id, { course: 'CSE 12', quarter: 'FA25', kind: 'slides', instructors: ['Leo Porter'], title: 'Week 1' }, at('2026-02-01'));
    expect(getFile(db, id)).toMatchObject({
      course: 'CSE 12', quarter: 'FA25', kind: 'slides', title: 'Week 1', state: 'asking',
      confirmed: 1, question: null, updated_at: '2026-02-01T12:00:00.000Z',
      instructors: [{ key: 'leo porter', name: 'Leo Porter' }],
    });
  });
});

/** Of files of one kind that came one after the other: as many as make it unlikely that their random ids are in that order. */
const DAYS = ['2026-01-11', '2026-01-12', '2026-01-13', '2026-01-14', '2026-01-15', '2026-01-16'];

describe('listings', () => {
  test('only shown files are listed or counted', () => {
    const { db, add } = setup();
    add({ course: 'CSE 12' }, '2026-01-15', 'held');
    expect(listCourses(db)).toEqual([]);
    expect(listCourse(db, 'CSE 12')).toEqual({ course: 'CSE 12', quarters: [] });
    const id = add();
    add({ kind: 'slides', quarter: 'FA25', title: 'a' }, '2026-01-15', 'held');
    expect(listCourses(db)).toEqual([{ course: 'MATH 20D', syllabi: 1, slides: 0, quarters: ['WI26'] }]);
    expect(listCourse(db, 'MATH 20D').quarters.map((q) => q.quarter)).toEqual(['WI26']);
    setState(db, id, ['shown'], 'hidden', {}, at('2026-01-16'));
    expect(listCourses(db)).toEqual([]);
  });

  test('courses in natural order, quarters newest first', () => {
    const { db, add } = setup();
    add({ course: 'MATH 10A', quarter: 'FA25' });
    add({ course: 'MATH 9', quarter: 'WI25' });
    add({ course: 'MATH 10A', quarter: 'WI26' });
    add({ course: 'MATH 10A', quarter: 'S225', kind: 'slides' });
    add({ course: 'MATH 10A', quarter: 'S225' });
    expect(listCourses(db)).toEqual([
      { course: 'MATH 9', syllabi: 1, slides: 0, quarters: ['WI25'] },
      { course: 'MATH 10A', syllabi: 3, slides: 1, quarters: ['WI26', 'FA25', 'S225'] },
    ]);
    expect(listCourse(db, 'MATH 10A').quarters.map((q) => q.quarter)).toEqual(['WI26', 'FA25', 'S225']);
  });

  test('a file with two instructors appears under both, and instructors are sorted by name', () => {
    const { db, add } = setup();
    const id = add({ instructors: ['Zed Young', 'Amy Adams'] });
    const [quarter] = listCourse(db, 'MATH 20D').quarters;
    expect(quarter!.instructors.map((i) => [i.name, i.syllabi.map((f) => f.id), i.slides])).toEqual([
      ['Amy Adams', [id], []],
      ['Zed Young', [id], []],
    ]);
    expect(listCourses(db)[0]).toMatchObject({ syllabi: 1 });
  });

  test('one person is one group, in the spelling that was there first: a new file changes no name', () => {
    const { db, add } = setup();
    add({ instructors: ['jane doe'] }, '2026-01-20');
    add({ instructors: ['Jane Q. Doe'] }, '2026-01-10');
    add({ instructors: ['Jane Doe'], quarter: 'FA25' }, '2026-01-12');
    const names = listCourse(db, 'MATH 20D').quarters.map((q) => q.instructors.map((i) => [i.name, i.syllabi.length]));
    expect(names).toEqual([[['Jane Q. Doe', 2]], [['Jane Q. Doe', 1]]]);
  });

  test('slides in natural title order, those of one title by their ids; a file has an id, a title and its pages', () => {
    const { db, add } = setup();
    for (const title of ['Lecture 10', 'Lecture 2', 'lecture 1']) add({ kind: 'slides', title });
    const same = DAYS.map((day) => add({ kind: 'slides', title: 'Lecture 3' }, day));
    const syllabus = add();
    const [instructor] = listCourse(db, 'MATH 20D').quarters[0]!.instructors;
    expect(instructor!.slides.map((f) => f.title)).toEqual(['lecture 1', 'Lecture 2', ...same.map(() => 'Lecture 3'), 'Lecture 10']);
    expect(instructor!.slides.slice(2, -1).map((f) => f.id)).toEqual([...same].sort());
    expect(instructor!.syllabi).toEqual([{ id: syllabus, title: null, pages: 3 }]);
    for (const item of instructor!.slides) expect(Object.keys(item)).toEqual(['id', 'title', 'pages']);
  });

  test('several syllabi of one instructor in a quarter have numbers, by their ids and not by their age', () => {
    const { db, add } = setup();
    const several = DAYS.map((day) => add({}, day));
    add({}, '2026-01-10', 'held');
    add({ quarter: 'FA25' });
    add({ instructors: ['Leo Porter'] });
    const shelves = listCourse(db, 'MATH 20D').quarters.flatMap((q) => q.instructors.map((i) => i.syllabi.map((f) => [f.id, f.number])));
    expect(shelves[0]).toEqual([...several].sort().map((id, i) => [id, i + 1]));
    expect(shelves.slice(1).flat().map(([, number]) => number)).toEqual([undefined, undefined]);
  });

  test('one of two instructors has one number, and nobody has the same number twice', () => {
    const { db, add } = setup();
    for (const day of DAYS) {
      add({ instructors: ['Amy Adams'] }, day);
      add({ instructors: ['Amy Adams', 'Zed Young'] }, day);
      add({ instructors: ['Zed Young'] }, day);
    }
    const shelves = listCourse(db, 'MATH 20D').quarters[0]!.instructors.map((i) => i.syllabi);
    const numbers = new Map(shelves.flat().map((f) => [f.id, f.number]));
    for (const shelf of shelves) {
      expect(shelf).toHaveLength(12);
      expect(shelf.map((f) => f.number)).toEqual(shelf.map((f) => numbers.get(f.id)));
      expect(shelf.every((f, i) => f.number! > (shelf[i - 1]?.number ?? 0))).toBe(true);
    }
  });
});
