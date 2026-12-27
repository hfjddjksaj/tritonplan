import { expect, it } from 'vitest';
import type { InstructorFiles } from './listing';
import { railPlan } from './rail-plan';

const files = (of: string, n: number) => Array.from({ length: n }, (_, i) => ({ id: `${of}${i + 1}`, title: `Lecture ${i + 1}`, pages: 30 }));
const person = (of: string, decks: number): InstructorFiles => ({ name: of, syllabi: [{ id: `${of}-s`, title: null, pages: 5 }], slides: files(of, decks) });
const quarter = (code: string, ...people: InstructorFiles[]) => ({ quarter: code, instructors: people });

const COURSE = [quarter('FA26', person('Ana', 9), person('Ben', 7)), quarter('SP26', person('Cy', 8)), quarter('WI26', person('Di', 1))];
const at = (id: string, code: string | null) => ({ id, quarter: code });
/** Of each quarter: 9 decks and 7, 8, 1, with their syllabi, names and gaps. */
const ALL = 3 * 34 + (8 + 27 + 10 * 34 + 8 + 27 + 8 * 34) + (8 + 27 + 9 * 34) + (8 + 27 + 2 * 34);

it('where all of it fits, all of it is open', () => {
  expect(railPlan(COURSE, at('Ana1', 'FA26'), ALL)).toEqual({ open: ['FA26', 'SP26', 'WI26'], whole: ['FA26 Ana', 'FA26 Ben', 'SP26 Cy'] });
});

it('a little less, and the decks after the fifth of an older quarter are behind "Show all"', () => {
  expect(railPlan(COURSE, at('Ana1', 'FA26'), ALL - 1)).toEqual({ open: ['FA26', 'SP26', 'WI26'], whole: ['FA26 Ana', 'FA26 Ben'] });
});

it('less still: older quarters fold, never one that is newer than an open one', () => {
  expect(railPlan(COURSE, at('Ana1', 'FA26'), 900).open).toEqual(['FA26']);
  expect(railPlan(COURSE, at('Di1', 'WI26'), 740).open).toEqual(['WI26', 'FA26']);
});

it('in the quarter of the open file its own instructor comes first', () => {
  const room = 3 * 34 + 8 + 27 + 6 * 34 + 24 + 8 + 27 + 8 * 34;
  expect(railPlan(COURSE, at('Ben-s', 'FA26'), room)).toEqual({ open: ['FA26'], whole: ['FA26 Ben'] });
});

it('the open file is there however little room there is, and nothing else', () => {
  expect(railPlan(COURSE, at('Cy7', 'SP26'), 0)).toEqual({ open: ['SP26'], whole: ['SP26 Cy'] });
  expect(railPlan(COURSE, at('Cy2', 'SP26'), 0)).toEqual({ open: ['SP26'], whole: [] });
});

it('a file that is not listed: the newest first', () => {
  expect(railPlan(COURSE, at('held', null), 640).open).toEqual(['FA26']);
  expect(railPlan(COURSE, at('held', 'S126'), ALL).open).toEqual(['FA26', 'SP26', 'WI26']);
});

it('a title of two lines takes two', () => {
  const long = (title: string) => [quarter('FA26', { name: 'Ana', syllabi: [], slides: [] }), quarter('SP26', { name: 'Cy', syllabi: [], slides: [{ id: 'x', title, pages: 3 }] })];
  const room = 2 * 34 + (8 + 27) + (8 + 27 + 34);
  expect(railPlan(long('Lecture 1'), at('y', 'FA26'), room).open).toEqual(['FA26', 'SP26']);
  expect(railPlan(long('Lecture 1: What a differential equation says'), at('y', 'FA26'), room).open).toEqual(['FA26']);
});
