import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { MeetingInstance } from '../lib/layout';
import { fixedPrefsStore } from '../lib/skins/store';
import { hushCaughtErrors } from '../test/boundary';
import { CalendarGrid } from './CalendarGrid';
import { SkinProvider } from './skins/SkinProvider';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const meeting = (day: MeetingInstance['day']): MeetingInstance => ({
  courseId: 'CSE-8A|2026|3', courseCode: 'CSE-8A', typeText: 'Lecture', type: 'LE', hue: 231,
  start: '11:00', end: '11:50', day, full: false,
});
const noop = () => {};
const week = <CalendarGrid instances={[meeting('Mon'), meeting('Wed')]} onOpenCourse={noop} onOpenLocation={noop} onFocusCourse={noop} />;
const emptyWeek = <CalendarGrid instances={[]} onOpenCourse={noop} onOpenLocation={noop} onFocusCourse={noop} />;
const jan20 = () => new Date(2027, 0, 20);
/** With a skin on, or with it `off`. */
const skinned = (ui: ReactNode, skin: 'winter' | 'off' = 'winter') => (
  <SkinProvider store={fixedPrefsStore({ skin })} seed={7} now={jan20}>{ui}</SkinProvider>
);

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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** What the day canvas holds, bottom layer first. */
const layers = () => [...container.querySelector('.cal-canvas')!.children].map((el) => el.className);

describe('CalendarGrid and the seasonal scene', () => {
  it('hosts the layer between the hour lines and the blocks', () => {
    act(() => root.render(skinned(week)));
    expect(layers()).toEqual(['cal-cols', 'cal-hlines', 'skinlayer', 'cal-cols cal-cols--blocks']);
    expect(container.querySelectorAll('.cal-cols--blocks .block').length).toBe(2);
    // how many day columns there are, for the view whose columns run wider than the canvas
    expect(container.querySelector<HTMLElement>('.cal-canvas')!.style.getPropertyValue('--day-cols')).toBe('5');
  });

  it('the empty week shows the scene under its message', () => {
    act(() => root.render(skinned(emptyWeek)));
    expect([...container.querySelector('.cal-wrap')!.children].map((el) => el.className)).toEqual(['skinlayer', 'empty']);
    expect(container.querySelector('.empty__title')!.textContent).toBe('Your week is open');
  });

  it('the empty week has its message on a solid card while a skin shows, and only then', () => {
    const hook = '.cal-wrap > .skinlayer + .empty';
    // Vitest hands an imported stylesheet over empty: the rule is read from disk.
    const sheet = readFileSync(join(import.meta.dirname, '../styles/skins.css'), 'utf8');
    const rules = sheet.split('}').filter((rule) => rule.includes(hook));
    expect(rules).toHaveLength(1); // the card alone: nothing drawn behind it, no edge that fades
    expect(rules[0]).toMatch(/\sbackground: var\(--surface\);/);
    expect(rules[0]).toMatch(/\sborder-radius: var\(--r-lg\);/);
    expect(rules[0]).toMatch(/\sbox-shadow: var\(--shadow-lg\);/);
    expect(rules[0]).not.toMatch(/filter|opacity|pointer-events/); // a press on it goes to nothing behind it

    act(() => root.render(skinned(emptyWeek)));
    expect(container.querySelector(hook)).not.toBeNull();
    act(() => root.render(skinned(emptyWeek, 'off')));
    expect(container.querySelector('.empty')).not.toBeNull();
    expect(container.querySelector(hook)).toBeNull();
  });

  // web/migrate/backdrop.tsx renders the week as it is here, with no provider around it.
  it('the migration page backdrop has no layer', () => {
    act(() => root.render(week));
    expect(layers()).toEqual(['cal-cols', 'cal-hlines', 'cal-cols cal-cols--blocks']);
    expect(container.querySelector('.skinlayer')).toBeNull();
    act(() => root.render(emptyWeek));
    expect([...container.querySelector('.cal-wrap')!.children].map((el) => el.className)).toEqual(['empty']);
  });
});

describe('CalendarGrid and how far it goes on under its canvas', () => {
  // jsdom lays nothing out: the scroller's box ends 900 px down the page and is 800 px tall, `bar` of them a
  // horizontal scrollbar, and it is scrolled down by `scrolled`; the day canvas ends where `canvasEnd` says and the
  // last hour label 7.35 px under it.
  let canvasEnd = 0;
  let bar = 0;
  let scrolled = 0;
  let watched: string[] = [];
  let reports: (() => void)[] = [];
  const resized = () => act(() => reports.forEach((report) => report()));
  class FakeResizeObserver {
    constructor(cb: ResizeObserverCallback) {
      reports.push(() => cb([], this as unknown as ResizeObserver));
    }
    observe(el: Element) {
      watched.push(el.className);
    }
    disconnect() {}
  }
  const is = (el: Element, name: string) => el.classList.contains(name);
  const foot = () => container.querySelector<HTMLElement>('.cal-scroll')!.style.getPropertyValue('--cal-foot');

  beforeEach(() => {
    canvasEnd = 0;
    bar = 0;
    scrolled = 0;
    watched = [];
    reports = [];
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const lastHour = is(this, 'cal-gutter__hour') && !this.nextElementSibling;
      return { bottom: is(this, 'cal-scroll') ? 900 : is(this, 'cal-canvas') ? canvasEnd : lastHour ? canvasEnd + 7.35 : 0 } as DOMRect;
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return is(this, 'cal-scroll') ? 800 : 0;
    });
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) {
      return is(this, 'cal-scroll') ? 800 - bar : 0;
    });
    vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(function (this: Element) {
      return is(this, 'cal-scroll') ? scrolled : 0;
    });
  });

  it('tells the stylesheet where the scroll ends, or the card when the card is taller than the grid', () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    canvasEnd = 1400; // the grid needs scrolling: the scroll ends with the last hour label
    act(() => root.render(skinned(week)));
    expect(foot()).toBe('7.3125px'); // 7.35, down to a 16th: never a hair too much
    // heard again when the card, the grid or the header above the grid changes size (the layer watches itself)
    expect(watched.filter((name) => name !== 'skinlayer')).toEqual(['cal-scroll', 'cal-canvas', 'cal-head']);

    canvasEnd = 787.6; // a tall window: 112.4 px of card are left under the grid
    resized();
    expect(foot()).toBe('112.375px');

    bar = 15; // a horizontal scrollbar takes its height off what the scroller shows
    resized();
    expect(foot()).toBe('97.375px');

    canvasEnd = 880; // fits with 5 px to spare: the label still reaches further than the card's edge
    resized();
    expect(foot()).toBe('7.3125px');

    canvasEnd = 780; // the canvas ends well inside the card, but only because the grid is scrolled 300 px down
    scrolled = 300;
    resized();
    expect(foot()).toBe('7.3125px');
  });

  it('measures nothing where there is no ResizeObserver', () => {
    canvasEnd = 787.6;
    act(() => root.render(skinned(week)));
    expect(foot()).toBe('');
  });

  it('measures and watches nothing until a skin shows', () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    canvasEnd = 1400;
    act(() => root.render(week)); // no provider: the migration page
    act(() => root.render(skinned(week, 'off')));
    expect([foot(), ...watched]).toEqual(['']);
    act(() => root.render(skinned(week)));
    expect(foot()).toBe('7.3125px');
    act(() => root.render(skinned(week, 'off'))); // and takes the measure back with the scene
    expect(foot()).toBe('');
  });

  it('an error while measuring leaves the calendar as it is without the measure', async () => {
    await hushCaughtErrors(() => {
      const fail = vi.fn((): never => { throw new Error('no box to be had'); });
      vi.stubGlobal('ResizeObserver', FakeResizeObserver);
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(fail);
      act(() => root.render(skinned(week)));
      expect(fail).toHaveBeenCalled();
      expect(foot()).toBe('');
      expect(container.querySelectorAll('.cal-cols--blocks .block').length).toBe(2);
    });
  });
});
