import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { CourseOffering, PlanState, Weekday } from '@triton/shared';
import { colorsForHue } from '../lib/colors';
import { DEFAULT_TERM } from '../lib/plan';
import { PlanSwitcher } from './PlanSwitcher';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

type Meeting = [days: Weekday[], start: string, end: string];
const course = (id: string, ...meetings: Meeting[]) =>
  ({
    id,
    courseCode: id,
    title: id,
    units: 4,
    options: [
      {
        id: `${id}-1`,
        components: [{ type: 'LE', typeText: 'Lecture', instructors: [], meetings: meetings.map(([days, start, end]) => ({ days, start, end })) }],
      },
    ],
  }) as unknown as CourseOffering;
/** `hue` is what a plan stores as an entry's color. */
const plan = (...courses: [CourseOffering, hue: number][]): PlanState => ({
  term: DEFAULT_TERM,
  entries: courses.map(([c, hue]) => ({ course: c, selectedOptionId: `${c.id}-1`, color: String(hue) })),
}) as PlanState;

const MATH = course('MATH-020C', [['Mon', 'Wed'], '10:00', '11:00']);
const ART = course('VIS-001', [['Tue'], '09:00', '10:00']);
const ONLINE = course('CSE-011');
const FIVE = { id: 'a', name: 'My plan', plan: plan([MATH, 120], [ART, 20]) };
const ONE = { id: 'b', name: 'Plan B', plan: plan([MATH, 120]) };
const NONE = { id: 'c', name: 'New plan', plan: plan() };

const on = { onSwitch: vi.fn(), onCreate: vi.fn(), onRename: vi.fn(), onDuplicate: vi.fn(), onDelete: vi.fn() };
const render = (plans = [FIVE, ONE, NONE], activeId = 'a') => act(() => root.render(<PlanSwitcher plans={plans} activeId={activeId} {...on} />));
const button = () => container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
const open = () => act(() => button().click());
const rows = () => [...container.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
const act_ = (label: string) => act(() => container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!.click());
/** The blocks of a row's little week: left, top and height in percent, and the color. */
const week = (row: Element) =>
  [...row.querySelectorAll<HTMLElement>('.planweek__block')].map((b) => [parseFloat(b.style.left), parseFloat(b.style.top), parseFloat(b.style.height)]);

beforeEach(() => Object.values(on).forEach((f) => f.mockClear()));

describe('PlanSwitcher', () => {
  it('the button says what it switches, and which plan is on', () => {
    render();
    expect(button().textContent).toBe('PlanMy plan');
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });

  it('a row per plan: its name, how many courses it holds, and the tick at the current one', () => {
    render();
    open();
    expect(rows().map((r) => [r.querySelector('.menu__name')!.textContent, r.querySelector('.menu__note')!.textContent])).toEqual([
      ['My plan', '2 courses'], ['Plan B', '1 course'], ['New plan', 'Empty'],
    ]);
    expect(rows().map((r) => r.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false']);
    expect(rows().map((r) => r.querySelector('.menu__check svg') !== null)).toEqual([true, false, false]);
  });

  it('a click switches and closes', () => {
    render();
    open();
    act(() => rows()[1]!.click());
    expect(on.onSwitch.mock.calls).toEqual([['b']]);
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });

  it('renames, duplicates, deletes and makes plans', () => {
    vi.spyOn(window, 'prompt').mockReturnValue('Better');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render();
    open();
    act_('Rename Plan B');
    act_('Delete Plan B');
    act_('Duplicate Plan B');
    expect(on.onRename.mock.calls).toEqual([['b', 'Better']]);
    expect(on.onDelete.mock.calls).toEqual([['b']]);
    expect(on.onDuplicate.mock.calls).toEqual([['b']]);
    open();
    act(() => container.querySelector<HTMLButtonElement>('.planmenu__new')!.click());
    expect(on.onCreate).toHaveBeenCalledTimes(1);
    expect(on.onSwitch).not.toHaveBeenCalled();
  });

  it('the only plan cannot be deleted', () => {
    render([ONE], 'b');
    open();
    expect(container.querySelector<HTMLButtonElement>('[aria-label="Delete Plan B"]')!.disabled).toBe(true);
  });
});

describe('the little weeks', () => {
  it('draw every class where the calendar has it, in its course’s color', () => {
    render();
    open();
    // Five days of 20% each, and ten hours from 8 AM of 10% each.
    expect(week(rows()[0]!).map((b) => b.map(Math.round))).toEqual([[0, 20, 10], [20, 10, 10], [40, 20, 10]]);
    expect(week(rows()[1]!).map((b) => b.map(Math.round))).toEqual([[0, 20, 10], [40, 20, 10]]);
    expect(week(rows()[2]!)).toEqual([]);
    const probe = document.createElement('i');
    probe.style.background = colorsForHue(120).spine;
    expect(rows()[1]!.querySelector<HTMLElement>('.planweek__block')!.style.background).toBe(probe.style.background);
  });

  it('share one scale: an evening or a Saturday in one plan makes room in all of them', () => {
    const late = course('LATE', [['Sat'], '18:00', '20:00']);
    render([{ id: 'a', name: 'Late', plan: plan([late, 20]) }, ONE]);
    open();
    const [sat] = week(rows()[0]!);
    expect(sat![0]).toBeCloseTo(500 / 6, 3); // the sixth of six days
    expect(sat![1]! + sat![2]!).toBeCloseTo(100, 3); // to the foot: 8 AM to 8 PM
    expect(week(rows()[1]!)[0]![1]).toBeCloseTo(200 / 12, 3);
  });

  it('two classes at once stand side by side; one with no hours is not drawn', () => {
    render([{ id: 'a', name: 'Clash', plan: plan([ART, 20], [course('X', [['Tue'], '09:30', '10:30']), 120], [ONLINE, 40]) }]);
    open();
    expect(week(rows()[0]!).map(([left]) => left)).toEqual([20, 30]);
    expect(rows()[0]!.querySelector('.menu__note')!.textContent).toBe('3 courses');
  });
});
