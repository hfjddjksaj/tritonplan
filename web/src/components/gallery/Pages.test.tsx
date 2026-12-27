import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, createRef, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import type { FileView } from '../../lib/gallery/file';
import { Pages } from './Pages';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FILE: FileView = {
  id: 'f1', course: 'MATH 20D', quarter: 'WI27', kind: 'slides', title: 'Lecture 1', instructors: ['Dana Whitfield'], pages: 12,
  sizes: [],
};
let asked: string[];
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  asked = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => { asked.push(url); return new Response('{}', { status: 502 }); }));
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(820);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const wait = () => act(() => new Promise<void>((r) => { setTimeout(r, 20); }));

it('withheld: every page has its place, and none is asked for until it is let go', async () => {
  const jump = createRef<(n: number) => void>();
  act(() => root.render(<StrictMode><Pages file={FILE} withheld jump={jump} /></StrictMode>));
  await wait();
  act(() => jump.current!(9));
  await wait();
  expect(container.querySelectorAll('.gal-paper')).toHaveLength(12);
  expect(container.querySelector('.gal-pages')!.textContent).toBe('');
  expect(asked).toEqual([]);
  act(() => root.render(<StrictMode><Pages file={FILE} jump={jump} /></StrictMode>));
  await wait();
  expect(asked.length).toBeGreaterThan(0);
});

it('a print has no page of it', () => {
  const css = readFileSync('src/styles/gallery.css', 'utf8');
  expect(css).toMatch(/@media print \{\s*\.gal-pages \{\s*display: none;/);
});
