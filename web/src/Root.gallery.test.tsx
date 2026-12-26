import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root as ReactRoot } from 'react-dom/client';
import Root from './Root';
import { BRIDGE_SOURCE, DEFERRED_ADDS_KEY, installBridgeHub, resetBridgeHubForTests, subscribeBridge } from './lib/bridge';
import { makeCourse } from './lib/fixtures';
import { nav } from './lib/nav';
import { hushCaughtErrors } from './test/boundary';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// A deploy has replaced the files while this page was open: the gallery's chunk is no longer there.
vi.mock('./components/gallery/GalleryApp', () => { throw new Error('Failed to fetch dynamically imported module'); });

let container: HTMLDivElement;
let root: ReactRoot;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  window.history.replaceState(null, '', '/gallery/MATH-20D');
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  resetBridgeHubForTests();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

const render = () => hushCaughtErrors(async () => {
  await act(async () => root.render(<Root />));
  for (let i = 0; i < 100 && !container.querySelector('h1'); i++) await act(() => new Promise<void>((r) => { setTimeout(r, 5); }));
});

it('the gallery cannot be loaded: offers to load the page again', async () => {
  const reload = vi.spyOn(nav, 'reload').mockImplementation(() => {});
  await render();
  expect(container.querySelector('h1')!.textContent).toBe('Something went wrong. Reload to continue.');
  act(() => container.querySelector('button')!.click());
  expect(reload).toHaveBeenCalledTimes(1);
  expect(window.location.pathname).toBe('/gallery/MATH-20D');
});

it('nor can it lose a course that waits for the planner: one opened in another tab has it', async () => {
  const add = { source: BRIDGE_SOURCE, type: 'plan-add', version: 1, payload: { course: makeCourse('MATH-20D'), selectedOptionId: 'o' } };
  localStorage.setItem(DEFERRED_ADDS_KEY, JSON.stringify([add]));
  installBridgeHub();
  await render();
  expect(container.querySelector('h1')!.textContent).toBe('Something went wrong. Reload to continue.');
  // This tab is closed, and what was its own is gone.
  resetBridgeHubForTests();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  installBridgeHub();
  const taken = vi.fn();
  subscribeBridge(['plan-add'], taken);
  expect(taken.mock.calls).toEqual([[add]]);
});
