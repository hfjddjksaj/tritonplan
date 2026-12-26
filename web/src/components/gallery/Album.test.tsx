import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Px } from '../../lib/skins/art/px';
import { Album } from './Album';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The chunk with the pictures comes when the test lets it. */
const chunk = vi.hoisted(() => {
  let arrive!: () => void;
  const here = new Promise<void>((r) => { arrive = r; });
  return { here, arrive };
});
vi.mock('../../lib/skins/art/quarter-pic', async (importOriginal) => {
  await chunk.here;
  return importOriginal();
});
/** What has been drawn, by the canvas it is on. */
const drawn = vi.hoisted(() => [] as Px[]);
vi.mock('../skins/drawing', () => ({ Pic: ({ px }: { px: Px }) => { if (!drawn.includes(px)) drawn.push(px); return <canvas data-n={drawn.indexOf(px)} />; } }));

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = () => act(() => root.render(<Album course="MATH 18" quarter="SP26" quarters={['WI27', 'SP26', 'FA25']} ready />));
const press = () => act(() => container.querySelector<HTMLElement>('h1 button')!.click());
const links = () => [...container.querySelectorAll('a')];

it('can be read before its pictures have come; each then comes into a place that was there, and is there at once the next time', async () => {
  render();
  press();
  const before = links().map((a) => a.firstElementChild);
  expect(links().map((a) => a.textContent)).toEqual(['Winter', 'Fall', 'Spring']);
  expect(before).toHaveLength(3);
  expect(container.querySelector('canvas')).toBeNull();
  expect(document.activeElement!.textContent).toBe('Spring');

  chunk.arrive();
  await vi.waitFor(async () => {
    await act(() => new Promise<void>((r) => { setImmediate(r); }));
    expect(container.querySelectorAll('canvas')).toHaveLength(3);
  });
  expect(links().map((a) => a.firstElementChild)).toEqual(before);
  expect(links().map((a) => a.textContent)).toEqual(['Winter', 'Fall', 'Spring']);
  const { quarterPic } = await import('../../lib/skins/art/quarter-pic');
  expect(links().map((a) => drawn[Number(a.querySelector('canvas')!.dataset.n)]!.d)).toEqual(['WI27', 'FA25', 'SP26'].map((code) => quarterPic(code).d));

  press();
  expect(links()).toEqual([]);
  press();
  expect(container.querySelectorAll('canvas')).toHaveLength(3);
});
