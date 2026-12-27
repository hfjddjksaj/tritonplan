import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { resetAnswersForTests } from '../../../lib/gallery/answers';
import { resetTabForTests } from '../../../lib/gallery/tab';
import { resetLocalAppearanceForTests } from '../../../lib/skins/local';
import { fileId, heldFile, layOut, pass, startReview, type Review } from '../../../test/gallery-review';
import { click, controls, json, named, onAPhone, openGallery, settle } from '../../../test/gallery-uploads';
import './ReviewPage';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let srv: Review;
let container: HTMLDivElement;
let root: Root;

/** 1 and 2 are hidden, 3 is taken down, 4 is refused, 5 is in the gallery. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date('2027-01-15T12:00:00Z') });
  layOut();
  srv = startReview([1, 2, 3, 4, 5].map((n) => heldFile(n)), 0);
  srv.end(1, 'hidden');
  srv.end(2, 'hidden');
  srv.end(3, 'blocked');
  srv.end(4, 'refused');
  srv.end(5, 'shown');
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
const open = (n: number) => `/files/${fileId(n)}`;
const rows = () => all('.gal-item').map((r) => [...r.querySelectorAll('p')].map((p) => p.textContent).join(' | '));
const acts = () => controls(el('.gal-acts')!).map((c) => c.getAttribute('aria-label') ?? c.textContent);
const pagesAsked = () => srv.calls.filter((c) => c.includes('/pages/'));
const picked = () => text('.gal-states__pick .msel');
async function pick(name: string) {
  await act(async () => { el('.gal-states__pick .msel')!.click(); });
  await settle();
  await act(async () => { all('[role="option"]').find((o) => o.textContent!.startsWith(name))!.click(); });
  await pass(1000);
}
async function openRow(n: number) {
  await act(async () => { el(`.gal-item[href="/gallery/review${open(n)}"]`)!.click(); });
  await pass(1000);
}

describe('all files', () => {
  it('lists a state, chosen from those there are with how many are in each', async () => {
    await visit('/gallery/review/files');
    expect([picked(), at(), text('main h1')]).toEqual(['Hidden', '/files', 'Choose a file to see it.']);
    expect(rows()).toEqual(['Lecture 1 | CSE 12, 2026 Fall | Hidden January 11', 'Lecture 2 | CSE 12, 2026 Fall | Hidden January 11']);
    await act(async () => { el('.gal-states__pick .msel')!.click(); });
    await settle();
    expect(all('[role="option"]').map((o) => o.textContent)).toEqual(['In the gallery1', 'Hidden2', 'Taken down1', 'Refused1']);
    await act(async () => { all('[role="option"]')[2]!.click(); });
    await settle();
    expect([picked(), rows()]).toEqual(['Taken down', ['Lecture 3 | CSE 12, 2026 Fall | Taken down January 11']]);
  });

  it('says when there are more than it lists, and when there are none', async () => {
    srv.totals = { hidden: 1204 };
    await visit('/gallery/review/files');
    expect(text('.gal-rail .gal-none')).toBe('The 2 newest of 1,204.');
    srv.ended = [];
    await pick('Refused');
    expect(text('.gal-rail .gal-none')).toBe('No files have been refused.');
  });

  it('keeps the state that was chosen while a file is opened and left again', async () => {
    onAPhone();
    await visit('/gallery/review/files');
    await pick('Taken down');
    await openRow(3);
    expect([at(), rows()]).toEqual([open(3), []]);
    await act(async () => { named('Back to the list')!.click(); });
    await pass(1000);
    expect([at(), picked(), rows().length]).toEqual(['/files', 'Taken down', 1]);
  });

  it.each([
    [3, 'Taken down', ['Allow it again']],
    [4, 'Refused', []],
  ])('of an ended file (%s: %s) says that its pages are deleted, and asks for none', async (n, state, buttons) => {
    await visit('/gallery/review/files');
    await pick(state);
    await openRow(n);
    expect([text('.gal-bar h1'), text('.gal-bar .pill'), text('.gal-quiet'), acts()]).toEqual([`Lecture ${n}`, state, 'Its pages are deleted.', buttons]);
    expect([el('.gal-pages'), pagesAsked()]).toEqual([null, []]);
  });

  it('finds an ended one at its address, whatever is listed', async () => {
    await visit(`/gallery/review${open(3)}`);
    expect([text('.gal-bar .pill'), picked(), acts()]).toEqual(['Taken down', 'Hidden', ['Allow it again']]);
  });

  it('allows one again, and asks about its copies first', async () => {
    srv.ended.push({ ...srv.ended.find((f) => f.id === fileId(3))!, id: fileId(30), quarter: 'WI26' });
    srv.also = [{ alsoBlocked: [{ id: fileId(30), course: 'CSE 12', quarter: 'WI26', kind: 'slides', title: 'Lecture 3', instructors: [] }] }];
    await visit('/gallery/review/files');
    await pick('Taken down');
    await openRow(3);
    await click('Allow it again');
    await pass(1000);
    // The dialog stays over the file it is about.
    expect([text('.mappop__name'), text('.gal-bar h1')]).toEqual(['Still taken down', 'Lecture 3']);
    await click('Allow: Lecture 3, CSE 12, 2026 Winter');
    await pass(1000);
    expect(srv.sent.map((s) => [s.id, s.action])).toEqual([[fileId(3), 'remove'], [fileId(30), 'remove']]);
    expect([el('[role="dialog"]'), rows(), text('main h1'), named('All files') !== undefined]).toEqual([
      null, [], 'It may be uploaded again.', true,
    ]);
  });

  it.each([
    [false, 'It may be uploaded again.'],
    [true, 'Allowed here. The same document is still taken down elsewhere.'],
  ])('after Allow it again the file says what happened (copies left: %s)', async (copies, line) => {
    if (copies) srv.also = [{ alsoBlocked: [{ id: fileId(30), course: 'CSE 12', quarter: 'WI26', kind: 'slides', title: 'Lecture 3', instructors: [] }] }];
    await visit(`/gallery/review${open(3)}`);
    await click('Allow it again');
    await pass(1000);
    if (copies) await click('Leave them');
    await pass(1000);
    expect(text('main h1')).toBe(line);
  });

  it('says why where neither list of ended files can be had, and tries again', async () => {
    srv.instead['GET /owner/files?state=blocked'] = () => json(502, null);
    srv.instead['GET /owner/files?state=refused'] = () => json(502, null);
    await visit(`/gallery/review${open(3)}`);
    expect([text('main h1'), named('Try again') !== undefined]).toEqual(['Something went wrong. Please try again.', true]);
    srv.instead = {};
    await click('Try again');
    await pass(1000);
    expect([text('.gal-bar .pill'), acts()]).toEqual(['Taken down', ['Allow it again']]);
  });

  it('says nothing of an ended file while its lists are on their way', async () => {
    srv.instead['GET /owner/files?state=refused'] = () => new Promise<Response>(() => {});
    await visit(`/gallery/review${open(4)}`);
    expect([el('main h1'), el('main')!.getAttribute('aria-busy')]).toEqual([null, 'true']);
  });

  it('on the held tab an ended file is no longer there', async () => {
    await visit(`/gallery/review/${fileId(4)}`);
    expect([text('main h1'), el('.gal-quiet')]).toEqual(['This file is no longer in the gallery.', null]);
  });

  it('after an action the list shows the change, and the file its new state', async () => {
    await visit('/gallery/review/files');
    await openRow(1);
    await click('Take down for good');
    await pass(500);
    await act(async () => { controls(el('[role="dialog"]')!).find((c) => c.textContent === 'Take down for good')!.click(); });
    await pass(1000);
    expect([rows().length, text('.gal-bar .pill'), acts(), text('.gal-quiet')]).toEqual([1, 'Taken down', ['Allow it again'], 'Its pages are deleted.']);
  });
});
