import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root as ReactRoot } from 'react-dom/client';
import Root from './Root';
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
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

it('the gallery cannot be loaded: offers to load the page again', async () => {
  const reload = vi.spyOn(nav, 'reload').mockImplementation(() => {});
  await hushCaughtErrors(async () => {
    await act(async () => root.render(<Root />));
    for (let i = 0; i < 100 && !container.querySelector('h1'); i++) await act(() => new Promise<void>((r) => { setTimeout(r, 5); }));
  });
  expect(container.querySelector('h1')!.textContent).toBe('Something went wrong. Reload to continue.');
  act(() => container.querySelector('button')!.click());
  expect(reload).toHaveBeenCalledTimes(1);
  expect(window.location.pathname).toBe('/gallery/MATH-20D');
});
