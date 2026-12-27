import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { schoolYears, seasonName, uploadYears } from '../../lib/gallery/quarters';
import { YearGrid } from './YearGrid';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let onPick: ReturnType<typeof vi.fn<(code: string) => void>>;

beforeEach(() => {
  onPick = vi.fn();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

type Props = Partial<Parameters<typeof YearGrid>[0]>;
const TABLE = schoolYears(['WI27', 'FA26', 'SP26', 'FA25', 'S124', 'WI24']);
//             Fall  Winter Spring Summer I
// 2026–27     FA26  WI27   –      –
// 2025–26     FA25  –      SP26   –
// 2023–24     –     WI24   –      S124
const render = (p: Props = {}) =>
  act(() => root.render(<StrictMode><YearGrid table={TABLE} current="WI27" onPick={onPick} cell={seasonName} {...p} /></StrictMode>));
const grid = () => container.firstElementChild as HTMLElement;
const cells = () => [...container.querySelectorAll<HTMLElement>('button, a')];
const cell = (label: string) => cells().find((c) => c.getAttribute('aria-label') === label)!;
const focused = () => document.activeElement!.getAttribute('aria-label');
const press = (key: string) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  act(() => { document.activeElement!.dispatchEvent(e); });
  return e;
};

describe('the grid of quarters', () => {
  it('has a row for every year; what is there can be pressed, what is not is a grey name, and nothing where a Summer is missing', () => {
    render();
    expect([...grid().children].map((row) => [row.getAttribute('role'), row.getAttribute('aria-label')])).toEqual([
      ['group', '2026–27'], ['group', '2025–26'], ['group', '2023–24'],
    ]);
    expect([...grid().children].map((row) => [...row.children].map((c) => `${c.tagName} ${c.textContent}`))).toEqual([
      ['SPAN 2026–27', 'BUTTON Fall', 'BUTTON Winter', 'SPAN Spring', 'SPAN '],
      ['SPAN 2025–26', 'BUTTON Fall', 'SPAN Winter', 'BUTTON Spring', 'SPAN '],
      ['SPAN 2023–24', 'SPAN Fall', 'BUTTON Winter', 'SPAN Spring', 'BUTTON Summer I'],
    ]);
    expect(cells().map((c) => c.getAttribute('aria-label'))).toEqual(['2026 Fall', '2027 Winter', '2025 Fall', '2026 Spring', '2024 Winter', '2024 Summer I']);
    expect(cells().filter((c) => c.getAttribute('aria-current')).map((c) => c.getAttribute('aria-label'))).toEqual(['2027 Winter']);
    act(() => cell('2026 Spring').click());
    expect(onPick.mock.calls).toEqual([['SP26']]);
  });

  it('begins at the current quarter, the only one Tab stops at; without one, where it is told to, or at the newest', () => {
    render();
    expect(focused()).toBe('2027 Winter');
    expect(cells().filter((c) => c.tabIndex === 0).map((c) => c.getAttribute('aria-label'))).toEqual(['2027 Winter']);
    press('ArrowLeft');
    expect(cells().filter((c) => c.tabIndex === 0).map((c) => c.getAttribute('aria-label'))).toEqual(['2026 Fall']);
    act(() => root.render(null));
    render({ current: null });
    expect(focused()).toBe('2026 Fall');
    expect(container.querySelector('[aria-current]')).toBeNull();
    for (const [start, first] of [['SP26', '2026 Spring'], ['FA99', '2026 Fall']]) {
      act(() => root.render(null));
      render({ current: null, start });
      expect(focused()).toBe(first);
      expect(container.querySelector('[aria-current]')).toBeNull();
    }
  });

  it('a quarter that goes while it has the focus gives it to the current one; one that has not changes nothing', () => {
    render();
    press('End');
    expect(focused()).toBe('2024 Summer I');
    render({ table: schoolYears(['WI27', 'FA26', 'SP26', 'S124', 'WI24']) });
    expect(focused()).toBe('2024 Summer I');
    render({ table: schoolYears(['WI27', 'FA26', 'SP26']) });
    expect(focused()).toBe('2027 Winter');
    press('ArrowLeft');
    expect(focused()).toBe('2026 Fall');
    act(() => (document.activeElement as HTMLElement).blur());
    render({ table: schoolYears(['WI27', 'SP26']) });
    expect(document.activeElement).toBe(document.body);
  });

  it('the arrow keys go through it in the order one reads it, past the empty places, and stop at the ends', () => {
    render({ current: 'FA26' });
    const way = ['2027 Winter', '2025 Fall', '2026 Spring', '2024 Winter', '2024 Summer I'];
    expect(way.map(() => { press('ArrowRight'); return focused(); })).toEqual(way);
    press('ArrowRight');
    expect(focused()).toBe('2024 Summer I');
    press('ArrowLeft');
    expect(focused()).toBe('2024 Winter');
    press('Home');
    expect(focused()).toBe('2026 Fall');
    press('ArrowLeft');
    expect(focused()).toBe('2026 Fall');
    press('End');
    expect(focused()).toBe('2024 Summer I');
  });

  it('up and down a year at a time, to what lies nearest there', () => {
    render();
    const go = (key: string) => { press(key); return focused(); };
    expect(go('ArrowDown')).toBe('2025 Fall'); // 2026 Winter is empty, Fall and Spring lie on either side of it
    press('ArrowRight');
    expect(go('ArrowDown')).toBe('2024 Winter');
    press('ArrowRight');
    expect(go('ArrowUp')).toBe('2026 Spring');
    expect(go('ArrowUp')).toBe('2027 Winter');
    expect(go('ArrowUp')).toBe('2027 Winter');
  });

  it('its keys do not scroll the page; all others are left alone', () => {
    render();
    expect(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].map((key) => press(key).defaultPrevented)).toEqual(Array(6).fill(true));
    expect(['Tab', 'Escape', 'Enter', 'a', 'PageDown'].map((key) => press(key).defaultPrevented)).toEqual(Array(5).fill(false));
  });

  it('scrolls itself, and nothing around it, to a quarter that is not in sight', () => {
    const at: Record<string, [top: number, bottom: number]> = { '2027 Winter': [120, 220], '2025 Fall': [220, 320], '2024 Winter': [820, 920] };
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const [top, bottom] = at[this.getAttribute('aria-label') ?? ''] ?? [100, 500]; // the grid's own
      return { top, bottom } as DOMRect;
    });
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    render();
    expect(grid().scrollTop).toBe(0);
    press('ArrowDown');
    expect(grid().scrollTop).toBe(0);
    act(() => root.render(null));
    render({ current: 'WI24' });
    expect(focused()).toBe('2024 Winter');
    expect(grid().scrollTop % 570).toBe(0); // from 870 to 300, its middle (StrictMode does it twice, and nothing moves here)
    expect(grid().scrollTop).toBeGreaterThan(0);
    for (const [options] of focus.mock.calls) expect(options).toEqual({ preventScroll: true });
  });

  it('the same table again takes the focus from nobody', () => {
    render();
    press('ArrowLeft');
    render({ table: schoolYears(['WI27', 'FA26', 'SP26', 'FA25', 'S124', 'WI24']) });
    expect(focused()).toBe('2026 Fall');
    render({ table: schoolYears(['WI27', 'SP26']) }); // which has lost the one in focus
    expect(cells().filter((c) => c.tabIndex === 0)).toHaveLength(1);
  });

  it('with addresses every quarter is a link; only a plain click picks', () => {
    const left: boolean[] = [];
    const onDocClick = (e: MouseEvent) => { left.push(!e.defaultPrevented); e.preventDefault(); };
    window.addEventListener('click', onDocClick);
    render({ href: (code) => `/gallery/MATH-18/${code}` });
    const link = cell('2026 Spring');
    expect([link.tagName, link.getAttribute('href')]).toEqual(['A', '/gallery/MATH-18/SP26']);
    const click = (init: MouseEventInit = {}) => act(() => { link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init })); });
    click({ ctrlKey: true });
    expect([onPick.mock.calls, left]).toEqual([[], [true]]);
    click();
    expect([onPick.mock.calls, left]).toEqual([[['SP26']], [true, false]]);
    // The space bar presses a button by itself, and scrolls the page on a link.
    link.focus();
    expect(press(' ').defaultPrevented).toBe(true);
    expect(onPick).toHaveBeenCalledTimes(2);
    window.removeEventListener('click', onDocClick);
  });

  it('holds every quarter one can add a file to', () => {
    render({ table: uploadYears(new Date('2026-12-25T12:00:00Z')), current: null });
    expect(grid().children).toHaveLength(14);
    expect(cells()).toHaveLength(65);
    expect(focused()).toBe('2027 Fall');
  });
});
