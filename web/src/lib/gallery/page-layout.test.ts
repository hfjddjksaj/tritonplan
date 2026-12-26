import { describe, expect, it } from 'vitest';
import type { GalleryKind } from '@triton/shared';
import { layoutPages, pagesInView } from './page-layout';

const file = (pages: number, sizes: [number, number][] = [], kind: GalleryKind = 'syllabus') => ({ kind, pages, sizes });

describe('layoutPages', () => {
  it('gives every page the height of its image at that width', () => {
    expect(layoutPages(file(1, [[1545, 2000]]), 820, 18)).toEqual([{ top: 0, height: 1061 }]);
  });

  it.each<[GalleryKind, number]>([['syllabus', 1061], ['slides', 461]])('%s without sizes: a sheet of paper, or a screen', (kind, height) => {
    expect(layoutPages(file(2, [], kind), 820, 18)).toEqual([{ top: 0, height }, { top: height + 18, height }]);
  });

  it('adds up pages of several sizes, and of one that is not known', () => {
    expect(layoutPages(file(4, [[2000, 1125], [1545, 2000], [1000, 1000]], 'slides'), 400, 8)).toEqual([
      { top: 0, height: 225 }, { top: 233, height: 518 }, { top: 759, height: 400 }, { top: 1167, height: 225 },
    ]);
  });
});

describe('pagesInView', () => {
  const letters = layoutPages(file(6, Array(6).fill([1545, 2000])), 820, 18);
  /** 219px each and 8 apart, as on a phone. */
  const slides = layoutPages(file(42, [], 'slides'), 390, 8);

  it.each([
    // how far down, the height of the view | the first and the last page in it, and the one one is at
    [-24, 782, 1, 1, 1],
    [500, 782, 1, 2, 1],
    [800, 782, 1, 2, 2],
    [1061, 782, 2, 2, 2], // the gap above it
    [1079, 782, 2, 2, 2],
    [1079, 3000, 2, 4, 2], // the first of several that are there whole
  ])('at %i, in a view of %i', (top, height, first, last, current) => {
    expect(pagesInView(letters, top, height)).toEqual({ first, last, current });
  });

  it('is at the last page at the very bottom, however short that is', () => {
    const short = layoutPages(file(3, [[1545, 2000], [1545, 2000], [2000, 300]]), 820, 18);
    const end = short[2]!.top + short[2]!.height;
    expect(pagesInView(short, end - 783, 782).current).toBe(2);
    expect(pagesInView(short, end - 782, 782)).toEqual({ first: 2, last: 3, current: 3 });
    expect(pagesInView(short, end - 722, 782).current).toBe(3); // with what is left below it
    expect(pagesInView(slides, 41 * 227 + 219 - 784, 784).current).toBe(42);
  });

  it('is at the first page at the top, also when all of them are in view', () => {
    expect(pagesInView(slides.slice(0, 3), -24, 1300)).toEqual({ first: 1, last: 3, current: 1 });
  });

  it('of 400 finds the ones there', () => {
    const deck = layoutPages(file(400, [], 'slides'), 820, 18);
    expect(pagesInView(deck, 199 * 479, 782)).toEqual({ first: 200, last: 201, current: 200 });
  });

  it('beyond either end stays at that end', () => {
    expect(pagesInView(letters, -5000, 782)).toEqual({ first: 1, last: 1, current: 1 });
    expect(pagesInView(letters, 50_000, 782)).toEqual({ first: 6, last: 6, current: 6 });
  });

  it('a part of a pixel, which a screen may take off any page, does not make another the current one', () => {
    const boxes = [{ top: 0, height: 219 }, { top: 227, height: 219 }, { top: 454, height: 219 }];
    expect(pagesInView(boxes, 227.33, 600).current).toBe(3); // the very bottom
    expect(pagesInView([...boxes, { top: 681, height: 219 }, { top: 908, height: 219 }], 227.33, 600).current).toBe(2);
    expect(pagesInView(boxes, 218.5, 5)).toEqual({ first: 1, last: 1, current: 1 }); // nor is it nothing
  });
});
