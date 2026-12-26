/** A file's own page while the owner's part of it is on its way, and when it does not come. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { resetAnswersForTests } from '../../lib/gallery/answers';
import { go } from '../../lib/gallery/nav';
import { resetTabForTests } from '../../lib/gallery/tab';
import { resetLocalAppearanceForTests } from '../../lib/skins/local';
import { nav } from '../../lib/nav';
import { fileId, heldFile, layOut, pass, startReview, type Review } from '../../test/gallery-review';
import { click, named, onAPhone, openGallery } from '../../test/gallery-uploads';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const chunk = vi.hoisted(() => {
  let fail!: () => void;
  const come = new Promise<never>((_, reject) => { fail = () => reject(new Error('not there')); });
  return { come, fail: () => fail() };
});
vi.mock('./review/OwnerFile', () => chunk.come);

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

const missing = (where: string) => [...container.querySelectorAll(`${where} [role="alert"]`)].map((e) => e.textContent);
const state = () => [named('Report this file') !== undefined, srv.calls.filter((c) => c.includes('/pages/')).length];

it('has Report in its place, then says that the buttons are missing, and asks for no page of a file that may be explicit', async () => {
  await openGallery(root, `/gallery/f/${fileId(1)}`);
  await pass(2000);
  expect(state()).toEqual([true, 0]);
  expect(container.querySelector('.gal-paper')).toBeNull(); // what it says over them would push them down
  // Nor, while only the owner's part can tell, of one that is held.
  await act(async () => go({ page: 'file', id: fileId(2) }));
  await pass(2000);
  expect(state()).toEqual([true, 0]);

  await act(async () => chunk.fail());
  await pass(2000);
  // Without it a held file has its pages all the same, an explicit one does not.
  expect(state()[0]).toBe(false);
  expect(state()[1]).toBeGreaterThan(0);
  expect(missing('.gal-bar')).toEqual(["The buttons for this file didn't load."]);
  const reload = vi.spyOn(nav, 'reload').mockImplementation(() => {});
  await click('Reload the page');
  expect(reload).toHaveBeenCalledTimes(1);
  const shown = state()[1];
  await act(async () => go({ page: 'file', id: fileId(1) }));
  await pass(2000);
  expect(state()).toEqual([false, shown]);
  expect(missing('.gal-bar')).toHaveLength(1);

  // A phone's bar has no room for it.
  act(() => root.unmount());
  root = createRoot(container);
  onAPhone();
  await openGallery(root, `/gallery/f/${fileId(1)}`);
  await pass(2000);
  expect([missing('.gal-bar'), missing('.gal-slot'), named('Reload the page') !== undefined, state()]).toEqual([
    [], ["The buttons for this file didn't load."], true, [false, shown],
  ]);
});
