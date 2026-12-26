import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SEARCH_MAX } from './course-search';
import { inTab, keepInTab, leaveForCheck, resetTabForTests, takeCheck } from './tab';

const KEY = 'triton-planner:gallery-tab:v1';
const NOTHING = { left: [], search: '' };

/** The browser loads the page, and says how it came to that. */
function load(type?: string) {
  resetTabForTests();
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue(type ? [{ type } as unknown as PerformanceEntry] : []);
}

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  resetTabForTests();
});

it('is found again by a page that is loaded again or come back to, and by no other', () => {
  load('navigate');
  expect(inTab()).toEqual(NOTHING);
  keepInTab({ search: 'math 20' });
  keepInTab({ left: [['home', 300]] });
  const both = { left: [['home', 300]], search: 'math 20' };
  expect(inTab()).toEqual(both);
  for (const type of ['reload', 'back_forward']) {
    load(type);
    expect(inTab()).toEqual(both);
  }
  load('navigate');
  expect(inTab()).toEqual(NOTHING);
  load('reload');
  keepInTab({ search: '' });
  load(undefined); // a browser that does not say
  expect(inTab()).toEqual(NOTHING);
});

const typed = (length: number) => JSON.stringify({ left: [], search: 'm'.repeat(length) });

it('the longest search the field takes is found again', () => {
  sessionStorage.setItem(KEY, typed(SEARCH_MAX));
  load('reload');
  expect(inTab().search).toHaveLength(SEARCH_MAX);
});

it.each([typed(SEARCH_MAX + 1), '{', 'null', '[]', '{"search":7,"left":[]}', '{"search":""}', '{"search":"","left":[["home","x"]]}', '{"search":"","left":[7]}'])(
  'what is broken counts as nothing: %s',
  (raw) => {
    sessionStorage.setItem(KEY, raw);
    load('reload');
    expect(inTab()).toEqual(NOTHING);
  },
);

it('works for as long as the page is open where the browser keeps nothing', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  load('reload');
  expect(inTab()).toEqual(NOTHING);
  keepInTab({ search: 'cse' });
  expect(inTab().search).toBe('cse');
});

it('a check at Google is remembered until it comes back, which loads the page anew, and only once', () => {
  load('navigate');
  expect(takeCheck()).toBeNull();
  leaveForCheck('/gallery/uploads');
  leaveForCheck('/gallery/upload');
  load('navigate');
  expect(takeCheck()).toBe('/gallery/upload');
  expect(takeCheck()).toBeNull();
  expect(inTab()).toEqual(NOTHING);
});

it('without a place to remember it, it is no check of ours', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  leaveForCheck('/gallery/upload');
  expect(takeCheck()).toBeNull();
});
