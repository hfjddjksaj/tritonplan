import type { GalleryPlacement } from '@triton/shared';
import { expect, test } from 'vitest';
import { findMismatch } from './mismatch';

const subjects = new Set(['MATH', 'CSE']);
const claimed: GalleryPlacement = { course: 'MATH 20D', quarter: 'WI26', kind: 'slides', instructors: [], title: null };
const now = new Date('2026-01-15T12:00:00Z');
const ask = (text: string, p: Partial<GalleryPlacement> = {}) => findMismatch(text, { ...claimed, ...p }, subjects, now);
const filler = (count: number) => 'word '.repeat(count);

test.each([
  ['Winter 2024', 'WI24'],
  ['winter quarter, 2024', 'WI24'],
  ["Winter '24", 'WI24'],
  ['Winter \u201924', 'WI24'],
  ['WI24', 'WI24'],
  ['WI 24', 'WI24'],
  ['WI2024', 'WI24'],
  ['Fall Quarter 2025', 'FA25'],
  ['SPRING 2026', 'SP26'],
  ['S226', 'S226'],
  ['Summer Session I 2026', 'S126'],
  ['Summer Session 1, 2026', 'S126'],
  ['summer session II 2026', 'S226'],
  ['Summer Session 2 2025', 'S225'],
  ['Summer 2025', 'S125'],
  ['Summer 2025 Session II', 'S225'],
  ['Summer 2025, Session 2', 'S225'],
  ["Summer '25 (Session II)", 'S225'],
  ['Summer Quarter 2025 - session i', 'S125'],
])('"%s" is another quarter than the one entered', (text, said) => {
  expect(ask(`Syllabus, ${text}.`)).toEqual({ quarter: { said } });
});

test('says nothing when the entered quarter appears anywhere', () => {
  expect(ask(`Winter 2024 ${filler(500)} Winter 2024 ${filler(500)} Winter 2026`)).toBeNull();
});

test('summer without a session fits either session', () => {
  expect(ask('Summer 2026', { quarter: 'S126' })).toBeNull();
  expect(ask('Summer 2026', { quarter: 'S226' })).toBeNull();
});

test('a session after the year counts', () => {
  expect(ask('Summer 2026 Session II', { quarter: 'S226' })).toBeNull();
  expect(ask('Summer 2026 Session II', { quarter: 'S126' })).toEqual({ quarter: { said: 'S226' } });
  expect(ask('Summer 2026 Session I', { quarter: 'S226' })).toEqual({ quarter: { said: 'S126' } });
  // Neither of the two.
  expect(ask('Summer 2026 Session III', { quarter: 'S226' })).toBeNull();
  expect(ask('Summer 2026\n\nSession times: see below', { quarter: 'S226' })).toBeNull();
});

test('names the quarter mentioned most often, the first on a tie', () => {
  expect(ask('Fall 2024, Spring 2025, SP25')).toEqual({ quarter: { said: 'SP25' } });
  expect(ask('FA24 then Spring 2025')).toEqual({ quarter: { said: 'FA24' } });
  expect(ask('Spring 2025 then FA24')).toEqual({ quarter: { said: 'SP25' } });
});

test('a quarter nobody can enter is not asked about, as on an old picture in the slides', () => {
  expect(ask('SPRING 2001')).toBeNull();
  expect(ask('Fall 2014')).toBeNull();
  expect(ask('Winter 2028')).toBeNull();
  expect(ask('Winter 2015')).toEqual({ quarter: { said: 'WI15' } });
  expect(ask('Winter 2027')).toEqual({ quarter: { said: 'WI27' } });
  // And it does not outnumber one that could be meant.
  expect(ask('Spring 2001, Spring 2001, Fall 2025')).toEqual({ quarter: { said: 'FA25' } });
});

test.each([
  'No date here.', '\u00a9 2019 The Regents', 'wi24 fa25', 'the fall of 2019', 'Waterfall 2019', 'ROOMWI24',
  'FA 20 points', 'S1 10 pts', 'S2 15 pt.', 'WI 30%', 'SP 25 %', 'FA 20Points', 'S1 20 POINTS',
])(
  '"%s" names no quarter',
  (text) => {
    expect(ask(text)).toBeNull();
  },
);

test('a season code followed by some other word than points is a quarter', () => {
  expect(ask('FA 24 pointers')).toEqual({ quarter: { said: 'FA24' } });
  expect(ask('WI24 points')).toEqual({ quarter: { said: 'WI24' } });
});

test.each(['MATH 20C', 'MATH20C', 'MATH-020C', 'Math 20C', 'MATH\u201120C', 'MATH\u201020C', 'MATH \u00a0 \u202f  20C'])('asks about a heading that says %s', (heading) => {
  expect(ask(`${heading} Differential Equations`)).toEqual({ course: { said: 'MATH 20C' } });
});

test('says nothing when the entered course appears anywhere', () => {
  expect(ask('MATH 20D\nPrerequisite: MATH 20C')).toBeNull();
  expect(ask(`MATH 20C ${filler(500)} Math 20D`)).toBeNull();
});

test.each(['CSE 8A / 8B', 'CSE 8A/B', 'CSE 8A & 8B', 'CSE 8A and 8B', 'CSE 8A, 8B', 'CSE 8A,8B', 'CSE 8A, 9, 8B', 'CSE 8A, 9, and 8B'])('"%s" names both courses', (heading) => {
  expect(ask(heading, { course: 'CSE 8A' })).toBeNull();
  expect(ask(heading, { course: 'CSE 8B' })).toBeNull();
  expect(ask(heading)).toEqual({ course: { said: 'CSE 8A' } });
});

test.each(['ROOM 101', 'a math 20 minutes quiz', 'MATH\n20 problems', 'the MATH 20th time'])(
  '"%s" is not a course',
  (text) => {
    expect(ask(text)).toBeNull();
  },
);

test("the entered course counts as named under its subject's full name", () => {
  expect(ask('Mathematics 20D\nOffice: MATH 114')).toBeNull();
  expect(ask('Mathematics 20E\nOffice: MATH 114')).toEqual({ course: { said: 'MATH 114' } });
  for (const [heading, course] of [['Economics 101', 'ECON 101'], ['Physics 2CL', 'PHYS 2CL'], ['PHILOSOPHY 028', 'PHIL 28']] as const) {
    expect(ask(`${heading}\nRoom: CSE 1202, after MATH 20C`, { course }), heading).toBeNull();
  }
});

test('the entered course is recognised even if nobody has another one of its subject', () => {
  expect(ask('MARI 118 Tides\nAfter MATH 20C', { course: 'MARI 118' })).toBeNull();
  expect(ask('MARI 119 Tides', { course: 'MARI 118' })).toEqual({ course: { said: 'MARI 119' } });
});

test('a course named only after the first 100 words causes no question', () => {
  expect(ask(`${filler(98)}MATH 20C`)).toEqual({ course: { said: 'MATH 20C' } });
  expect(ask(`${filler(100)}MATH 20C`)).toBeNull();
});

const ofInstructors = (text: string, instructors: string[]) => ask(text, { kind: 'syllabus', instructors });

test('asks about a syllabus of 300 words or more that never names the instructor', () => {
  const question = { instructor: { missing: 'Alison Porter' } };
  expect(ofInstructors(filler(300), ['Alison Porter'])).toEqual(question);
  expect(ofInstructors(`Alison reports ${filler(300)}`, ['Alison Porter'])).toEqual(question);
});

test('never asks slides or a short syllabus about the instructor', () => {
  expect(ask(filler(1000), { instructors: ['Alison Porter'] })).toBeNull();
  expect(ofInstructors(filler(299), ['Alison Porter'])).toBeNull();
  expect(ofInstructors(filler(59), ['Alison Porter'])).toBeNull();
});

test.each([
  ['Professor PORTER', 'Alison Porter'],
  ['Dr. Nunez', 'José Núñez'],
  ['Prof. O\u2019Brien', "Conan O'Brien"],
  ['Instructor: Sahoo', 'Debashis Kumar Sahoo'],
  ['Taught by Miles', 'Miles'],
  ['Professor King', 'Martin Luther King Jr.'],
  ['Professor King', 'Martin King III'],
  ['Taught by Miles', 'Miles Jr.'],
  ['Professor Porter', 'Alison M.Porter'],
])('finds "%s" for %s', (text, name) => {
  expect(ofInstructors(`${text} ${filler(300)}`, [name])).toBeNull();
});

test.each([
  ['Louis XIV and Henry III', 'Martin King III'],
  ['Dr. Smith Jr. and Sr.', 'Martin King Jr.'],
  ['Part II, part IV', 'Ann Lee II'],
])('"%s" does not name %s', (text, name) => {
  expect(ofInstructors(`${text} ${filler(300)}`, [name])).toEqual({ instructor: { missing: name } });
});

test('names the first instructor who is missing, as entered', () => {
  expect(ofInstructors(`Porter ${filler(300)}`, ['Alison Porter', 'Ana  Díaz', 'Bo Li'])).toEqual({
    instructor: { missing: 'Ana  Díaz' },
  });
});

test('asks several questions at once', () => {
  expect(ofInstructors(`MATH 20C Fall 2025 ${filler(300)}`, ['Alison Porter'])).toEqual({
    quarter: { said: 'FA25' },
    course: { said: 'MATH 20C' },
    instructor: { missing: 'Alison Porter' },
  });
});

// Half a second or less on a developer's machine. The room is for a busy one: quadratic time would be hours.
test('5 MB of hostile text is read in linear time', () => {
  const size = 5_000_000;
  const hostile = (unit: string) => unit.repeat(Math.ceil(size / unit.length));
  const texts = [
    `Winter${' '.repeat(size)}`,
    `Summer Session I${' '.repeat(size)}`,
    `MATH ${'0'.repeat(size)}`,
    `CSE 8A${' '.repeat(size)}`,
    hostile('CSE 8A/'),
    hostile('CSE 8A, '),
    `CSE 8A${hostile(', 9')}`,
    hostile('Summer 2026 ('),
    `Mathematics ${'0'.repeat(size)}`,
    hostile('Fall '),
    'a'.repeat(size),
    hostile('\u{20000}'),
    hostile('\u4e00'),
    `a${hostile('\u0301\u0316')}`,
  ];
  for (const text of texts) {
    const start = performance.now();
    ofInstructors(text, ['Alison Porter']);
    expect(performance.now() - start).toBeLessThan(10_000);
  }
}, 60_000);
