/** A file's own page as the gallery's owner has it, and as everybody else does. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { resetAnswersForTests } from '../../lib/gallery/answers';
import { go } from '../../lib/gallery/nav';
import { resetTabForTests } from '../../lib/gallery/tab';
import { resetLocalAppearanceForTests } from '../../lib/skins/local';
import { fileId, heldFile, layOut, pass, startReview, type Review } from '../../test/gallery-review';
import { click, controls, json, named, onAPhone, openGallery, settle } from '../../test/gallery-uploads';
import './review/OwnerFile';
import './review/ReviewPage';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** What the pages are given, render by render: a page that may not be asked for must not be, however briefly. */
const given = vi.hoisted(() => [] as [string, boolean][]);
vi.mock('./Pages', async (original) => {
  const real = await original<typeof import('./Pages')>();
  return {
    ...real,
    Pages: (props: Parameters<typeof real.Pages>[0]) => {
      given.push([props.file.id, props.withheld === true]);
      return <real.Pages {...props} />;
    },
  };
});

let srv: Review;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date('2027-01-15T12:00:00Z') });
  layOut();
  srv = startReview([heldFile(1), heldFile(2, { reason: 'explicit' }), heldFile(3)]);
  srv.end(3, 'shown');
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

async function visit(n: number) {
  await openGallery(root, `/gallery/f/${fileId(n)}`);
  await pass(1000);
  await pass(1000);
}
const el = (selector: string) => document.body.querySelector<HTMLElement>(selector);
const text = (selector: string) => el(selector)?.textContent ?? null;
const acts = () => (el('.gal-acts') ? controls(el('.gal-acts')!).map((c) => c.getAttribute('aria-label') ?? c.textContent) : null);
const pagesAsked = () => srv.calls.filter((c) => c.includes('/pages/')).length;
const pagesShown = () => document.querySelectorAll('.gal-paper img').length;
const report = () => named('Report this file') !== undefined;
async function confirm(name: string) {
  await pass(500);
  await act(async () => { controls(el('[role="dialog"]')!).find((c) => c.textContent === name)!.click(); });
  await pass(1000);
}

describe('for the owner', () => {
  it('has the state and the buttons where others have Report', async () => {
    await visit(3);
    expect([text('.gal-bar .pill'), acts(), report(), el('.gal-why')]).toEqual(['In the gallery', ['Take down for good', 'Hide', 'More'], false, null]);
    expect(pagesAsked()).toBeGreaterThan(0);
  });

  it('shows the new state and its buttons after an action', async () => {
    await visit(3);
    await click('Hide');
    await pass(1000);
    expect([text('.gal-bar .pill'), acts()]).toEqual(['Hidden', ['Put back', 'Take down for good', 'More']]);
  });

  it('a held one says why, and can be approved', async () => {
    await visit(1);
    expect([text('.gal-bar .pill'), acts()]).toEqual(['Held', ['Approve', 'Refuse', 'More']]);
    expect(text('.gal-why')).toContain('Held: looks like an exam or homework.');
    expect(pagesAsked()).toBeGreaterThan(0);
    await click('Approve');
    await pass(1000);
    expect([text('.gal-bar .pill'), el('.gal-why'), report()]).toEqual(['In the gallery', null, false]);
  });

  it('a held one that may be explicit has no page asked for until the owner chooses to see them', async () => {
    await visit(2);
    expect([pagesAsked(), text('.gal-why strong')]).toEqual([0, 'Held: may have explicit images.']);
    await click('Show pages');
    await pass(1000);
    expect(pagesAsked()).toBeGreaterThan(0);
  });

  it('after Take down says what happened and offers All courses', async () => {
    await visit(3);
    await click('Take down for good');
    await confirm('Take down for good');
    expect([text('main h1'), named('All courses') !== undefined, acts()]).toEqual(['Taken down.', true, null]);
  });

  it('after Remove as well', async () => {
    await visit(3);
    await click('More');
    await act(async () => { [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((r) => r.textContent!.startsWith('Remove'))!.click(); });
    await settle();
    await confirm('Remove');
    expect([text('main h1'), named('All courses') !== undefined]).toEqual(['Removed.', true]);
  });

  it('has the buttons at the foot on a phone, and the number of the page over them', async () => {
    onAPhone();
    await visit(3);
    expect(controls(el('.gal-foot')!).map((c) => c.textContent)).toEqual(['Take down for good', 'Hide']);
    expect(text('.gal-count')).toMatch(/^\d of 8$/);
  });
  it('on a phone the state is under the name, before the course; on a computer it is not', async () => {
    await visit(3);
    expect([el('.gal-bar__meta .pill'), text('.gal-bar .pill')]).toEqual([null, 'In the gallery']);
    act(() => root.unmount());
    root = createRoot(container);
    onAPhone();
    await visit(3);
    expect([text('.gal-bar__meta .pill'), document.querySelectorAll('.gal-bar .pill').length]).toEqual(['In the gallery', 1]);
    expect(text('.gal-bar__meta')).toMatch(/^In the galleryCSE 12, /);
  });

  describe('on a phone, what its bar cuts off', () => {
    /** What the bar has room for, and how much its two lines have to say. */
    let room: number;
    beforeEach(() => {
      onAPhone();
      room = 1000;
      const inBar = (e: HTMLElement) => e.matches('.gal-bar__title, .gal-bar__meta');
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
        return inBar(this) ? room : this.matches('.gal-pages') ? 390 : 0;
      });
      vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(function (this: Element) {
        return inBar(this as HTMLElement) ? Math.max(room, this.textContent!.length * 6) : 0;
      });
    });
    const whole = () => [...document.querySelectorAll('.gal-whole > *')].map((e) => e.textContent);

    it('stands over the pages, whole; where there is room, nothing does', async () => {
      await visit(3);
      expect(whole()).toEqual([]);
      room = 200; // the state and the course with everybody who taught it need more
      await click('Hide');
      await pass(1000);
      expect(whole()).toEqual(['CSE 12, 2026 Fall, Theo Lindqvist']);
      expect(el('.gal-whole')!.closest('.gal-slot')).not.toBeNull();
      expect(el('.gal-whole')!.getAttribute('aria-hidden')).toBe('true'); // the bar has said it
      srv.files.set(fileId(1), { ...srv.files.get(fileId(1))!, title: 'A title that is far too long for the bar of a phone' });
      await act(async () => go({ page: 'file', id: fileId(1) }));
      await pass(1000);
      expect(whole()).toEqual(['A title that is far too long for the bar of a phone', 'CSE 12, 2026 Fall, Theo Lindqvist']);
    });

    it('is the same on the page where the owner decides, with the kind and the pages', async () => {
      room = 200;
      await openGallery(root, `/gallery/review/${fileId(1)}`);
      await pass(2000);
      expect(whole()).toEqual(['CSE 12 slides, 2026 Fall, Theo Lindqvist, 8 pages']);
    });

    it('is nothing to anybody else, who has the bar alone', async () => {
      room = 20;
      srv.owner = false;
      await visit(3);
      expect(whole()).toEqual([]);
    });
  });

  it('after Hide the focus is on the name of the file, so that the keys scroll', async () => {
    await visit(3);
    await click('Hide');
    await pass(1000);
    expect(document.activeElement).toBe(el('.gal-bar h1'));
  });

  const restore = (reason: string | null) => {
    const file = () => srv.files.get(fileId(3))!;
    srv.end(3, 'hidden');
    srv.files.set(fileId(3), { ...file(), reason });
    srv.instead[`POST /owner/files/${fileId(3)}`] = () => {
      srv.files.set(fileId(3), { ...file(), state: 'held' });
      srv.held = [...srv.held, heldFile(3, { reason })];
      return json(200, { state: 'held' });
    };
  };

  it('that becomes explicit while it is open is covered at once, and nothing more is asked for', async () => {
    await visit(3);
    const had = pagesAsked();
    expect([had > 0, pagesShown() > 0]).toEqual([true, true]);
    srv.files.set(fileId(3), { ...srv.files.get(fileId(3))!, state: 'held', reason: 'explicit' });
    srv.held = [...srv.held, heldFile(3, { reason: 'explicit' })];
    given.length = 0;
    await pass(61_000);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await pass(2000);
    expect([text('.gal-bar .pill'), pagesShown(), pagesAsked(), el('.gal-blur') !== null]).toEqual(['Held', 0, had, true]);
    expect(text('.gal-why strong')).toBe('Held: may have explicit images.');
    expect(given.at(-1)).toEqual([fileId(3), true]);
  });

  it('Put back of a file that is held again keeps the pages that have come', async () => {
    restore('unsure');
    await visit(3);
    const had = pagesShown();
    expect([had > 0, pagesAsked()]).toEqual([true, had]);
    await click('Put back');
    await pass(2000);
    expect([text('.gal-bar .pill'), pagesShown(), pagesAsked()]).toEqual(['Held', had, had]);
  });

  it('Put back of one that may be explicit asks for no page by itself', async () => {
    restore('explicit');
    await visit(3);
    await click('Put back');
    await pass(2000);
    expect([text('.gal-bar .pill'), pagesAsked()]).toEqual(['Held', 0]);
  });

  it('approved with a question left, and gone later, is just no longer there', async () => {
    await visit(1);
    srv.instead[`POST /owner/files/${fileId(1)}`] = () => {
      srv.held = srv.held.filter((h) => h.id !== fileId(1));
      srv.files.set(fileId(1), { ...srv.files.get(fileId(1))!, state: 'asking' });
      return json(200, { state: 'asking' });
    };
    await click('Approve');
    await pass(61_000);
    srv.files.delete(fileId(1));
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    await pass(1000);
    expect(text('main h1')).toBe('This file is no longer in the gallery.');
  });

  it('what became of one file is not said of another that is gone', async () => {
    await visit(3);
    await click('Take down for good');
    await confirm('Take down for good');
    srv.files.delete(fileId(1));
    await act(async () => go({ page: 'file', id: fileId(1) }));
    await pass(1000);
    expect(text('main h1')).toBe('This file is no longer in the gallery.');
  });

  it('what was allowed for the pages of one file does not go for the next, not for one render', async () => {
    await visit(3);
    given.length = 0;
    await act(async () => go({ page: 'file', id: fileId(2) }));
    await pass(2000);
    const next = given.filter(([id]) => id === fileId(2)).map(([, withheld]) => withheld);
    expect([next.length > 0, next.includes(false)]).toEqual([true, false]);
  });
});

it.each([['shown'], ['held'], ['hidden']] as const)('anybody else has Report and none of this, whatever the answer says (%s)', async (state) => {
  srv.owner = false;
  srv.files.set(fileId(3), { ...srv.files.get(fileId(3))!, state });
  await visit(3);
  expect([report(), acts(), el('.gal-bar .pill'), el('.gal-why'), el('.gal-slot'), el('.gal-foot')]).toEqual([true, null, null, null, null, null]);
  expect(pagesAsked()).toBeGreaterThan(0);
  expect(srv.calls.filter((c) => c.includes('/owner/'))).toEqual([]);
});

it('nor has anybody else on a phone: Report is in the bar, and under the name only where the file belongs', async () => {
  onAPhone();
  srv.owner = false;
  await visit(3);
  expect([report(), acts(), el('.gal-bar .pill'), el('.gal-slot'), el('.gal-foot')]).toEqual([true, null, null, null, null]);
  expect(el('.gal-bar__meta')!.innerHTML).toBe('CSE 12, 2026 Fall, Theo Lindqvist');
});
