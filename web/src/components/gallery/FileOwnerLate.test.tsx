/** A file's own page when the owner's part of it takes long. In a file of its own: that part is asked for once for each page load. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { resetAnswersForTests } from '../../lib/gallery/answers';
import { go } from '../../lib/gallery/nav';
import { resetTabForTests } from '../../lib/gallery/tab';
import { resetLocalAppearanceForTests } from '../../lib/skins/local';
import { fileId, heldFile, layOut, pass, startReview, type Review } from '../../test/gallery-review';
import { named, openGallery } from '../../test/gallery-uploads';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const chunk = vi.hoisted(() => {
  let arrive!: () => void;
  const come = new Promise<void>((resolve) => { arrive = resolve; });
  return { asked: 0, come, arrive: () => arrive() };
});
vi.mock('./review/OwnerFile', async (original) => {
  chunk.asked++;
  await chunk.come;
  return original();
});

let srv: Review;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  layOut();
  srv = startReview([heldFile(1, { reason: 'explicit' }), heldFile(2)]);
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

const pagesAsked = () => srv.calls.filter((c) => c.includes('/pages/')).length;
const state = () => ({
  busy: container.querySelector('.gal-view')!.getAttribute('aria-busy'),
  loading: container.querySelector('.gal-wait')?.textContent ?? null,
  sheets: container.querySelectorAll('.gal-paper').length > 0,
  missing: [...container.querySelectorAll('.gal-bar [role="alert"]')].map((e) => e.textContent),
});

it('nobody but the owner waits for it, or asks for it', async () => {
  srv.owner = false;
  srv.end(2, 'shown');
  await openGallery(root, `/gallery/f/${fileId(2)}`);
  await pass(1000);
  const there = { busy: 'false', loading: null, sheets: true, missing: [] };
  expect([state(), pagesAsked() > 0]).toEqual([there, true]);
  await pass(11_000);
  expect([state(), chunk.asked]).toEqual([there, 0]);
});

it('is waited for in so many words, counts as missing after 10 s, and takes its place when it comes after all', async () => {
  await openGallery(root, `/gallery/f/${fileId(2)}`);
  await pass(9_900);
  expect([state(), pagesAsked()]).toEqual([{ busy: 'true', loading: 'Loading…', sheets: false, missing: [] }, 0]);

  await pass(200);
  expect(state()).toEqual({ busy: 'false', loading: null, sheets: true, missing: ["The buttons for this file didn't load."] });
  await pass(1000);
  const asked = pagesAsked();
  expect(asked).toBeGreaterThan(0);
  await act(async () => go({ page: 'file', id: fileId(1) }));
  await pass(2000);
  expect([state().missing.length, pagesAsked()]).toEqual([1, asked]);

  await act(async () => chunk.arrive());
  await vi.waitFor(() => expect(named('Approve')).toBeDefined());
  await pass(2000);
  expect(state()).toEqual({ busy: 'false', loading: null, sheets: true, missing: [] });
  expect([pagesAsked(), chunk.asked]).toEqual([asked, 1]); // one that may be explicit stays covered
  await act(async () => go({ page: 'file', id: fileId(2) }));
  await pass(2000);
  expect([named('Approve') !== undefined, pagesAsked() > asked]).toEqual([true, true]);
});
