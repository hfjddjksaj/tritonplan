import { describe, expect, it } from 'vitest';
import { bySubject, matches, nothingFor, SEARCH_MAX } from './course-search';

describe('bySubject', () => {
  it('groups from A to Z, and orders numbers as numbers', () => {
    expect(bySubject(['MATH 100', 'CSE 12', 'MATH 10B', 'MATH 2', 'BILD 1', 'MATH 10A', 'CSE 8A'])).toEqual([
      { code: 'BILD', courses: ['BILD 1'] },
      { code: 'CSE', courses: ['CSE 8A', 'CSE 12'] },
      { code: 'MATH', courses: ['MATH 2', 'MATH 10A', 'MATH 10B', 'MATH 100'] },
    ]);
    expect(bySubject([])).toEqual([]);
  });

  it('a subject that begins like another is one of its own', () => {
    expect(bySubject(['SEV 1', 'SE 9', 'SE 101']).map((s) => s.code)).toEqual(['SE', 'SEV']);
  });
});

describe('matches', () => {
  it.each(['math20', 'MATH-020', '20', ' math 20d ', 'm', 'Math 20 D', 'ma2', 'MATH 0', '020d', 'math\u00a020d', 'math\u201120d', ''])(
    'finds MATH 20D by "%s"', (typed) => expect(matches(typed)('MATH 20D')).toBe(true),
  );

  it.each(['th', '0D', '21', '20E', 'mathd', 'math 20d fa26', 'whitfield', '数学', '.*', 'm%'])(
    'does not find MATH 20D by "%s"', (typed) => expect(matches(typed)('MATH 20D')).toBe(false),
  );

  it.each([
    ['20', 'CSE 120', false],
    ['cse 1', 'CSE 12', true],
    ['cse 1', 'CSE 100', true],
    ['cse 1', 'CSE 21', false],
    ['', 'CSE 12', true],
    ['  ', 'CSE 12', true],
    ['2', 'BILD 2', true],
    ['cse 12', 'CSE 12', true],
  ])('"%s" and %s: %s', (typed, course, found) => expect(matches(typed)(course)).toBe(found));

  // Somebody pastes what is no course, and there are many courses to hold it against.
  const COURSES = Array.from({ length: 1000 }, (_, i) => `MATH ${i + 1}`);
  it.each([
    ['20,000 letters', 'A'.repeat(20_000), []],
    ['20,000 zeros', '0'.repeat(20_000), []],
    ['20,000 spaces', ' '.repeat(20_000), COURSES], // nothing is typed
    // A pattern that can share these out in more than one way tries them all before it gives up at the full stop.
    ['2,000 letters and a full stop', `${'A'.repeat(2000)}.`, []],
    ['20,000 letters and a full stop', `${'A'.repeat(20_000)}.`, []],
    ['20,000 zeros and a full stop', `${'0'.repeat(20_000)}.`, []],
  ])('a long paste costs nothing: %s', (_, typed, found) => expect(COURSES.filter(matches(typed))).toEqual(found));

  it('nor is a course overlooked for anything the field takes', () => {
    const typed = `MATH ${'0'.repeat(SEARCH_MAX - 8)}20D`;
    expect(typed).toHaveLength(SEARCH_MAX);
    expect(matches(typed)('MATH 20D')).toBe(true);
  });
});

describe('nothingFor', () => {
  it.each([['cse130', 'CSE 130'], [' CSE-0130 ', 'CSE 130'], ['math 20zz', 'MATH 20ZZ']])('"%s" is a course', (typed, course) => {
    expect(nothingFor(typed)).toEqual({ course });
  });

  it.each([['whitfield', 'whitfield'], ['CSE', 'CSE'], [' Dana  Whitfield ', 'Dana  Whitfield'], ['130', '130']])('"%s" is not', (typed, words) => {
    expect(nothingFor(typed)).toEqual({ words });
  });
});
