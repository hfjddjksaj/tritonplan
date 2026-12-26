/** A file's own page while the owner's part of it is on its way, and when it does not come. */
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

const state = () => [named('Report this file') !== undefined, srv.calls.filter((c) => c.includes('/pages/')).length];

it('has Report in its place, and asks for no page of a file that may be explicit', async () => {
  await openGallery(root, `/gallery/f/${fileId(1)}`);
  await pass(2000);
  expect(state()).toEqual([true, 0]);
  // Nor, while only the owner's part can tell, of one that is held.
  await act(async () => go({ page: 'file', id: fileId(2) }));
  await pass(2000);
  expect(state()).toEqual([true, 0]);

  await act(async () => chunk.fail());
  await pass(2000);
  // Without it the page is as it was before there was any: a held file has its pages, an explicit one does not.
  expect(state()[0]).toBe(true);
  expect(state()[1]).toBeGreaterThan(0);
  const shown = state()[1];
  await act(async () => go({ page: 'file', id: fileId(1) }));
  await pass(2000);
  expect(state()).toEqual([true, shown]);
});
