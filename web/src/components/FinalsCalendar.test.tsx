import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { FinalItem } from '../lib/plan';
import { fixedPrefsStore } from '../lib/skins/store';
import { FinalsCalendar } from './FinalsCalendar';
import { SkinProvider } from './skins/SkinProvider';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const final = (courseCode: string, date: string): FinalItem => ({
  courseId: `${courseCode}|2026|3`, courseCode, title: courseCode, hue: 10, full: false,
  final: { date, start: '11:30', end: '14:29', modality: 'In Person' },
});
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

/** What the exam card's day canvas holds, bottom layer first. */
const layers = () => [...container.querySelector('.fincal .cal-canvas')!.children].map((el) => el.className);

describe('FinalsCalendar and the seasonal scene', () => {
  // Monday to Wednesday: a column for each date between the first exam and the last.
  const exams = <FinalsCalendar finals={[final('CSE-8A', '2027-03-15'), final('MATH-20', '2027-03-17')]} onOpenCourse={() => {}} />;

  it('the exam calendar hosts the layer in its canvas', () => {
    act(() => root.render(<SkinProvider store={fixedPrefsStore({ skin: 'winter' })} seed={7} now={jan20}>{exams}</SkinProvider>));
    expect(layers()).toEqual(['cal-cols', 'cal-hlines', 'skinlayer', 'cal-cols cal-cols--blocks']);
    expect(container.querySelectorAll('.cal-cols--blocks .block').length).toBe(2);
    // how many date columns there are, for the phone view whose columns run wider than the canvas
    expect(container.querySelector<HTMLElement>('.cal-canvas')!.style.getPropertyValue('--day-cols')).toBe('3');
  });

  it('has no layer without a provider', () => {
    act(() => root.render(exams));
    expect(layers()).toEqual(['cal-cols', 'cal-hlines', 'cal-cols cal-cols--blocks']);
  });
});
