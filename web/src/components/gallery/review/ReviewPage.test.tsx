import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { resetAnswersForTests, useAnswer } from '../../../lib/gallery/answers';
import type { FileView } from '../../../lib/gallery/file';
import { CHANGED, type Elsewhere } from '../../../lib/gallery/owner';
import { go } from '../../../lib/gallery/nav';
import { resetTabForTests } from '../../../lib/gallery/tab';
import { resetLocalAppearanceForTests } from '../../../lib/skins/local';
import { fileId, heldFile, layOut, pass, startReview, type Review } from '../../../test/gallery-review';
import { ANA, click, controls, field, json, named, onAPhone, openGallery, SAM, settle, type } from '../../../test/gallery-uploads';
import './ReviewPage'; // it is loaded when somebody comes to it, which takes a while the first time

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const USUAL = "Nobody else can see it until you approve it. If you do nothing, it's deleted 30 days after it came in.";
const UNLISTED = 'Decide about some of the listed files first: this one can be approved once it comes up among them.';
const UNDER_18 = "If anyone in it could be under 18, don't delete it. Hide it and report it.";

let srv: Review;
let container: HTMLDivElement;
let root: Root;
const style = document.createElement('style');
style.textContent = '.gal-view, .rail__scroll { overflow-y: auto }';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date('2027-01-15T12:00:00Z') });
  layOut();
  srv = startReview([1, 2, 3].map((n) => heldFile(n)));
  localStorage.clear();
  sessionStorage.clear();
  document.head.append(style);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  style.remove();
  resetAnswersForTests();
  resetTabForTests();
  resetLocalAppearanceForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

/** Opens a page and lets the second go by in which the buttons do nothing. */
async function visit(path: string, wait = 1000) {
  await openGallery(root, path);
  if (wait) await pass(wait);
}
const el = (selector: string) => document.body.querySelector<HTMLElement>(selector);
const all = (selector: string) => [...document.body.querySelectorAll<HTMLElement>(selector)];
const text = (selector: string) => el(selector)?.textContent ?? null;
const at = () => window.location.pathname.replace('/gallery/review', '');
const open = (n: number) => `/${fileId(n)}`;
const heading = () => text('.gal-bar h1');
const why = () => text('.gal-why');
const toast = () => text('.toast')?.trim() ?? null;
const dialog = () => el('[role="dialog"]');
const rows = () => all('.gal-item');
const badge = () => text('.topbar .tab__badge');
const buttons = (root: ParentNode = el('.gal-acts')!) => controls(root).map((b) => `${b.getAttribute('aria-label') ?? b.textContent}${off(b) ? ' (off)' : ''}`);
const off = (b: Element) => b.getAttribute('aria-disabled') === 'true';
const decisions = () => srv.sent.map(({ id, action }) => `${String(action)} ${Number(String(id).slice(-12))}`);
const pagesAsked = () => srv.calls.filter((c) => c.includes('/pages/'));
/** What is asked from now on. */
const asked = () => { const from = srv.calls.length; return () => srv.calls.slice(from); };
async function more(name: string) {
  await click('More');
  const row = all('[role="menuitem"]').find((r) => r.textContent!.startsWith(name))!;
  await act(async () => { row.click(); });
  await settle();
}
/** A dialog's own buttons do nothing for a moment either. */
async function press(name: string) {
  await pass(500);
  await click(name);
}
/** Back or Forward, which jsdom does in a timer. */
async function travel(way: 'back' | 'forward') {
  window.history[way]();
  await pass(10);
}
/** An answer that comes when it is let go. */
function later(status: number, body: unknown) {
  let answer!: () => void;
  const come = new Promise<Response>((resolve) => { answer = () => resolve(json(status, body)); });
  return { come: () => come, let: async () => { answer(); await settle(); } };
}

describe('the held files', () => {
  it('are a list of links, each with where it belongs and why it waits, and the first one is open beside it', async () => {
    srv = startReview([
      heldFile(1, { title: 'Lecture 9: Hash tables' }),
      heldFile(2, { course: 'COGS 108', quarter: 'WI27', kind: 'syllabus', title: null, reason: 'unsure' }),
    ]);
    await visit('/gallery/review');
    expect(all('.gal-tabs a').map((a) => [a.textContent!.trim(), a.getAttribute('href'), a.getAttribute('aria-current')])).toEqual([
      ['Held 2', '/gallery/review', 'page'], ['Reports 2', '/gallery/review/reports', null], ['All files', '/gallery/review/files', null],
    ]);
    expect(badge()).toBe('4');
    expect(rows().map((r) => [r.getAttribute('href'), [...r.querySelectorAll('p')].map((p) => p.textContent), r.getAttribute('aria-current')])).toEqual([
      [`/gallery/review/${fileId(1)}`, ['Lecture 9: Hash tables', 'CSE 12, 2026 Fall', 'Looks like an exam or homework'], 'true'],
      [`/gallery/review/${fileId(2)}`, ['Syllabus', 'COGS 108, 2027 Winter', "Claude wasn't sure"], null],
    ]);
    expect(at()).toBe(open(1));
    expect(heading()).toBe('Lecture 9: Hash tables');
    expect(text('.gal-bar__meta')).toBe('CSE 12 slides, 2026 Fall, Theo Lindqvist, 8 pages');
    expect(why()).toBe(`Held: looks like an exam or homework. ${USUAL}`);
    expect(buttons()).toEqual(['Approve', 'Refuse', 'More']);
    expect(pagesAsked()).toContain(`GET /files/${fileId(1)}/pages/1`);
    expect(document.title).toBe('Lecture 9: Hash tables, CSE 12 · Syllabus Gallery');
    expect(document.activeElement).toBe(el('.gal-bar h1'));

    await act(async () => { rows()[1]!.click(); });
    await settle();
    expect([at(), heading(), text('.gal-bar__meta')]).toEqual([open(2), 'Syllabus', 'COGS 108 syllabus, 2027 Winter, Theo Lindqvist, 8 pages']);
    expect(rows().map((r) => r.getAttribute('aria-current'))).toEqual([null, 'true']);
    expect(document.activeElement).toBe(el('.gal-bar h1'));
  });

  it('opening the first one takes the place of the list in the history', async () => {
    await visit('/gallery');
    const before = window.history.length;
    await click('Review, 5 waiting');
    expect(at()).toBe(open(1));
    expect(window.history.length).toBe(before + 1);
  });

  it('are pages of their own on a phone, with the buttons at the bottom', async () => {
    onAPhone();
    await visit('/gallery/review');
    expect([at(), rows().length, heading(), el('.topbar') !== null]).toEqual(['', 3, null, true]);
    expect([el('h1')?.textContent, document.title]).toEqual(['Review', 'Review · Syllabus Gallery']);
    expect(pagesAsked()).toEqual([]);
    await act(async () => { rows()[1]!.click(); });
    await pass(1000);
    expect([at(), heading(), rows().length, el('.topbar')]).toEqual([open(2), 'Lecture 2', 0, null]);
    expect(buttons(el('.gal-foot')!)).toEqual(['Approve', 'Refuse', 'Hide']);
    expect(named('Back to the list')!.getAttribute('href')).toBe('/gallery/review');
    await click('Hide');
    expect([decisions(), at()]).toEqual([['hide 2'], open(3)]);
  });

  it('nothing waits: it says so, once', async () => {
    srv = startReview([], 0);
    await visit('/gallery/review');
    expect([text('main h1'), at(), badge()]).toEqual(['Nothing is waiting.', '', null]);
    expect(document.body.textContent!.split('Nothing is waiting.')).toHaveLength(2);
    act(() => root.unmount());
    root = createRoot(container);
    onAPhone();
    await visit('/gallery/review');
    expect(document.body.textContent!.split('Nothing is waiting.')).toHaveLength(2);
  });

  it.each([false, true])('it still says so when one comes back after a minute, until there is another list (on a phone: %s)', async (phone) => {
    if (phone) onAPhone();
    srv = startReview([], 0);
    await visit('/gallery/review');
    const slow = later(200, { held: [heldFile(5)], heldTotal: 1, reports: [], reportsTotal: 0 });
    srv.instead['GET /owner/queue'] = slow.come;
    await pass(61_000);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    const says = () => (container.textContent!.match(/Nothing is waiting\./g) ?? []).length;
    expect(says()).toBe(1);
    await slow.let();
    expect([says(), rows().length]).toEqual([0, 1]);
  });

  it('nothing is left of those listed while more wait: it does not say that nothing does', async () => {
    srv = startReview([heldFile(1)]);
    srv.beyond = 1;
    await visit('/gallery/review');
    srv.instead['GET /owner/queue'] = later(200, null).come;
    await more('Hide');
    expect([at(), rows().length, text('.gal-tabs a')]).toEqual(['', 0, 'Held 1']);
    expect(container.textContent).not.toContain('Nothing is waiting.');
  });

  it('a list that cannot be had says why, and helps itself', async () => {
    srv.instead['GET /owner/queue'] = () => json(502, null);
    await visit('/gallery/review');
    expect(text('.gal-rail [role="alert"]')).toBe('Something went wrong. Please try again.');
    srv.instead = {};
    await click('Try again');
    expect([rows().length, at()]).toEqual([3, open(1)]);
  });

  it('one that has gone meanwhile says so, and leads back to the others', async () => {
    srv.files.delete(fileId(2));
    await visit(`/gallery/review/${fileId(2)}`);
    expect(text('main h1')).toBe('This file is no longer in the gallery.');
    expect(controls(el('main')!).map((c) => [c.textContent, c.getAttribute('href')])).toEqual([['Held files', '/gallery/review']]);
  });

  it('one that another tab has ended is opened from a list of before: the list is asked for again', async () => {
    await visit('/gallery/review');
    srv.end(2, null);
    await act(async () => { rows()[1]!.click(); });
    await settle();
    expect([text('main h1'), rows().map((r) => r.getAttribute('href'))]).toEqual([
      'This file is no longer in the gallery.', [1, 3].map((n) => `/gallery/review/${fileId(n)}`),
    ]);
  });

  it('one that has come since the list did is not taken for one that it has no room for: the list is asked for again', async () => {
    await visit('/gallery/review');
    const fourth = heldFile(4, { like: { state: 'blocked', course: 'MATH 20D', quarter: 'FA26', kind: 'slides', title: 'Lecture 2' } });
    srv.held = [...srv.held, fourth];
    srv.files.set(fileId(4), { ...srv.files.get(fileId(1))!, id: fileId(4), title: 'Lecture 4' });
    act(() => go({ page: 'review', tab: 'held', id: fileId(4) }));
    await settle();
    expect([rows().length, why()!.includes('MATH 20D, 2026 Fall, Lecture 2'), why()!.includes(UNLISTED)]).toEqual([4, true, false]);
  });

  it.each([
    ['shown', 'In the gallery', ['Take down for good', 'Hide', 'More']],
    ['hidden', 'Hidden', ['Put back', 'Take down for good', 'More']],
  ] as const)('one that another tab has decided while it is open, by now %s: other buttons come, and do nothing for a second either', async (state, pill, names) => {
    await visit('/gallery/review');
    srv.end(1, state);
    await pass(61_000);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    expect([text('.gal-bar .pill'), buttons()]).toEqual([pill, names.map((name) => `${name} (off)`)]);
    await pass(1000);
    expect(buttons()).toEqual(names);
  });

  it('the button that was pressed keeps the focus while there is news, and hears nothing meanwhile', async () => {
    await visit('/gallery/review');
    srv.change(1, { reason: 'personal' });
    await click('Approve');
    const button = named('Approve')!;
    expect([toast(), off(button), document.activeElement === button]).toEqual([CHANGED, true, true]);
    await click('Approve');
    expect(decisions()).toEqual([]);
    await pass(1000);
    expect([off(button), document.activeElement === button]).toEqual([false, true]);
  });

  it('one that is held no longer has its state in front of the buttons that fit it', async () => {
    srv.end(1, 'hidden');
    await visit(`/gallery/review/${fileId(1)}`);
    expect([text('.gal-bar .pill'), buttons(), why()]).toEqual(['Hidden', ['Put back', 'Take down for good', 'More'], null]);
    await click('Put back');
    expect([decisions(), toast(), at()]).toEqual([['restore 1'], 'Back among the held files.', open(1)]);
  });

  it('a file reported by mail opens at its address', async () => {
    srv.end(1, 'shown');
    await visit(`/gallery/review/reports/${fileId(1)}`);
    expect([heading(), text('.gal-bar .pill'), buttons()]).toEqual(['Lecture 1', 'In the gallery', ['Take down for good', 'Hide', 'More']]);
    expect(named('Reports 2')!.getAttribute('aria-current')).toBe('page');
  });

  it('is for its owner alone, who may stop being that', async () => {
    await visit('/gallery/review');
    srv.owner = false;
    await click('Refuse');
    expect(window.location.pathname).toBe('/gallery');
    expect(el('.gal-item')).toBeNull();
  });
});

describe('after a decision', () => {
  it('the next file is open in its place, the badge is one less, and for a second its buttons do nothing', async () => {
    await visit(`/gallery/review/${fileId(2)}`);
    const before = window.history.length;
    await click('Refuse');
    expect(toast()).toBe('Refused.');
    expect([at(), heading(), window.history.length, badge(), text('.gal-tabs a')]).toEqual([open(3), 'Lecture 3', before, '4', 'Held 2']);
    expect(buttons()).toEqual(['Approve (off)', 'Refuse (off)', 'More (off)']);
    await pass(300);
    await click('Refuse');
    expect(decisions()).toEqual(['refuse 2']);
    await pass(699);
    expect(buttons()[1]).toBe('Refuse (off)');
    await pass(1);
    await click('Refuse');
    expect(decisions()).toEqual(['refuse 2', 'refuse 3']);
    // The last of the list: on with those passed over before.
    expect(at()).toBe(open(1));
    await pass(1000);
    await click('Refuse');
    expect([at(), text('main h1'), badge()]).toEqual(['', 'Nothing is waiting.', '2']);
  });

  it('one that is opened by hand has the second as well, and it begins once the file is there', async () => {
    const slow = later(200, srv.files.get(fileId(2)));
    srv.instead[`GET /files/${fileId(2)}`] = slow.come;
    await visit('/gallery/review');
    await act(async () => { rows()[1]!.click(); });
    await pass(5000);
    // What the list says of it is on screen at once.
    expect([heading(), buttons()]).toEqual(['Lecture 2', ['Approve (off)', 'Refuse (off)', 'More (off)']]);
    await slow.let();
    await pass(999);
    expect(buttons()[0]).toBe('Approve (off)');
    await pass(1);
    expect(buttons()[0]).toBe('Approve');
  });

  it('it is out of the list at once, however long the new one takes', async () => {
    await visit('/gallery/review');
    const slow = later(200, { held: srv.held.slice(1), heldTotal: 2, reports: [], reportsTotal: 2 });
    srv.instead['GET /owner/queue'] = slow.come;
    await more('Hide for now');
    const now = () => [at(), rows().length, text('.gal-tabs a')];
    expect(now()).toEqual([open(2), 2, 'Held 2']);
    await slow.let();
    expect(now()).toEqual([open(2), 2, 'Held 2']);
  });

  it('all that it may have changed is asked for again, by whoever shows it', async () => {
    const paths = ['/owner/queue', '/owner/files?state=refused', '/courses', '/courses/CSE-12', `/files/${fileId(3)}`];
    /** As other parts of the gallery show them. */
    const Shows = ({ path }: { path: string }) => <>{useAnswer(path).value ? 'there' : null}</>;
    const other = createRoot(document.createElement('div'));
    await visit('/gallery/review');
    await act(async () => other.render(paths.map((path) => <Shows key={path} path={path} />)));
    await settle();
    const since = asked();
    await click('Refuse');
    await pass(1000);
    const after = since().slice(since().indexOf(`POST /owner/files/${fileId(1)}`) + 1);
    for (const path of [...paths, '/access']) expect(after.filter((c) => c === `GET ${path}`)).toHaveLength(1);
    // Itself only by whoever shows it, and it is off the screen.
    expect(after).not.toContain(`GET /files/${fileId(1)}`);
    act(() => other.unmount());
  });

  it.each([
    ['approve', { state: 'asking' }, 'Approved. It shows once its uploader has answered a question about it.'],
    ['approve', { state: 'refused' }, "Not shown: it's a copy of something you took down."],
  ])('says what became of it, not what was pressed: %s %o', async (_, did, line) => {
    srv.also = [did as object];
    await visit('/gallery/review');
    await click('Approve');
    expect(toast()).toBe(line);
    expect(at()).toBe(open(2));
  });

  it('while the answer is on its way nothing else can be pressed, and a second press is none', async () => {
    const slow = later(200, { state: 'refused' });
    await visit('/gallery/review');
    srv.instead[`POST /owner/files/${fileId(1)}`] = slow.come;
    await click('Refuse');
    await click('Refuse');
    expect(buttons()).toEqual(['Approve (off)', 'Refuse', 'More (off)']);
    expect(named('Refuse')!.getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement).toBe(named('Refuse'));
    expect(srv.calls.filter((c) => c.startsWith('POST'))).toHaveLength(1);
    await slow.let();
    expect(at()).toBe(open(2));
  });

  it('an answer that comes when another file is open leaves that one alone, and says which it was about', async () => {
    const slow = later(200, { state: 'refused' });
    await visit('/gallery/review');
    srv.instead[`POST /owner/files/${fileId(1)}`] = slow.come;
    await click('Refuse');
    await act(async () => { rows()[2]!.click(); });
    await pass(1000);
    srv.end(1, 'refused');
    await slow.let();
    expect([at(), heading(), buttons(), toast()]).toEqual([open(3), 'Lecture 3', ['Approve', 'Refuse', 'More'], 'Lecture 1, CSE 12: Refused.']);
    expect(rows()).toHaveLength(2);
  });

  it('it did not get through: it says why, the file stays, and it can be tried again', async () => {
    await visit('/gallery/review');
    srv.instead[`POST /owner/files/${fileId(1)}`] = () => { throw new TypeError('Failed to fetch'); };
    await click('Refuse');
    expect([toast(), at(), buttons()]).toEqual(["Can't reach the gallery right now.", open(1), ['Approve', 'Refuse', 'More']]);
    srv.instead = {};
    await click('Refuse');
    expect(at()).toBe(open(2));
  });
});

describe('an answer that broke off on the way', () => {
  const LOST = "Can't reach the gallery right now.";

  it('is said, and the file is asked for again as before', async () => {
    await visit('/gallery/review');
    srv.instead[`POST /owner/files/${fileId(1)}`] = () => new Response('', { status: 200 });
    await click('Refuse');
    expect([toast(), at(), buttons()]).toEqual([LOST, open(1), ['Approve', 'Refuse', 'More']]);
    await pass(61_000);
    const since = asked();
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    expect(since()).toContain(`GET /files/${fileId(1)}`);
  });

  it('of a copy, and of "Check them again"', async () => {
    srv = startReview([heldFile(1), heldFile(2, { reason: 'unavailable' })]);
    srv.also = [{ alsoShown: [heldFile(21)] }];
    srv.instead['POST /owner/recheck'] = srv.instead[`POST /owner/files/${fileId(21)}`] = () => new Response('', { status: 200 });
    await visit('/gallery/review');
    await click('Check it again');
    expect([toast(), rows().length]).toEqual([LOST, 2]);
    await more('Hide');
    await pass(1000);
    await act(async () => { el('.gal-also button')!.click(); });
    await settle();
    expect(text('[role="dialog"] [role="alert"]')).toBe(LOST);
  });
});

describe('Approve', () => {
  it('looks at the list first, and approves what is as it was', async () => {
    await visit('/gallery/review');
    const since = asked();
    await click('Approve');
    expect(since().slice(0, 2)).toEqual(['GET /owner/queue', `POST /owner/files/${fileId(1)}`]);
    expect([toast(), at()]).toEqual(['In the gallery.', open(2)]);
  });

  const like = (state: 'hidden' | 'blocked') => ({ state, course: 'MATH 20D', quarter: 'FA26', kind: 'slides' as const, title: 'Lecture 2: Direction fields' });
  it.each<[string, Parameters<Review['change']>[1], string]>([
    ['is like another now', { like: like('blocked') }, 'Like a file you took down: MATH 20D, 2026 Fall, Lecture 2: Direction fields.'],
    ['is held for another reason', { reason: 'personal' }, "Held: may show students' personal information."],
    ['contradicts what was entered', { question: { quarter: { said: 'WI27' } } }, 'The document says 2027 Winter, and'],
    ['belongs elsewhere', { course: 'CSE 15L' }, ''],
  ])('approves nothing when it %s, but shows that', async (_, change, news) => {
    await visit('/gallery/review');
    srv.change(1, change);
    await click('Approve');
    expect([decisions(), toast(), at()]).toEqual([[], CHANGED, open(1)]);
    expect(why()).toContain(news);
    expect(text('.gal-bar__meta')).toContain(change.course ?? 'CSE 12');
    // The second half of a double click, or Enter held down: nobody has read it yet.
    for (const ms of [0, 200, 799]) {
      await pass(ms);
      await click('Approve');
      expect([decisions(), buttons()[0]]).toEqual([[], 'Approve (off)']);
    }
    await pass(1);
    await click('Approve');
    expect(decisions()).toEqual(['approve 1']);
  });

  it('knows of a file it was like that has been taken down since', async () => {
    srv = startReview([heldFile(1, { reason: 'like_hidden', like: like('hidden') })]);
    await visit('/gallery/review');
    expect(why()).toContain('like a file you hid.');
    srv.change(1, { like: like('blocked') });
    await click('Approve');
    expect(decisions()).toEqual([]);
    expect(why()).toContain('like a file you took down.');
  });

  it('waits as well when what it is like comes after the file has been open for a while', async () => {
    srv.change(1, { like: like('blocked') });
    const slow = later(200, { held: srv.held, heldTotal: 3, reports: [], reportsTotal: 2 });
    srv.instead['GET /owner/queue'] = slow.come;
    await visit(`/gallery/review/${fileId(1)}`, 5000);
    expect(buttons()[0]).toBe('Approve');
    await slow.let();
    expect([why()!.includes('Like a file you took down'), buttons()]).toEqual([true, ['Approve (off)', 'Refuse (off)', 'More (off)']]);
    await pass(1000);
    expect(buttons()[0]).toBe('Approve');
  });

  it('is not sent for a file that waits no longer', async () => {
    await visit('/gallery/review');
    srv.end(1, 'shown');
    const since = asked();
    await click('Approve');
    expect([decisions(), toast()]).toEqual([[], CHANGED]);
    expect(since().filter((c) => c === 'GET /owner/queue')).toHaveLength(2);
    expect(rows()).toHaveLength(2);
    expect([at(), text('.gal-bar .pill')]).toEqual([open(1), 'In the gallery']);
  });

  it.each([[409, 'wrong_state'], [404, 'not_found']])('is refused with %i: the same sentence, and the list again', async (status, error) => {
    await visit('/gallery/review');
    srv.instead[`POST /owner/files/${fileId(1)}`] = () => { srv.end(1, null); return json(status, { error }); };
    const since = asked();
    await click('Approve');
    expect(toast()).toBe(CHANGED);
    expect(since().filter((c) => c === 'GET /owner/queue')).toHaveLength(2);
    expect(rows()).toHaveLength(2);
    expect(text('main h1')).toBe('This file is no longer in the gallery.');
  });

  it('does not go on without the list', async () => {
    await visit('/gallery/review');
    srv.instead['GET /owner/queue'] = () => json(502, null);
    await click('Approve');
    expect([decisions(), toast(), at()]).toEqual([[], 'Something went wrong. Please try again.', open(1)]);
    expect(rows()).toHaveLength(3);
  });

  describe('one that has waited so short that the list ends before it', () => {
    beforeEach(() => {
      srv.beyond = 1;
      srv.files.set(fileId(9), { ...srv.files.get(fileId(1))!, id: fileId(9), title: 'Lecture 9' });
    });

    it('cannot be approved, as what it is like is not known: it says what to do, and can be once it is in the list', async () => {
      await visit(`/gallery/review/${fileId(9)}`);
      expect(why()).toBe(`Held: looks like an exam or homework. ${USUAL} ${UNLISTED}`);
      expect(buttons()).toEqual(['Approve (off)', 'Refuse', 'More']);
      expect(text('.gal-rail .gal-none')).toBe('1 more comes up once these are done.');
      srv.held = [...srv.held.slice(1), heldFile(9, { like: like('blocked') })];
      srv.beyond = 0;
      await pass(61_000);
      act(() => { document.dispatchEvent(new Event('visibilitychange')); });
      await settle();
      expect([why()!.includes('Like a file you took down'), why()!.includes(UNLISTED), buttons()[0]]).toEqual([true, false, 'Approve (off)']);
      await pass(1000);
      await click('Approve');
      expect(decisions()).toEqual(['approve 9']);
    });

    it('nor where the list could not be had at first: it is asked for, and then said', async () => {
      srv.instead['GET /owner/queue'] = () => json(502, null);
      await visit(`/gallery/review/${fileId(9)}`);
      expect([buttons()[0], why()!.includes(UNLISTED)]).toEqual(['Approve', false]);
      srv.instead = {};
      await click('Approve');
      expect([decisions(), toast(), buttons()[0], why()!.includes(UNLISTED)]).toEqual([[], UNLISTED, 'Approve (off)', true]);
    });

    it.each<[string, () => Promise<void>, string]>([
      ['Refuse', () => click('Refuse'), 'refuse 9'],
      ['Refuse and stop', async () => { await more('Refuse and stop'); await press('Refuse and stop uploads'); }, 'refuse_ban 9'],
      ['Take down', async () => { await more('Take down'); await press('Take down for good'); }, 'block 9'],
    ])('%s looks at the file first, and sends nothing once it may be explicit', async (_, press9, sent) => {
      await visit(`/gallery/review/${fileId(9)}`);
      const view = srv.files.get(fileId(9))!;
      srv.files.set(fileId(9), { ...view, reason: 'explicit' });
      await press9();
      expect([decisions(), toast(), dialog()]).toEqual([[], CHANGED, null]);
      expect(why()).toContain('Held: may have explicit images.');
      expect(why()).toContain('Show pages');
      srv.files.set(fileId(9), view);
      await act(async () => { rows()[0]!.click(); });
      await pass(1000);
      await travel('back');
      await pass(1000);
      const since = asked();
      await press9();
      expect(decisions()).toEqual([sent]);
      expect(since().slice(0, 2)).toEqual([`GET /files/${fileId(9)}`, `POST /owner/files/${fileId(9)}`]);
    });
  });
});

describe('what asks first', () => {
  it.each([
    ['Take down for good', 'block', 'Take down for good?', 'Its pages are deleted, and the same document is turned away from now on.', 'Take down for good'],
    ["Refuse and stop this person's uploads", 'refuse_ban', "Refuse, and stop this person's uploads?", "The file is deleted, and whoever sent it can't add files any more, from a new account either. You aren't told who it is.", 'Refuse and stop uploads'],
  ])('%s', async (row, action, title, meta, button) => {
    await visit('/gallery/review');
    await more(row);
    expect([dialog()!.getAttribute('aria-label'), text('.mappop__name'), text('.mappop__meta')]).toEqual([title, title, meta]);
    expect(dialog()!.textContent).not.toContain('under 18');
    expect(buttons(dialog()!.querySelector('.mappop__actions')!)).toEqual([`${button} (off)`, 'Cancel']);
    // The second click of a double click on the row.
    await click(button);
    await click('Cancel');
    expect([decisions(), dialog(), at()]).toEqual([[], null, open(1)]);
    expect(document.activeElement).toBe(named('More'));
    await more(row);
    await press(button);
    expect([decisions(), dialog(), at()]).toEqual([[`${action} 1`], null, open(2)]);
  });

  it('Remove, of a file that is not held', async () => {
    srv.end(1, 'shown');
    await visit(`/gallery/review/files/${fileId(1)}`);
    await more('Remove');
    expect([text('.mappop__name'), text('.mappop__meta')]).toEqual(['Remove this file?', "It's deleted, but it may be uploaded again."]);
    await press('Remove');
    await pass(0);
    expect([decisions(), toast(), text('main h1')]).toEqual([['remove 1'], 'Removed.', 'This file is no longer in the gallery.']);
  });

  it('it did not get through: the dialog stays and says why', async () => {
    await visit('/gallery/review');
    srv.instead[`POST /owner/files/${fileId(1)}`] = () => json(502, null);
    await more('Take down');
    await press('Take down for good');
    expect(dialog()!.querySelector('[role="alert"]')!.textContent).toBe('Something went wrong. Please try again.');
    expect(at()).toBe(open(1));
  });
});

describe('what has been decided elsewhere while it was asked about', () => {
  const inDialog = async () => {
    await pass(500);
    await act(async () => { dialog()!.querySelector<HTMLElement>('.btn--danger')!.click(); });
    await settle();
  };

  it('a hidden file that another tab has put back among the held ones is not taken down', async () => {
    const view = srv.files.get(fileId(1))!;
    srv.files.set(fileId(1), { ...view, state: 'hidden' });
    await visit(`/gallery/review/files/${fileId(1)}`);
    await click('Take down for good');
    srv.files.set(fileId(1), view);
    await inDialog();
    expect([decisions(), toast(), buttons()]).toEqual([[], CHANGED, ['Approve (off)', 'Refuse (off)', 'More (off)']]);
  });

  it('a held file that has come into the gallery is not refused, also when that is on screen behind the question', async () => {
    await visit('/gallery/review');
    await more('Refuse and stop');
    srv.end(1, 'shown');
    await pass(61_000);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    expect(text('.gal-bar .pill')).toBe('In the gallery');
    await inDialog();
    expect([decisions(), toast(), dialog()]).toEqual([[], CHANGED, null]);
  });
});

describe('under "More"', () => {
  it('says what each one does, and the arrow keys go through them', async () => {
    await visit('/gallery/review');
    await click('More');
    await settle();
    expect(all('[role="menuitem"]').map((r) => [...r.querySelectorAll('span span')].map((s) => s.textContent))).toEqual([
      ['Change course, quarter or instructor…'],
      ['Hide for now', 'Kept out of sight until you put it back'],
      ["Refuse and stop this person's uploads", "You aren't told who it is"],
      ['Take down for good', 'Deleted, and the same document is turned away'],
    ]);
    const key = (name: string) => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); });
    const now = () => all('[role="menuitem"]').indexOf(document.activeElement as HTMLElement);
    const seen = [now()];
    for (const name of ['ArrowDown', 'End', 'ArrowDown', 'ArrowUp', 'Home']) { await key(name); seen.push(now()); }
    expect(seen).toEqual([0, 1, 3, 3, 2, 0]);
    await key('Escape');
    expect([el('[role="menu"]'), document.activeElement]).toEqual([null, named('More')]);
  });

  it('its rows wait as the buttons do, when there is news of the file while it is open', async () => {
    await visit('/gallery/review');
    await pass(61_000);
    await click('More');
    const hide = () => all('[role="menuitem"]').find((r) => r.textContent!.startsWith('Hide'))!;
    act(() => hide().focus());
    srv.change(1, { reason: 'personal' });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    expect([why()!.includes('personal'), hide().getAttribute('aria-disabled')]).toEqual([true, 'true']);
    await act(async () => { hide().click(); });
    await settle();
    // It stays open, and the focus where it was.
    expect([decisions(), document.activeElement]).toEqual([[], hide()]);
    await pass(1000);
    expect(hide().getAttribute('aria-disabled')).toBeNull();
    await act(async () => { hide().click(); });
    await settle();
    expect(decisions()).toEqual(['hide 1']);
  });

  it('Hide for now is done at once', async () => {
    await visit('/gallery/review');
    await more('Hide for now');
    expect([decisions(), toast(), at()]).toEqual([['hide 1'], 'Hidden.', open(2)]);
  });
});

describe('one that may have explicit images', () => {
  const unit5 = heldFile(2, { course: 'PSYC 60', title: 'Unit 5', reason: 'explicit', pages: 18 });
  beforeEach(() => { srv = startReview([heldFile(1), unit5, heldFile(3)]); });
  const pagesOf = (n: number) => pagesAsked().filter((c) => c.includes(fileId(n)));

  it('no page of it is asked for before Show pages, nor can it be approved; and so it is again when one comes back', async () => {
    await visit('/gallery/review');
    await click('Refuse'); // which leads to it
    await pass(5000);
    expect([at(), text('.gal-why .callout__text')]).toEqual([open(2), 'Held: may have explicit images. The pages stay blurred until you choose to see them.']);
    expect(buttons()).toEqual(['Approve (off)', 'Refuse', 'Hide', 'More']);
    act(() => el('.gal-view')!.dispatchEvent(new Event('scroll')));
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await pass(61_000);
    expect(pagesOf(2)).toEqual([]);
    expect(el('.gal-pages img')).toBeNull();
    expect(all('.gal-blur').length).toBeGreaterThan(0);

    await click('Show pages');
    await pass(200);
    expect(pagesOf(2).length).toBeGreaterThan(0);
    expect(buttons()[0]).toBe('Approve');
    expect(named('Show pages')).toBeUndefined();
    expect(el('.gal-view')!.contains(document.activeElement)).toBe(true);

    const shown = pagesOf(2).length;
    await act(async () => { rows()[1]!.click(); });
    await pass(1000);
    await act(async () => { rows()[0]!.click(); });
    await pass(5000);
    expect([at(), buttons()[0]]).toEqual([open(2), 'Approve (off)']);
    expect(pagesOf(2)).toHaveLength(shown);
    await travel('back');
    expect(at()).toBe(open(3));
    await travel('forward');
    await pass(5000);
    expect(at()).toBe(open(2));
    expect(pagesOf(2)).toHaveLength(shown);
  });

  it('Show pages does nothing for a second either: the click before was meant for another file', async () => {
    await visit('/gallery/review');
    await click('Refuse');
    await click('Show pages');
    await pass(500);
    expect(pagesOf(2)).toEqual([]);
  });

  it('opened at its address, before the list is there', async () => {
    const slow = later(200, { held: srv.held, heldTotal: 3, reports: [], reportsTotal: 2 });
    srv.instead['GET /owner/queue'] = slow.come;
    await visit(`/gallery/review/${fileId(2)}`, 5000);
    expect(why()).toContain('Held: may have explicit images.');
    expect(buttons()).toEqual(['Approve (off)', 'Refuse', 'Hide', 'More']);
    await slow.let();
    expect(pagesOf(2)).toEqual([]);
  });

  describe('opened again after Claude has looked at it once more', () => {
    beforeEach(() => { srv = startReview([heldFile(1, { reason: 'unavailable' }), heldFile(2), heldFile(3)]); });
    /** Open, another one, "Check it again". */
    async function checkAgain() {
      await visit('/gallery/review');
      expect(pagesOf(1).length).toBeGreaterThan(0);
      await act(async () => { rows()[1]!.click(); });
      await pass(1000);
      await click('Check it again');
    }
    const answer = (more: Partial<FileView>) => ({ ...srv.files.get(fileId(1))!, ...more });

    it.each<[string, string, boolean]>([['explicit', 'explicit', false], ['another reason', 'exam', true]])(
      'no page is asked for on what was known before; %s', async (_, reason, comes) => {
        await checkAgain();
        const before = pagesOf(1).length;
        const slow = later(200, answer({ reason }));
        srv.held = [heldFile(1, { reason }), ...srv.held];
        srv.instead[`GET /files/${fileId(1)}`] = slow.come;
        await travel('back');
        await pass(5000);
        expect([at(), heading(), pagesOf(1).length]).toEqual([open(1), 'Lecture 1', before]);
        await slow.let();
        await pass(5000);
        expect(pagesOf(1).length > before).toBe(comes);
        expect(all('.gal-blur').length > 0).toBe(!comes);
      },
    );

    it('nor while it is being looked at, which it says; and they come by themselves after that', async () => {
      await checkAgain();
      const before = pagesOf(1).length;
      srv.files.set(fileId(1), answer({ state: 'checking', reason: null }));
      await travel('back');
      await pass(20_000);
      expect([text('.gal-bar .pill'), why(), pagesOf(1).length]).toEqual(['Being checked', "Claude is checking it. Its pages come up once that's done.", before]);
      srv.files.set(fileId(1), answer({ state: 'shown' }));
      await pass(5000);
      await pass(200);
      expect([text('.gal-bar .pill'), why(), pagesOf(1).length > before]).toEqual(['In the gallery', null, true]);
    });

    it('nor when that cannot be found out: it says so, and can be tried again', async () => {
      await checkAgain();
      const before = pagesOf(1).length;
      srv.instead[`GET /files/${fileId(1)}`] = () => json(502, null);
      await travel('back');
      await pass(5000);
      expect([text('main h1'), pagesOf(1).length]).toEqual(['Something went wrong. Please try again.', before]);
      srv.instead = {};
      await click('Try again');
      await pass(200);
      expect([heading(), pagesOf(1).length > before]).toEqual(['Lecture 1', true]);
    });
  });

  it('is one as well while the list is from before: the file counts, with the way to its pages and what to do', async () => {
    const old = { held: [heldFile(1), { ...unit5, reason: 'unavailable' }, heldFile(3)], heldTotal: 3, reports: [], reportsTotal: 2 };
    const slow = later(200, { ...old, held: srv.held });
    let times = 0;
    srv.instead['GET /owner/queue'] = () => (times++ ? slow.come() : json(200, old));
    await visit(`/gallery/review/${fileId(2)}`);
    const full = ['Held: may have explicit images.', 'Show pages', 'What to do'];
    expect(full.filter((part) => why()!.includes(part))).toEqual(full);
    // And it is asked for again.
    expect(times).toBe(2);
    await slow.let();
    expect([text('[aria-current="true"] .gal-item__why'), times]).toEqual(['May have explicit images', 2]);
  });

  it('approved, while its uploader is asked about it, What to do does not offer to hide it, which cannot be done then', async () => {
    srv.end(2, 'hidden');
    srv.files.set(fileId(2), { ...srv.files.get(fileId(2))!, state: 'asking' });
    await visit(`/gallery/review/files/${fileId(2)}`);
    await click('What to do');
    expect(buttons(dialog()!.querySelector('.mappop__actions')!)).toEqual(['Open report.cybertip.org']);
  });

  it.each(['refused', 'blocked'] as const)('%s, it has no pages to show, and nothing to hide', async (state) => {
    srv.end(2, 'hidden');
    srv.files.set(fileId(2), { ...srv.files.get(fileId(2))!, state });
    await visit(`/gallery/review/files/${fileId(2)}`, 5000);
    expect([heading(), named('Show pages'), named('What to do'), named('Hide'), pagesOf(2)]).toEqual(['Unit 5', undefined, undefined, undefined, []]);
  });

  it('Take down of a hidden one that is by now held, and may be explicit: nothing is sent before that has been said', async () => {
    srv.files.set(fileId(1), { ...srv.files.get(fileId(1))!, state: 'hidden' });
    await visit(`/gallery/review/files/${fileId(1)}`);
    srv.change(1, { reason: 'explicit' });
    await click('Take down for good');
    expect(text('[role="dialog"] .callout')).toBeNull();
    await pass(500);
    await act(async () => { dialog()!.querySelector<HTMLElement>('.btn--danger')!.click(); });
    await settle();
    expect([decisions(), toast(), dialog(), text('.gal-bar .pill')]).toEqual([[], CHANGED, null, null]);
    await pass(1000);
    await more('Take down');
    expect(text('[role="dialog"] .callout')).toBe(UNDER_18);
  });

  it('is one as well when only the list has learned of it', async () => {
    const before = { ...srv.files.get(fileId(2))!, reason: 'exam' };
    srv.instead[`GET /files/${fileId(2)}`] = () => json(200, before);
    await visit('/gallery/review');
    await act(async () => { rows()[1]!.click(); });
    await pass(5000);
    expect([heading(), buttons()[0], pagesOf(2)]).toEqual(['Unit 5', 'Approve (off)', []]);
    await click('Refuse');
    expect([text('.mappop__name'), decisions()]).toEqual(['Refuse and delete it?', []]);
  });

  it('nor when it turns out to be one while it is open', async () => {
    await visit('/gallery/review');
    const before = pagesOf(1).length;
    srv.change(1, { reason: 'explicit' });
    await click('Approve');
    expect([decisions(), toast(), why()!.startsWith('Held: may have explicit images.')]).toEqual([[], CHANGED, true]);
    expect([buttons()[0], el('.gal-pages img')]).toEqual(['Approve (off)', null]);
    await pass(5000);
    expect(pagesOf(1)).toHaveLength(before);
  });

  it('is not deleted by one click where another tab has learned that it is one', async () => {
    await visit('/gallery/review');
    srv.change(1, { reason: 'explicit' });
    await click('Refuse');
    expect([decisions(), toast()]).toEqual([[], CHANGED]);
    await pass(900);
    await click('Refuse');
    expect([dialog(), decisions()]).toEqual([null, []]);
    await pass(100);
    await click('Refuse');
    expect(text('.mappop__name')).toBe('Refuse and delete it?');
    expect(decisions()).toEqual([]);
  });

  it('learned of while the question is open: the sentence comes, and the button waits until it can have been read', async () => {
    await visit('/gallery/review');
    await more('Take down');
    await pass(61_000);
    srv.change(1, { reason: 'explicit' });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    expect(text('[role="dialog"] .callout')).toBe(UNDER_18);
    await click('Take down for good');
    expect(decisions()).toEqual([]);
    await press('Take down for good');
    expect(decisions()).toEqual(['block 1']);
  });

  it('hidden, it is blurred as well', async () => {
    srv.end(2, 'hidden');
    await visit(`/gallery/review/files/${fileId(2)}`, 5000);
    expect([text('.gal-bar .pill'), text('.gal-why .callout__text')]).toEqual(['Hidden', 'May have explicit images. The pages stay blurred until you choose to see them.']);
    expect(pagesOf(2)).toEqual([]);
    await more('Remove');
    expect(text('[role="dialog"] .callout')).toBe(UNDER_18);
  });

  it('Refuse asks first, and offers to hide it before that', async () => {
    await visit(`/gallery/review/${fileId(2)}`);
    await click('Refuse');
    expect([text('.mappop__name'), text('.mappop__meta'), text('[role="dialog"] .callout')]).toEqual(['Refuse and delete it?', "It's deleted right away.", UNDER_18]);
    await pass(500);
    expect(buttons(dialog()!.querySelector('.mappop__actions')!)).toEqual(['Hide it instead', 'Refuse and delete']);
    await click('Close');
    expect(decisions()).toEqual([]);
    await click('Refuse');
    await press('Hide it instead');
    expect([decisions(), at()]).toEqual([['hide 2'], open(3)]);
  });

  it.each(["Refuse and stop this person's uploads", 'Take down for good'])('%s says that it must not be deleted either', async (row) => {
    await visit(`/gallery/review/${fileId(2)}`);
    await more(row);
    expect(text('[role="dialog"] .callout')).toBe(UNDER_18);
  });

  it('What to do says it word for word, hides the file, and leads on to the report', async () => {
    await visit(`/gallery/review/${fileId(2)}`);
    expect(text('.callout__hint')).toBe("If anyone in them could be under 18: don't open them and don't delete them. Hide the file and report it to NCMEC. What to do");
    await click('What to do');
    expect(text('.mappop__name')).toBe('If anyone in it could be under 18');
    expect(all('[role="dialog"] ol li').map((li) => li.textContent)).toEqual([
      "Don't open the pages again. Don't copy, download or send them.",
      "Don't delete the file. Hide it: then only you can open it, and nothing of it is deleted.",
      'Report it at report.cybertip.org, the CyberTipline of the National Center for Missing & Exploited Children. US law requires this.',
      'After the report, leave the file hidden. The law says how long it has to be kept: at present one year.',
    ]);
    expect(el('[role="dialog"] ol a')).toBeNull();
    const link = named('Open report.cybertip.org')!;
    expect(['href', 'target', 'rel'].map((a) => link.getAttribute(a))).toEqual(['https://report.cybertip.org', '_blank', 'noopener noreferrer']);
    await press('Hide this file');
    // It stays: the report is still to be made.
    expect([decisions(), dialog()!.querySelector('[role="status"]')!.textContent, at()]).toEqual([['hide 2'], "It's hidden. Only you can open it.", open(2)]);
    expect([named('Hide this file'), document.activeElement]).toEqual([undefined, named('Open report.cybertip.org')]);
    await click('Close');
    expect([dialog(), at()]).toEqual([null, open(3)]);
    expect(pagesOf(2)).toEqual([]);
  });
});

describe('the same document elsewhere', () => {
  const elsewhere = (n: number, more: Partial<Elsewhere> = {}): Elsewhere => ({
    id: fileId(n), course: 'MATH 20D', quarter: 'FA26', kind: 'slides', title: 'Lecture 2: Direction fields', instructors: ['Dana Whitfield'], ...more,
  });
  const two = [elsewhere(21), elsewhere(22, { quarter: 'WI27', instructors: ['Marcus Oyelaran'] })];
  beforeEach(() => { for (const f of two) srv.files.set(f.id, { ...srv.files.get(fileId(1))!, ...f, state: 'shown' }); });
  const listed = () => all('.gal-also li').map((li) => [...li.querySelectorAll('p, button')].map((p) => p.textContent));

  it('after taking down each has a button of its own, and goes out of the list; the next file opens when it is empty', async () => {
    srv.also = [{ alsoShown: two }];
    await visit('/gallery/review');
    await more('Take down');
    await press('Take down for good');
    expect([text('.mappop__name'), text('.mappop__meta')]).toEqual(['Taken down', 'The same slides are still in the gallery in two other places. Take those down too?']);
    expect(listed()).toEqual([
      ['Lecture 2: Direction fields', 'MATH 20D, 2026 Fall, Dana Whitfield', 'Take down'],
      ['Lecture 2: Direction fields', 'MATH 20D, 2027 Winter, Marcus Oyelaran', 'Take down'],
    ]);
    // The file itself has gone, and is still behind the question.
    await pass(61_000);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    expect([dialog() !== null, heading(), at()]).toEqual([true, 'Lecture 1', open(1)]);

    const first = () => el('.gal-also button') as HTMLButtonElement;
    await act(async () => { first().click(); });
    await settle();
    expect(decisions()).toEqual(['block 1', 'block 21']);
    expect([listed().map(([, where]) => where), text('.mappop__meta')]).toEqual([['MATH 20D, 2027 Winter, Marcus Oyelaran'], 'The same slides are still in the gallery in one other place. Take that one down too?']);
    // The other one has come to where the button was.
    expect(off(first())).toBe(true);
    await act(async () => { first().click(); });
    await pass(1000);
    expect(decisions()).toHaveLength(2);
    await act(async () => { first().click(); });
    await settle();
    expect([decisions(), dialog(), at()]).toEqual([['block 1', 'block 21', 'block 22'], null, open(2)]);
  });

  it('after hiding it offers to hide them; Leave them closes, and goes on', async () => {
    srv.also = [{ alsoShown: two }];
    await visit('/gallery/review');
    await more('Hide');
    // The dialog says it, and what is said at the foot would lie over its button on a phone.
    expect([text('.mappop__name'), listed()[0]![2], toast()]).toEqual(['Hidden', 'Hide', null]);
    await press('Leave them');
    expect([decisions(), dialog(), at()]).toEqual([['hide 1'], null, open(2)]);
  });

  it('the second half of a double click does not close it, wherever it lands', async () => {
    srv.also = [{ alsoShown: two }];
    await visit('/gallery/review');
    await more('Hide');
    const ways = [
      () => el('.mappop__backdrop')!.click(),
      () => named('Leave them')!.click(),
      () => named('Close')!.click(),
      () => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
    ];
    await pass(250);
    expect(off(named('Leave them')!)).toBe(true);
    for (const way of ways) await act(async () => way());
    expect([dialog() !== null, listed().length, at()]).toEqual([true, 2, open(1)]);
    await pass(250);
    await act(async () => ways[0]!());
    expect([dialog(), at()]).toEqual([null, open(2)]);
  });

  it('one that has changed meanwhile goes out of the list with a word, and one that is found by the way joins it', async () => {
    srv.also = [{ alsoShown: two }];
    await visit('/gallery/review');
    await more('Hide');
    await pass(1000);
    srv.instead[`POST /owner/files/${fileId(21)}`] = () => json(409, { error: 'wrong_state' });
    await act(async () => { el('.gal-also button')!.click(); });
    await settle();
    expect([toast(), text('[role="dialog"] [role="alert"]'), listed()]).toEqual([
      null, CHANGED, [['Lecture 2: Direction fields', 'MATH 20D, 2027 Winter, Marcus Oyelaran', 'Hide']],
    ]);
    await pass(1000);
    srv.also = [{ alsoShown: [elsewhere(23, { course: 'MATH 20E' }), two[0]!] }];
    await act(async () => { el('.gal-also button')!.click(); });
    await settle();
    expect(listed().map(([, where]) => where)).toEqual(['MATH 20E, 2026 Fall, Dana Whitfield']);
  });

  it('Allow it again is done at once, and offers to allow the copies that still stand in the way', async () => {
    srv.end(1, 'shown');
    for (const id of [fileId(1), ...two.map((f) => f.id)]) srv.files.set(id, { ...srv.files.get(id)!, state: 'blocked' });
    srv.also = [{ alsoBlocked: two }];
    await visit(`/gallery/review/files/${fileId(1)}`);
    expect([text('.gal-bar .pill'), buttons()]).toEqual(['Taken down', ['Allow it again']]);
    await click('Allow it again');
    expect([decisions(), toast()]).toEqual([['remove 1'], null]); // the dialog says it
    expect([text('.mappop__name'), text('.mappop__meta')]).toEqual([
      'Still taken down', "The same document is still taken down in two other places, so it can't come back yet. Allow those too?",
    ]);
    expect(listed().map((row) => row[2])).toEqual(['Allow', 'Allow']);
    srv.also = [{ alsoBlocked: [two[1]!] }, { alsoBlocked: [] }];
    for (const left of [1, 0]) {
      await pass(1000);
      await act(async () => { el('.gal-also button')!.click(); });
      await settle();
      expect(listed()).toHaveLength(left);
      if (left) expect(toast()).toBeNull();
    }
    expect([decisions(), dialog(), toast()]).toEqual([['remove 1', 'remove 21', 'remove 22'], null, 'It may be uploaded again.']);
  });

  it('an answer that comes when another file is open says that there are more', async () => {
    const slow = later(200, { state: 'hidden', alsoShown: two });
    await visit('/gallery/review');
    srv.instead[`POST /owner/files/${fileId(1)}`] = slow.come;
    await more('Hide');
    await act(async () => { rows()[1]!.click(); });
    await slow.let();
    expect([dialog(), at(), toast()]).toEqual([null, open(2), 'Lecture 1, CSE 12: Hidden. The same slides are still in the gallery in two other places.']);
  });
});

describe('the ones Claude could not check', () => {
  it('are sent to it again, all at once', async () => {
    srv = startReview([...Array.from({ length: 12 }, (_, i) => heldFile(i + 1, { reason: 'unavailable' })), heldFile(13)], 0);
    await visit('/gallery/review');
    expect(text('.gal-recheck p')).toBe("Claude couldn't check 12 files.");
    const since = asked();
    await click('Check them again');
    expect(since().slice(0, 2)).toEqual(['POST /owner/recheck', 'GET /owner/queue']);
    expect([rows().length, el('.gal-recheck'), badge(), at(), toast()]).toEqual([1, null, '1', open(13), '12 files are being checked again.']);
    expect(document.activeElement).not.toBe(document.body);
  });

  it('one is one; and nobody is told of none', async () => {
    srv = startReview([heldFile(1, { reason: 'unavailable' }), heldFile(2)]);
    await visit(`/gallery/review/${fileId(2)}`);
    expect(text('.gal-recheck p')).toBe("Claude couldn't check 1 file.");
    srv.instead['POST /owner/recheck'] = () => json(502, null);
    await click('Check it again');
    expect([toast(), rows().length]).toEqual(['Something went wrong. Please try again.', 2]);
    srv.instead = {};
    await click('Check it again');
    // The file one is at is none of them.
    expect([toast(), at(), el('.gal-recheck')]).toEqual(['1 file is being checked again.', open(2), null]);
    expect(document.activeElement).toBe(el('.rail__scroll'));
  });
});

describe('moving it', () => {
  it('makes way for the sign-in when the session has ended, one dialog at a time, and is there again after it', async () => {
    await visit('/gallery/review');
    await more('Change course');
    srv.who = null;
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await pass(1000);
    const open = () => [...document.body.querySelectorAll('[role="dialog"]')].map((d) => d.getAttribute('aria-label') ?? d.querySelector('h1, h2')!.textContent);
    expect(open()).toEqual(['Sign in to TritonPlan']);
    expect(dialog()!.contains(document.activeElement)).toBe(true);
    srv.who = ANA;
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await pass(1000);
    expect(open()).toEqual(['Change where it belongs']);
  });

  it('has the fields of an upload, filled in, and saves them; the file stays open', async () => {
    srv = startReview([heldFile(1, { reason: 'unsure', question: { quarter: { said: 'WI27' } } }), heldFile(2)]);
    await visit('/gallery/review');
    expect(why()).toBe("Held: the document says 2027 Winter, and whoever sent it can't be asked any more. Change it, or approve it as it is.");
    await more('Change course');
    expect([text('.mappop__name'), text('.mappop__meta')]).toEqual(['Change where it belongs', 'Lecture 1']);
    expect([field('Course').value, named('Remove Theo Lindqvist') !== undefined, field('Title').value]).toEqual(['CSE 12', true, 'Lecture 1']);
    expect(dialog()!.textContent).toContain('2026 Fall');
    await type(field('Title'), '  ');
    await click('Save');
    expect([srv.sent, dialog()!.querySelector('.field__error')!.textContent, document.activeElement]).toEqual([[], 'Give each file a title, like Lecture 3.', field('Title')]);
    await type(field('Course'), 'cse15l');
    await type(field('Title'), 'Week 1');
    await click('Save');
    await pass(0);
    expect(srv.sent).toEqual([{
      id: fileId(1), action: 'move', placement: { course: 'CSE 15L', quarter: 'FA26', kind: 'slides', instructors: ['Theo Lindqvist'], title: 'Week 1' },
    }]);
    expect([dialog(), toast(), at(), heading(), text('.gal-bar__meta')]).toEqual([null, 'Changed.', open(1), 'Week 1', 'CSE 15L slides, 2026 Fall, Theo Lindqvist, 8 pages']);
    expect(why()).toContain("Claude wasn't sure");
    await pass(1000);
    await click('Approve');
    expect(decisions()).toEqual(['move 1', 'approve 1']);
  });

  it('a syllabus has no title to change, and what the server will not take is said there', async () => {
    srv = startReview([heldFile(1, { kind: 'syllabus', title: null })]);
    await visit('/gallery/review');
    await more('Change course');
    expect(field('Title')).toBeNull();
    srv.instead[`POST /owner/files/${fileId(1)}`] = () => json(400, { error: 'bad_quarter' });
    await click('Save');
    expect(dialog()!.querySelector('[role="alert"]')!.textContent).toBe('Choose a quarter.');
  });
});

it('what strangers have written is shown as they typed it, and leads nowhere', async () => {
  const title = '<b>Free</b> https://evil.example/x me@evil.example';
  const name = 'Eve <img src=x onerror=alert(1)> www.evil.example';
  const it = { title, instructors: [name] };
  srv = startReview([
    heldFile(1, { ...it, reason: 'like_blocked', like: { state: 'blocked', course: 'CSE 12', quarter: 'FA26', kind: 'slides', title }, question: { instructor: { missing: name } } }),
    heldFile(2),
  ]);
  srv.also = [{ alsoShown: [{ ...it, id: fileId(8), course: 'CSE 12', quarter: 'FA26', kind: 'slides' }] }];
  await visit('/gallery/review');
  const links = () => all('a').map((a) => a.getAttribute('href')!).filter((href) => !href.startsWith('/') || href.includes('evil'));
  const clean = () => [document.body.querySelectorAll('b, img[src="x"]').length, links()];
  expect([heading(), rows()[0]!.querySelector('p')!.textContent]).toEqual([title, title]);
  expect(text('.gal-bar__meta')).toContain(name);
  expect([why()!.includes(title), why()!.includes(name)]).toEqual([true, true]);
  expect(clean()).toEqual([0, []]);
  await more('Change course');
  expect([text('.mappop__meta'), field('Title').value]).toEqual([title, title]);
  expect(clean()).toEqual([0, []]);
  await click('Close');
  await more('Hide');
  expect(text('.gal-also p')).toBe(title);
  expect(clean()).toEqual([0, []]);
});

it('nobody but the owner is asked anything of it', async () => {
  srv.who = SAM;
  srv.owner = false;
  await visit('/gallery/review');
  expect(window.location.pathname).toBe('/gallery');
  expect(srv.calls.filter((c) => c.includes('/owner/'))).toEqual([]);
});
