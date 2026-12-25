import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
