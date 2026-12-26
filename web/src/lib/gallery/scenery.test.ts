import { describe, expect, it } from 'vitest';
import type { GalleryRoute } from './routes';
import { sceneryOf, seasonShown } from './scenery';

const ID = '0b0e1a52-7c1f-4d7e-9a55-3f1f6d1c2b3a';
const HOME: GalleryRoute = { page: 'home' };
const UPLOAD: GalleryRoute = { page: 'upload', course: 'MATH 20D' };
const UPLOADS: GalleryRoute = { page: 'uploads' };
const FILE: GalleryRoute = { page: 'file', id: ID };
const course = (quarter: string | null): GalleryRoute => ({ page: 'course', course: 'MATH 20D', quarter });
const review = (tab: 'held' | 'reports' | 'files', id: string | null = null): GalleryRoute => ({ page: 'review', tab, id });

/** What the page has not said itself. */
const UNSAID = undefined;
const today = { quarter: null };
const unknown = { quarter: undefined };

describe('which page has which scenery', () => {
  it.each<[string, GalleryRoute, string | null | undefined, ReturnType<typeof sceneryOf>, ReturnType<typeof sceneryOf>]>([
    // the page, its address, what it says itself | on a desktop | on a phone
    ['the front page', HOME, UNSAID, today, 'strip'],
    ['the upload', UPLOAD, UNSAID, today, today],
    ['your uploads', UPLOADS, UNSAID, today, today],
    ['a course', course('SP26'), UNSAID, { quarter: 'SP26' }, { quarter: 'SP26' }],
    ['a course whose newest quarter is still being looked up', course(null), UNSAID, unknown, unknown],
    ['a course that turns out to have no files', course(null), null, today, today],
    ['the same at one of its quarters', course('SP26'), null, today, today],
    ['a file', FILE, 'FA25', { quarter: 'FA25' }, null],
    ['a file that is still being asked for', FILE, UNSAID, unknown, null],
    ['the held files', review('held'), UNSAID, null, null],
    ['a held file', review('held', ID), 'FA25', null, null],
    ['the reports', review('reports'), UNSAID, null, null],
    ['all files', review('files', ID), 'FA25', null, null],
  ])('%s', (_page, route, said, desktop, phone) => {
    expect(sceneryOf(route, said, false)).toEqual(desktop);
    expect(sceneryOf(route, said, true)).toEqual(phone);
  });

  it('the address of a course outdoes what a page before it has said', () => {
    expect(sceneryOf(course('SP26'), 'FA25', false)).toEqual({ quarter: 'SP26' });
  });

  it('only the scenery of a quarter has a season of its own', () => {
    expect(seasonShown({ quarter: 'S226' })).toBe('summer');
    expect([today, unknown, 'strip' as const, null].map(seasonShown)).toEqual([null, null, null, null]);
  });
});
