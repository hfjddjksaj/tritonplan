import { describe, expect, it } from 'vitest';
import { BLANK, readDraft, sameDraft, withName, type PlacementDraft } from './placement';

const NOW = new Date('2026-12-25T12:00:00Z');
const COURSE = 'Enter a course code, like MATH 20D.';
const QUARTER = 'Choose a quarter.';
const NAME = "Enter the instructor's first and last name.";
const FULL = 'Up to 4 instructors.';
const GOOD: PlacementDraft = { course: 'MATH 20D', quarter: 'WI27', instructors: ['Dana Whitfield'], typing: '' };
const FOUR = ['Dana Whitfield', 'Leo Porter', 'Ines Caldera', 'Theo Lindqvist'];
const read = (change: Partial<PlacementDraft> = {}) => readDraft({ ...GOOD, ...change }, NOW);

describe('readDraft', () => {
  it('with nothing in it, each field has its sentence', () => {
    expect(readDraft(BLANK, NOW)).toEqual({ problems: { course: COURSE, quarter: QUARTER, instructors: NAME } });
  });

  it('takes a course however it is written, and only a whole one', () => {
    for (const course of ['math-20d', ' Math 020D ', 'MATH20D']) expect(read({ course })).toEqual({ course: 'MATH 20D', quarter: 'WI27', instructors: ['Dana Whitfield'] });
    for (const course of ['', 'MATH', '20D', 'MATH 20D and more']) expect(read({ course })).toEqual({ problems: { course: COURSE } });
  });

  it('takes a quarter that one can add to, and no other', () => {
    expect(read({ quarter: 'FA27' })).toMatchObject({ quarter: 'FA27' });
    for (const quarter of [null, '', 'FA28', 'WI14', 'nonsense']) expect(read({ quarter })).toEqual({ problems: { quarter: QUARTER } });
  });

  it('counts a name that is still being typed', () => {
    expect(read({ typing: 'Porter,  Leo' })).toMatchObject({ instructors: ['Dana Whitfield', 'Leo Porter'] });
    expect(read({ instructors: [], typing: ' Leo Porter ' })).toMatchObject({ instructors: ['Leo Porter'] });
    expect(read({ typing: '   ' })).toMatchObject({ instructors: ['Dana Whitfield'] });
  });

  it('takes the same person written in two ways for one, by the first', () => {
    expect(read({ instructors: ['Leo Porter'], typing: 'Porter, Leo' })).toMatchObject({ instructors: ['Leo Porter'] });
    expect(read({ instructors: ['Leo Porter', 'Leo M. Porter'] })).toMatchObject({ instructors: ['Leo Porter'] });
  });

  it('what is no name has its sentence, and so has a fifth one', () => {
    for (const typing of ['???', 'Leo Porter 2', 'a,b,c']) expect(read({ typing })).toEqual({ problems: { instructors: NAME } });
    expect(read({ instructors: FOUR })).toMatchObject({ instructors: FOUR });
    expect(read({ instructors: FOUR, typing: 'Porter, Leo' })).toMatchObject({ instructors: FOUR });
    expect(read({ instructors: FOUR, typing: 'Marcus Oyelaran' })).toEqual({ problems: { instructors: FULL } });
  });
});

it('one more name, or what is wrong with it', () => {
  expect(withName(['Dana Whitfield'], 'Porter, Leo')).toEqual({ names: ['Dana Whitfield', 'Leo Porter'] });
  expect(withName(FOUR, 'dana whitfield')).toEqual({ names: FOUR });
  expect(withName([], '???')).toEqual({ problem: NAME });
  expect(withName(FOUR, 'Marcus Oyelaran')).toEqual({ problem: FULL });
});

it('two drafts are the same if they say the same', () => {
  expect(sameDraft(GOOD, { ...GOOD, instructors: ['Dana Whitfield'] })).toBe(true);
  expect(sameDraft(GOOD, { ...GOOD, course: 'MATH 20D ', typing: ' ' })).toBe(true);
  for (const change of [{ course: 'MATH 20' }, { quarter: null }, { instructors: [] }, { typing: 'L' }]) {
    expect(sameDraft(GOOD, { ...GOOD, ...change })).toBe(false);
  }
});
