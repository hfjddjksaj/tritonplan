import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { nav } from '../lib/nav';
import { saveBeforeLeaving } from '../lib/leave';
import { BrandSwitch, BrandSwitchPicture } from './BrandSwitch';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let assign: ReturnType<typeof vi.spyOn>;
/** What a click on a link would have done in a browser; jsdom cannot navigate. */
let followed: string[];
const onDocClick = (e: MouseEvent) => {
  const a = (e.target as Element).closest('a');
  if (a && !e.defaultPrevented) followed.push(a.getAttribute('href')!);
  e.preventDefault();
};

beforeEach(() => {
  followed = [];
  assign = vi.spyOn(nav, 'assign').mockImplementation(() => {});
  document.body.innerHTML = '<div id="page"></div><input id="elsewhere" />';
  container = document.querySelector('#page')!;
  root = createRoot(container);
  window.addEventListener('click', onDocClick);
});
afterEach(() => {
  act(() => root.unmount());
  window.removeEventListener('click', onDocClick);
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const render = (p: Partial<Parameters<typeof BrandSwitch>[0]> = {}) =>
  act(() => root.render(<BrandSwitch at="planner" gallery {...p} />));
const button = () => container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
const menu = () => container.querySelector('[role="menu"]');
const rows = () => [...container.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]')];
const nameOf = (r: Element) => r.querySelector('.menu__name')!.textContent;
const row = (label: string) => rows().find((r) => nameOf(r) === label)!;
const open = () => act(() => button().click());
/** Everything already due: promises, and the timers of 0 ms. */
const soon = () => act(() => new Promise<void>((r) => { setTimeout(r, 5); }));
/** `click` for the main button, `auxclick` for the middle one, as browsers send them. */
const press = (el: Element, init: MouseEventInit = {}) =>
  act(() => { el.dispatchEvent(new MouseEvent(init.button ? 'auxclick' : 'click', { bubbles: true, cancelable: true, ...init })); });

describe('BrandSwitch with no gallery to go to', () => {
  it.each([['planner', 'TritonPlan · UCSD'], ['gallery', 'TritonPlan · Syllabus Gallery']] as const)(
    'in the %s it is the name and nothing to press', (at, name) => {
      render({ at, gallery: false });
      expect(container.children).toHaveLength(1);
      expect(container.firstElementChild!.outerHTML).toMatch(/^<div class="brand"><svg /);
      expect(container.textContent).toBe(name);
      expect(container.querySelector('button, a, [role], [tabindex]')).toBeNull();
    });
});

it('as a picture it shows both places and has nothing to press', () => {
  act(() => root.render(<BrandSwitchPicture />));
  expect(container.firstElementChild!.getAttribute('aria-hidden')).toBe('true');
  expect([...container.querySelectorAll('.menu__name')].map((n) => n.textContent)).toEqual(['Planner', 'Syllabus Gallery']);
  expect(container.querySelector('button, a, [role], [tabindex]')).toBeNull();
});

describe('BrandSwitch', () => {
  it.each([
    ['planner', 'UCSD', 'Planner'],
    ['gallery', 'Syllabus Gallery', 'Syllabus Gallery'],
  ] as const)('in the %s: two links, and a tick at the one where you are', (at, sub, here) => {
    render({ at });
    expect(button().textContent).toBe(`TritonPlan · ${sub}`);
    // On a phone the name is not shown, so the button says it itself; and what it is for.
    expect(button().getAttribute('aria-label')).toBe(`TritonPlan ${sub}: switch between Planner and Syllabus Gallery`);
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(menu()).toBeNull();
    open();
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(rows().map((r) => [r.tagName, nameOf(r), r.getAttribute('href')])).toEqual([
      ['A', 'Planner', '/'], ['A', 'Syllabus Gallery', '/gallery'],
    ]);
    expect(rows().filter((r) => r.getAttribute('aria-current') === 'page').map(nameOf)).toEqual([here]);
    expect(rows().filter((r) => r.querySelector('.menu__check svg')).map(nameOf)).toEqual([here]);
    // Somebody who has never heard of the gallery reads here what it is.
    expect(rows().map((r) => r.querySelector('.menu__note')!.textContent)).toEqual([
      'Your classes on a weekly calendar', 'Syllabi and slides from past quarters',
    ]);
    expect(rows().some((r) => r.target)).toBe(false); // the same tab, unless asked otherwise
    open();
    expect(menu()).toBeNull();
  });

  it('Escape closes it, and the focus is on the button again', async () => {
    render();
    open();
    act(() => row('Syllabus Gallery').focus());
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    await soon();
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it('a press elsewhere closes it; the focus is on the button again, unless the press gave it to something', async () => {
    const mousedown = (el: Element) => act(() => { el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
    render();
    open();
    act(() => row('Planner').focus());
    mousedown(row('Planner'));
    expect(menu()).not.toBeNull();
    mousedown(document.body);
    await soon();
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(button());

    open();
    const field = document.querySelector<HTMLInputElement>('#elsewhere')!;
    mousedown(field);
    field.focus(); // what the browser does next
    await soon();
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(field);
  });

  it('closed, it leaves Escape, presses and the focus alone', async () => {
    render();
    expect(document.activeElement).toBe(document.body);
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    act(() => { document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
    await soon();
    expect(document.activeElement).toBe(document.body);
  });

  it('a plain click leaves once what is unsaved has gone out, and closes the menu meanwhile', async () => {
    let saved!: () => void;
    const flush = vi.fn(() => new Promise<void>((r) => { saved = r; }));
    render({ beforeLeaving: () => saveBeforeLeaving(flush) });
    open();
    press(row('Syllabus Gallery'));
    expect(menu()).toBeNull();
    expect(flush).toHaveBeenCalledTimes(1);
    await soon();
    expect(assign).not.toHaveBeenCalled();
    expect(followed).toEqual([]); // the link does not go by itself
    saved();
    await soon();
    expect(assign.mock.calls).toEqual([['/gallery']]);
  });

  it('a save that never finishes holds it for 3,000 ms, not longer', async () => {
    vi.useFakeTimers();
    render({ beforeLeaving: () => saveBeforeLeaving(() => new Promise(() => {})) });
    open();
    press(row('Syllabus Gallery'));
    await act(() => vi.advanceTimersByTimeAsync(2_999));
    expect(assign).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(assign.mock.calls).toEqual([['/gallery']]);
  });

  it('a second click while the save runs starts nothing, and the page leaves once', async () => {
    let saved!: () => void;
    const beforeLeaving = vi.fn(() => new Promise<void>((r) => { saved = r; }));
    render({ beforeLeaving });
    for (let i = 0; i < 3; i++) {
      open();
      press(row('Syllabus Gallery'));
      await soon();
    }
    expect(beforeLeaving).toHaveBeenCalledTimes(1);
    expect(followed).toEqual([]); // nor does the second click go without the save
    saved();
    await soon();
    expect(assign.mock.calls).toEqual([['/gallery']]);
  });

  it('still leads there for somebody who chose to stay when the browser asked about unsaved changes', async () => {
    render({ beforeLeaving: async () => {} });
    for (let i = 1; i <= 2; i++) {
      open();
      press(row('Syllabus Gallery'));
      await soon();
      expect(assign).toHaveBeenCalledTimes(i);
    }
  });

  it('with nothing to wait for it leaves at once', async () => {
    render();
    open();
    press(row('Syllabus Gallery'));
    await act(async () => {}); // no timer
    expect(assign.mock.calls).toEqual([['/gallery']]);
    expect(menu()).toBeNull();
  });

  it.each<[string, MouseEventInit]>([
    ['Ctrl', { ctrlKey: true }], ['Cmd', { metaKey: true }], ['Shift', { shiftKey: true }], ['the middle button', { button: 1 }],
  ])('with %s the click is the browser’s, and nothing is saved', async (_, init) => {
    const beforeLeaving = vi.fn(async () => {});
    render({ beforeLeaving });
    for (const label of ['Syllabus Gallery', 'Planner']) {
      if (!menu()) open();
      press(row(label), init);
    }
    await soon();
    expect(beforeLeaving).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
    if (!init.button) expect(followed).toEqual(['/gallery', '/']);
  });

  it('a click on where you are closes the menu and reloads nothing', async () => {
    const beforeLeaving = vi.fn(async () => {});
    render({ beforeLeaving });
    open();
    press(row('Planner'));
    await soon();
    expect(menu()).toBeNull();
    expect(followed).toEqual([]);
    expect(beforeLeaving).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });
});
