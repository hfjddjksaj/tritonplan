import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { resetAnswersForTests } from '../../../lib/gallery/answers';
import { reportsByFile, type OpenReport } from '../../../lib/gallery/owner';
import { resetTabForTests } from '../../../lib/gallery/tab';
import { resetLocalAppearanceForTests } from '../../../lib/skins/local';
import { fileId, heldFile, layOut, pass, startReview, type Review } from '../../../test/gallery-review';
import { click, controls, named, onAPhone, openGallery, settle } from '../../../test/gallery-uploads';
import './ReviewPage';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let srv: Review;
let container: HTMLDivElement;
let root: Root;

const report = (n: number, of: number, more: Partial<OpenReport> = {}): OpenReport => ({
  id: `r${n}`, fileId: fileId(of), reason: 'instructor', message: `Words of report ${n}.`, contact: null, sentOn: '2027-01-14',
  file: { course: 'CSE 12', quarter: 'FA26', kind: 'slides', title: `Lecture ${of}`, state: 'shown' }, ...more,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date('2027-01-15T12:00:00Z') });
  layOut();
  srv = startReview([heldFile(1), heldFile(2), heldFile(3)], 4);
  srv.end(1, 'shown');
  srv.end(2, 'shown');
  srv.reports = [
    report(1, 1, { contact: 'dana@example.edu' }),
    report(2, 2, { reason: 'wrong', sentOn: '2027-01-13' }),
    report(3, 1, { reason: 'exam', sentOn: '2027-01-12' }),
    report(4, 1, { reason: 'other', sentOn: '2027-01-11' }),
  ];
  localStorage.clear();
  sessionStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  resetAnswersForTests();
  resetTabForTests();
  resetLocalAppearanceForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

async function visit(path: string) {
  await openGallery(root, path);
  await pass(1000);
}
const el = (selector: string) => document.body.querySelector<HTMLElement>(selector);
const all = (selector: string) => [...document.body.querySelectorAll<HTMLElement>(selector)];
const text = (selector: string) => el(selector)?.textContent ?? null;
const at = () => window.location.pathname.replace('/gallery/review', '');
const open = (n: number) => `/reports/${fileId(n)}`;
const rows = () => all('.gal-item').map((r) => [...r.querySelectorAll('p')].map((p) => p.textContent));
const toast = () => text('.toast')?.trim() ?? null;
const acts = () => controls(el('.gal-acts')!).map((c) => c.getAttribute('aria-label') ?? c.textContent);
const closing = () => controls(el('.gal-why')!).find((c) => c.textContent!.startsWith('Close'))!;
const off = (b: Element) => b.getAttribute('aria-disabled') === 'true';

it('are put together by file, the one reported last on top, and of each the newest first', () => {
  const unsorted = [report(3, 1, { sentOn: '2027-01-02' }), report(2, 2, { sentOn: '2027-01-03' }), report(1, 1, { sentOn: '2027-01-04' })];
  expect(reportsByFile(unsorted).map((g) => [g.fileId, g.reports.map((r) => r.id)])).toEqual([
    [fileId(1), ['r1', 'r3']], [fileId(2), ['r2']],
  ]);
  expect(reportsByFile(unsorted)[0]!.file.title).toBe('Lecture 1');
});

describe('the list of reports', () => {
  it('has one row for each file, and opens the first', async () => {
    await visit('/gallery/review/reports');
    expect(rows()).toEqual([
      ['Lecture 1', 'CSE 12, Fall 2026', 'An instructor wants it taken down, and 2 more'],
      ['Lecture 2', 'CSE 12, Fall 2026', 'Wrong or out of date'],
    ]);
    expect([at(), text('.gal-bar h1'), acts()]).toEqual([open(1), 'Lecture 1', ['Take down for good', 'Hide', 'More']]);
  });

  it('says of each report its reason, date, words and address, all of it as text', async () => {
    srv.reports = [report(1, 1, { message: '<b>Remove</b>\nhttps://example.com/x', contact: '<a href="https://x.test">me@x.test</a>' })];
    await visit(`/gallery/review${open(1)}`);
    const notes = el('.gal-why')!;
    expect(notes.querySelector('.callout__text')!.textContent).toBe('An instructor wants it taken down. Sent January 14. Nobody has checked who wrote it.');
    expect(notes.querySelector('.gal-quote')!.textContent).toBe('<b>Remove</b>\nhttps://example.com/x');
    expect(notes.textContent).toContain('Reply to: <a href="https://x.test">me@x.test</a>');
    expect(notes.querySelectorAll('a, b')).toHaveLength(0);
    expect(closing().textContent).toBe('Close report');
  });

  it('closes exactly the reports on screen: one that came meanwhile is still there', async () => {
    await visit(`/gallery/review${open(1)}`);
    expect(closing().textContent).toBe('Close 3 reports');
    srv.reports = [report(5, 1, { sentOn: '2027-01-15' }), ...srv.reports];
    srv.reportsTotal++;
    await click('Close 3 reports');
    await pass(1000);
    expect(srv.sent).toEqual([{ closed: ['r1', 'r3', 'r4'] }]);
    expect([at(), toast(), closing().textContent, all('.gal-report').length]).toEqual([open(1), '3 reports closed.', 'Close report', 1]);
    expect(el('.gal-why')!.textContent).toContain('Words of report 5.');
  });

  it('with the last one of a file closed goes on to the next, whose button waits', async () => {
    await visit(`/gallery/review${open(1)}`);
    await click('Close 3 reports');
    expect([at(), off(closing())]).toEqual([open(2), true]);
    await click('Close report');
    expect(srv.sent).toHaveLength(1);
    await pass(1000);
    await click('Close report');
    expect([at(), rows(), text('main h1')]).toEqual(['/reports', [], 'No open reports.']);
  });

  it('where all is closed already it says so, with the file and its buttons still there', async () => {
    srv.reports = [];
    srv.reportsTotal = 0;
    await visit(`/gallery/review${open(1)}`);
    expect([text('.gal-why'), text('.gal-bar h1'), acts(), at()]).toEqual([
      'No open reports about this file.', 'Lecture 1', ['Take down for good', 'Hide', 'More'], open(1),
    ]);
    expect(all('.gal-pages').length).toBe(1);
  });

  it('none at all: it says so, once', async () => {
    srv.reports = [];
    srv.reportsTotal = 0;
    await visit('/gallery/review/reports');
    expect([text('main h1'), at()]).toEqual(['No open reports.', '/reports']);
    expect(container.textContent!.split('No open reports.')).toHaveLength(2);
  });

  it('says how many are beyond the list', async () => {
    srv.reportsTotal = 6;
    await visit('/gallery/review/reports');
    expect(text('.gal-rail .gal-none')).toBe('2 more reports come up once these are closed.');
  });

  it('a file taken down goes, with its reports, and the next one is open', async () => {
    await visit(`/gallery/review${open(1)}`);
    await click('Take down for good');
    await pass(500);
    await act(async () => { controls(el('[role="dialog"]')!).find((c) => c.textContent === 'Take down for good')!.click(); });
    await settle();
    expect([at(), rows().length]).toEqual([open(2), 1]);
  });

  it('a file hidden stays open, its reports with it', async () => {
    await visit(`/gallery/review${open(1)}`);
    await click('Hide');
    await pass(1000);
    expect([at(), text('.gal-bar .pill'), closing().textContent]).toEqual([open(1), 'Hidden', 'Close 3 reports']);
  });

  it('are a page each on a phone', async () => {
    onAPhone();
    await visit('/gallery/review/reports');
    expect([at(), rows().length, el('.gal-bar')]).toEqual(['/reports', 2, null]);
    await act(async () => { el('.gal-item')!.click(); });
    await pass(1000);
    expect([at(), rows().length, named('Back to the list')!.getAttribute('href')]).toEqual([open(1), 0, '/gallery/review/reports']);
  });
});
