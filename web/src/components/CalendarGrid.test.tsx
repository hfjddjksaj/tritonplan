import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { MeetingInstance } from '../lib/layout';
import { fixedPrefsStore } from '../lib/skins/store';
import { CalendarGrid } from './CalendarGrid';
import { SkinProvider } from './skins/SkinProvider';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const meeting = (day: MeetingInstance['day']): MeetingInstance => ({
  courseId: 'CSE-8A|2026|3', courseCode: 'CSE-8A', typeText: 'Lecture', type: 'LE', hue: 231,
  start: '11:00', end: '11:50', day, full: false,
});
const noop = () => {};
const week = <CalendarGrid instances={[meeting('Mon'), meeting('Wed')]} onOpenCourse={noop} onOpenLocation={noop} onFocusCourse={noop} />;
const jan20 = () => new Date(2027, 0, 20);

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
    act(() => root.render(<SkinProvider store={fixedPrefsStore({ skin: 'winter' })} seed={7} now={jan20}>{week}</SkinProvider>));
    expect(layers()).toEqual(['cal-cols', 'cal-hlines', 'skinlayer', 'cal-cols cal-cols--blocks']);
    expect(container.querySelectorAll('.cal-cols--blocks .block').length).toBe(2);
    // how many day columns there are, for the view whose columns run wider than the canvas
    expect(container.querySelector<HTMLElement>('.cal-canvas')!.style.getPropertyValue('--day-cols')).toBe('5');
  });

  it('has no layer without a provider', () => {
    act(() => root.render(week));
    expect(layers()).toEqual(['cal-cols', 'cal-hlines', 'cal-cols cal-cols--blocks']);
    expect(container.querySelector('.skinlayer')).toBeNull();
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
  let resized = () => {};
  class FakeResizeObserver {
    constructor(cb: ResizeObserverCallback) {
      resized = () => act(() => cb([], this as unknown as ResizeObserver));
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
    act(() => root.render(week));
    expect(foot()).toBe('7.3125px'); // 7.35, down to a 16th: never a hair too much
    // heard again when the card, the grid or the header above the grid changes size
    expect(watched).toEqual(['cal-scroll', 'cal-canvas', 'cal-head']);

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
    act(() => root.render(week));
    expect(foot()).toBe('');
  });
});
