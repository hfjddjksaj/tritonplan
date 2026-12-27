import { expect, it } from 'vitest';
import { nextLevel, pageWidth, percentOf, shapeOf } from './zoom';

const LETTER = 1545 / 2000;
/** What a window of 1440 by 900 leaves for the pages, and one of 2506 by 1319. */
const [LAPTOP, LARGE] = [{ width: 1088, height: 782 }, { width: 2154, height: 1201 }];

it.each<[string, { width: number; height: number }, number, number]>([
  ['a slide is there whole', LARGE, 4 / 3, 1553],
  ['a wide one too, or it takes all the width', LARGE, 16 / 9, 2071],
  ['on a small screen as well', LAPTOP, 4 / 3, 994],
  ['with the width as the limit', LAPTOP, 16 / 9, 1048],
  ['a sheet of paper is whole where that can be read', LARGE, LETTER, 899],
  ['and at 100% where it could not', LAPTOP, LETTER, 820],
  ['nothing is wider than the window', { width: 600, height: 782 }, LETTER, 560],
])('by itself %s', (_, view, shape, width) => {
  expect(pageWidth('auto', view, shape, 18)).toBe(width);
});

it('across the window, or at so many percent whatever the window', () => {
  expect(pageWidth('width', LAPTOP, LETTER, 18)).toBe(1048);
  expect([50, 100, 300].map((z) => pageWidth(z, LAPTOP, LETTER, 18))).toEqual([410, 820, 2460]);
  expect([410, 1553, 2460].map(percentOf)).toEqual([50, 189, 300]);
});

it('goes from level to level, also from between two, and ends', () => {
  expect([nextLevel(100, 1), nextLevel(100, -1)]).toEqual([125, 75]);
  expect([nextLevel(189, 1), nextLevel(189, -1)]).toEqual([200, 150]);
  expect([nextLevel(300, 1), nextLevel(50, -1)]).toEqual([null, null]);
});

it('goes by the shape that most pages have', () => {
  expect(shapeOf({ kind: 'slides', sizes: [[1545, 2000], [2000, 1500], [2000, 1500]] })).toBe(4 / 3);
  expect(shapeOf({ kind: 'slides', sizes: [] })).toBe(16 / 9);
});
