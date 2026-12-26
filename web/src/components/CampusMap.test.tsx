import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { CourseOffering, PlanState } from '@triton/shared';
import { makePlan } from '../lib/fixtures';
import { termKey } from '../lib/terms';
import type { MapTerm } from '../lib/map-terms';
import { menuOptions, menuPick, menuSelects, menuShown, menuValue } from '../test/menu-select';
import { FakeMap, fakeMapLibreModule } from '../test/fake-maplibre';
vi.mock('maplibre-gl', () => fakeMapLibreModule);

/**
 * A switch for "the campus geometry chunk 404s". Passes straight through to the
 * real loader unless a test flips it, so nothing else in this file is affected.
 */
const chunks = vi.hoisted(() => ({ fail: false }));
vi.mock('../lib/campus-geo', async (importOriginal) => {
  const real = await importOriginal<typeof import('../lib/campus-geo')>();
  return {
    ...real,
    loadCampusGeo: () =>
      chunks.fail ? Promise.reject(new Error('Failed to fetch dynamically imported module')) : real.loadCampusGeo(),
  };
});
import { CampusMap } from './CampusMap';
import { CAMERA } from '../lib/map-style';
import { MAP_LOAD_TIMEOUT_MS } from '../hooks/useMapLibre';

/**
 * A course whose lecture meets in a real, matchable UCSD building — mirrors
 * `courseWithMeetings()` in `../lib/map-pins.test.ts`. `makePlan()` has zero
 * locatable pins, so it can't exercise anything that depends on a marker
 * actually landing on the map (this fixture stays local to this file).
 */
function courseWithMeeting(): CourseOffering {
  return {
    id: 'CSE-8A|2026|2',
    moduleId: '8461',
    subject: 'CSE',
    number: '8A',
    courseCode: 'CSE-8A',
    title: 'Intro to Programming',
    term: { year: '2026', period: '2', label: 'Fall 2026' },
    units: 4,
    options: [
      {
        id: 'opt-1',
        code: 'P-001-001',
        enrollCode: 'SE00152185',
        components: [
          {
            id: 'E-1',
            type: 'LE',
            typeText: 'Lecture',
            sectionCode: 'A00',
            instructors: ['Ada Lovelace'],
            meetings: [
              {
                days: ['Mon'],
                start: '11:00',
                end: '11:50',
                modality: 'In Person',
                building: 'Center Hall',
                room: '109',
                location: 'Center Hall 109',
              },
            ],
          },
        ],
      },
    ],
  } as CourseOffering;
}

function planWithMeeting(): PlanState {
  const course = courseWithMeeting();
  return {
    version: 1,
    term: { year: '2026', period: '2', label: 'Fall 2026' },
    entries: [{ course, selectedOptionId: course.options[0]!.id, color: '231' }],
  };
}

/**
 * A course whose meeting cites a building `matchBuilding()` cannot resolve, so its pin's
 * `coords` stays null — it can never land on the canvas, booked-only or not.
 */
function planWithUnlocatableMeeting(): PlanState {
  const course = courseWithMeeting();
  const meeting = course.options[0]!.components[0]!.meetings[0]!;
  meeting.building = 'A Building That Does Not Exist';
  meeting.location = 'A Building That Does Not Exist 000';
  return {
    version: 1,
    term: { year: '2026', period: '2', label: 'Fall 2026' },
    entries: [{ course, selectedOptionId: course.options[0]!.id, color: '231' }],
  };
}

/**
 * A course meeting at UCSD Health's Hillcrest campus — a real, matchable building
 * in the shipped point data that projects far outside the framed academic core.
 */
function planOffTheMap(): PlanState {
  const course = courseWithMeeting();
  const meeting = course.options[0]!.components[0]!.meetings[0]!;
  meeting.building = '304 Arbor Drive';
  meeting.room = '1';
  meeting.location = '304 Arbor Drive 1';
  return {
    version: 1,
    term: { year: '2026', period: '2', label: 'Fall 2026' },
    entries: [{ course, selectedOptionId: course.options[0]!.id, color: '231' }],
  };
}

/**
 * A class at Scripps — Hubbs Hall, a real building the basemap draws, a kilometre
 * west-south-west of the framed teaching core. The home camera does not open on
 * it; the map still has the ground under it.
 */
function planFarButMapped(): PlanState {
  const course = courseWithMeeting();
  const meeting = course.options[0]!.components[0]!.meetings[0]!;
  meeting.building = 'Hubbs Hall';
  meeting.room = '4500';
  meeting.location = 'Hubbs Hall 4500';
  return {
    version: 1,
    term: { year: '2026', period: '2', label: 'Fall 2026' },
    entries: [{ course, selectedOptionId: course.options[0]!.id, color: '231' }],
  };
}

/** A fully online lecture: no building, and none was ever expected. */
function planOnline(): PlanState {
  const course = courseWithMeeting();
  const meeting = course.options[0]!.components[0]!.meetings[0]!;
  meeting.modality = 'Live Online';
  meeting.building = undefined;
  meeting.room = undefined;
  meeting.location = undefined;
  return {
    version: 1,
    term: { year: '2026', period: '2', label: 'Fall 2026' },
    entries: [{ course, selectedOptionId: course.options[0]!.id, color: '231' }],
  };
}

/** A final in York Hall (a real, matchable building) on Wed Dec 09, structured fields. */
function planWithFinal(): PlanState {
  const course = courseWithMeeting();
  course.options[0]!.final = {
    date: '2026-12-09',
    start: '11:30',
    end: '14:29',
    modality: 'In Person',
    location: 'York Hall Room 2622',
    building: 'York Hall',
    room: '2622',
  };
  return {
    version: 1,
    term: { year: '2026', period: '2', label: 'Fall 2026' },
    entries: [{ course, selectedOptionId: course.options[0]!.id, color: '231' }],
  };
}

/** Two dated midterms in Center Hall: Sat Oct 31 (week of Oct 26) and Sat Nov 14 (week of Nov 09). */
function planWithMidterms(): PlanState {
  const course = courseWithMeeting();
  course.options[0]!.components[0]!.rawSched =
    'Midterm Examination 10/31/2026 10:00 AM - 11:50 AM In Person @ Center Hall Room 109\n' +
    'Midterm Examination 11/14/2026 10:00 AM - 11:50 AM In Person @ Center Hall Room 109';
  return {
    version: 1,
    term: { year: '2026', period: '2', label: 'Fall 2026' },
    entries: [{ course, selectedOptionId: course.options[0]!.id, color: '231' }],
  };
}

/** Two dated midterms whose Sched lines stop at the modality — TSS listed no room at all. */
function planWithUnroomedMidterms(): PlanState {
  const course = courseWithMeeting();
  course.options[0]!.components[0]!.rawSched =
    'Midterm Examination 10/31/2026 10:00 AM - 11:50 AM In Person\n' +
    'Midterm Examination 11/14/2026 10:00 AM - 11:50 AM In Person';
  return {
    version: 1,
    term: { year: '2026', period: '2', label: 'Fall 2026' },
    entries: [{ course, selectedOptionId: course.options[0]!.id, color: '231' }],
  };
}

/** One midterm in Center Hall, one with no place at all. */
function planWithMixedMidterms(): PlanState {
  const course = courseWithMeeting();
  course.options[0]!.components[0]!.rawSched =
    'Midterm Examination 10/31/2026 10:00 AM - 11:50 AM In Person @ Center Hall Room 109\n' +
    'Midterm Examination 11/14/2026 10:00 AM - 11:50 AM In Person';
  return {
    version: 1,
    term: { year: '2026', period: '2', label: 'Fall 2026' },
    entries: [{ course, selectedOptionId: course.options[0]!.id, color: '231' }],
  };
}

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * One turn of the loop, wide enough for a dynamic import AND for jsdom's rAF:
 * `useMapLibre` throttles its camera ticks on requestAnimationFrame, which
 * jsdom backs with a real ~16.7 ms interval, so a 0 ms timeout has no
 * guaranteed budget to let one fire.
 */
async function pump() {
  await act(async () => {
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 20));
  });
}

/**
 * Let the dynamic geo/map imports, the GL map's construction and its `load`
 * settle (a cold import can take a few ticks). The loading pane goes away
 * exactly when the map's `load` has fired, so waiting on it waits on the map
 * existing AND being ready. Throws rather than returning quietly: a map that
 * stopped being constructed should fail here, by name, instead of leaving
 * every later line to die on an undefined `FakeMap.instances[0]`.
 */
async function settle() {
  for (let i = 0; i < 40; i++) {
    await pump();
    if (FakeMap.instances.length > 0 && !document.querySelector('.campusmap__loading')) return;
  }
  throw new Error('map never became ready');
}

/**
 * Wait only for the map to be CONSTRUCTED — for the no-WebGL case, where
 * `FakeMap.autoLoad = false` means `load` never fires and {@link settle} would
 * (correctly) time out.
 */
async function settleConstructed() {
  for (let i = 0; i < 40; i++) {
    await pump();
    if (FakeMap.instances.length > 0) return;
  }
  throw new Error('map was never constructed');
}

/** The term after Fall 2026, as the planner names it (displayTermLabel: the academic year's start). */
const WINTER = { year: '2026', period: '3', label: 'Winter 2026' };

/** The planner's term in the term-switch tests: Winter, with nothing the map can place. */
function winterPlan(): PlanState {
  return { ...makePlan(), term: WINTER };
}

/** What `mapTerms` hands the map: the term on view and one other, oldest first. */
function termsFor(view: PlanState, other: PlanState, otherOver: Partial<MapTerm> = {}): MapTerm[] {
  const entry = (plan: PlanState): MapTerm => ({
    key: termKey(plan.term), term: plan.term, plan, booked: new Set(), archived: false,
  });
  return [{ ...entry(other), ...otherOver }, entry(view)];
}

const termButton = () =>
  document.querySelector<HTMLButtonElement>('.campusmap__cluster button[aria-haspopup="listbox"]');

function tabNamed(name: string): HTMLButtonElement {
  return [...document.querySelectorAll('.campusmap__island [role="tab"]')].find(
    (t) => t.textContent === name,
  ) as HTMLButtonElement;
}
function sliceButtons(): HTMLButtonElement[] {
  return [...document.querySelectorAll('.campusmap__slices .calseg__btn')] as HTMLButtonElement[];
}
function sliceOn(): string {
  return sliceButtons().find((b) => b.classList.contains('calseg__btn--on'))!.textContent ?? '';
}

describe('CampusMap', () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    localStorage.clear();
    FakeMap.reset();
    chunks.fail = false;
    // The map opens on today's weekday when it has classes; pin "today" to a
    // Sunday so every test starts on "All" whatever day it actually runs.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 7, 16, 12));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
  });

  function render(over: Partial<Parameters<typeof CampusMap>[0]> = {}) {
    const plan: PlanState = makePlan();
    const onClose = vi.fn();
    act(() => {
      root.render(
        <CampusMap
          plan={plan} booked={new Set()}
          readOnly={false} onClose={onClose} {...over}
        />,
      );
    });
    return onClose;
  }

  it('renders a titled dialog with a close button', async () => {
    const onClose = render();
    await settle();
    expect(container.querySelector('.campusmap')).not.toBeNull();
    const close = container.querySelector('.campusmap__close') as HTMLButtonElement;
    expect(close).not.toBeNull();
    act(() => close.click());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape', async () => {
    const onClose = render();
    await settle();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('titles the island without a building count', async () => {
    render({ plan: planWithMeeting() });
    await settle();
    expect(container.querySelector('.campusmap__count')).toBeNull();
    expect(container.querySelector('.campusmap__titlerow')!.textContent).toBe('Campus map');
  });

  it('has no Enrolled only toggle, whatever is booked', async () => {
    render({ plan: planWithMeeting(), booked: new Set(['MATH-20C|2026|2']) });
    await settle();
    expect(container.querySelector('.campusmap__bookedtoggle')).toBeNull();
    expect(container.textContent).not.toContain('Enrolled only');
    // Every course in the plan is drawn, enrolled in or not.
    expect(container.querySelectorAll('.campusmap__marker')).toHaveLength(1);
  });

  it('has no term button when there is only one term to show', async () => {
    render({ plan: planWithMeeting() });
    await settle();
    expect(termButton()).toBeNull();
    const fall = planWithMeeting();
    render({ plan: fall, terms: termsFor(fall, fall).slice(1) });
    await settle();
    expect(termButton()).toBeNull();
  });

  it('opens on the planner’s term and switches the map to another', async () => {
    const winter = winterPlan();
    render({ plan: winter, terms: termsFor(winter, planWithMeeting()) });
    await settle();
    const b = termButton()!;
    expect(menuShown(b)).toBe('Winter 2026');
    expect(menuOptions(b).map((o) => o.label)).toEqual(['Fall 2026', 'Winter 2026']);
    expect(container.querySelectorAll('.campusmap__marker')).toHaveLength(0);
    menuPick(b, '2026|2');
    await pump();
    expect(menuShown(termButton()!)).toBe('Fall 2026');
    expect(container.querySelectorAll('.campusmap__marker')).toHaveLength(1);
  });

  it('a term switch closes the open card, starts the day filter over and clears the distance', async () => {
    const fall = planWithMeeting();
    const winter = { ...planWithMeeting(), term: WINTER };
    render({ plan: fall, terms: termsFor(fall, winter) });
    await settle();
    const mon = sliceButtons().find((b) => b.textContent === 'Mon')!;
    act(() => mon.click());
    act(() => {
      container.querySelector('.campusmap__marker')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelector('.campusmap__card')).not.toBeNull();
    act(() => container.querySelector<HTMLButtonElement>('.campusmap__dist-bar')!.click());
    const endA = () => menuSelects(container.querySelector('.campusmap__dist')!)[0]!;
    const centre = menuOptions(endA()).find((o) => o.label.includes('Center Hall'))!;
    menuPick(endA(), centre.value);
    expect(menuValue(endA())).toBe(centre.value);

    menuPick(termButton()!, termKey(WINTER));
    await pump();
    expect(container.querySelector('.campusmap__card')).toBeNull();
    expect(sliceOn()).toBe('All');
    expect(menuValue(endA())).toBe('');
  });

  it('marks an archived term, and paints no enrolment on it', async () => {
    const winter = winterPlan();
    const enrolled = new Set(['CSE-8A|2026|2']);
    // Control: a live term paints the class it is enrolled in solid.
    render({ plan: winter, terms: termsFor(winter, planWithMeeting(), { booked: enrolled }) });
    await settle();
    menuPick(termButton()!, '2026|2');
    await pump();
    expect(container.querySelectorAll('.campusmap__marker--booked')).toHaveLength(1);

    render({ plan: winter, terms: termsFor(winter, planWithMeeting(), { booked: enrolled, archived: true }) });
    await settle();
    act(() => termButton()!.click());
    const marked = [...document.body.querySelectorAll('[role="option"]:has([aria-label="Archived"])')];
    expect(marked.map((o) => o.getAttribute('data-value'))).toEqual(['2026|2']);
    act(() => termButton()!.click());
    menuPick(termButton()!, '2026|2');
    await pump();
    expect(container.querySelectorAll('.campusmap__marker')).toHaveLength(1);
    expect(container.querySelectorAll('.campusmap__marker--booked')).toHaveLength(0);
  });

  it('names the term by its code on a phone', async () => {
    const real = window.matchMedia;
    window.matchMedia = ((q: string) => ({
      matches: true, media: q, addEventListener() {}, removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
    try {
      const winter = winterPlan();
      render({ plan: winter, terms: termsFor(winter, planWithMeeting()) });
      await settle();
      const b = termButton()!;
      expect(menuShown(b)).toBe('WI26');
      // The list still names every term in full.
      expect(menuOptions(b).map((o) => o.label)).toEqual(['Fall 2026', 'Winter 2026']);
    } finally {
      window.matchMedia = real;
    }
  });

  it('shows an empty state for a plan with no locatable classes', async () => {
    render();
    await settle();
    // makePlan()'s course has no components, so nothing can be placed.
    expect(container.querySelector('.campusmap__empty')).not.toBeNull();
  });

  it('opens on a clicked location’s building: everything shown, that building’s card open', async () => {
    // Finals on Dec 09 (York Hall) and Dec 10 (Center Hall). On Dec 09 the today rule
    // alone opens on Dec 09, where the Center Hall final the student clicked is not.
    vi.setSystemTime(new Date(2026, 11, 9, 9));
    const plan = planWithFinal();
    const other = courseWithMeeting();
    other.id = 'MATH-20C|2026|2';
    other.courseCode = 'MATH-20C';
    other.options[0]!.final = {
      date: '2026-12-10', start: '08:00', end: '10:59', modality: 'In Person',
      location: 'Center Hall Room 109', building: 'Center Hall', room: '109',
    };
    plan.entries.push({ course: other, selectedOptionId: other.options[0]!.id, color: '12' });

    render({ plan, initialView: 'finals', focusBuilding: 'Center Hall' });
    await settle();
    expect(sliceOn()).toBe('All');
    expect(container.querySelector('.campusmap__card .campusmap__card-place')!.textContent).toBe('Center Hall');

    // Without a focus the map opens as before: on today's sitting, no card.
    act(() => root.unmount());
    root = createRoot(container);
    render({ plan, initialView: 'finals' });
    await settle();
    expect(sliceOn()).toBe('Dec 09');
    expect(container.querySelector('.campusmap__card')).toBeNull();
  });

  it('Escape peels one layer at a time: popover, then the marker card, then the map', async () => {
    // Nothing booked ⇒ no booked-only toggle can hide the marker we need to click.
    const onClose = render({ plan: planWithMeeting() });
    await settle();

    const marker = container.querySelector('.campusmap__marker') as HTMLElement | null;
    expect(marker).not.toBeNull();
    act(() => {
      marker!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelector('.campusmap__card')).not.toBeNull();

    const directions = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Directions',
    ) as HTMLButtonElement | undefined;
    expect(directions).not.toBeUndefined();
    act(() => directions!.click());
    expect(container.querySelector('.mappop')).not.toBeNull();

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(container.querySelector('.mappop')).toBeNull(); // popover closed
    expect(container.querySelector('.campusmap__card')).not.toBeNull(); // card still open
    expect(onClose).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(container.querySelector('.campusmap__card')).toBeNull(); // card closed
    expect(container.querySelector('.campusmap')).not.toBeNull(); // map still mounted
    expect(onClose).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('grows the clicked marker into a card on the map, not a box under it', async () => {
    const plan = planWithMeeting();
    // A second component of the same course in the same building, and a second
    // course there too: one card, two same-size headings, rooms only, no times.
    const opt = plan.entries[0]!.course.options[0]!;
    opt.components.push({
      ...opt.components[0]!,
      id: 'E-2',
      type: 'DI',
      typeText: 'Discussion',
      sectionCode: 'A01',
      meetings: [{ ...opt.components[0]!.meetings[0]!, days: ['Wed'], room: '212', location: 'Center Hall 212' }],
    });
    const other = courseWithMeeting();
    other.id = 'MATH-20C|2026|2';
    other.courseCode = 'MATH-20C';
    other.options[0]!.components[0]!.meetings[0]!.room = '105';
    plan.entries.push({ course: other, selectedOptionId: other.options[0]!.id, color: '12' });

    render({ plan });
    await settle();
    expect(container.querySelector('.campusmap__detail')).toBeNull();
    expect(container.querySelectorAll('.campusmap__marker')).toHaveLength(1);
    expect(container.querySelector('.campusmap__card')).toBeNull();
    // The marker is a focusable div with a button role, in the overlay above the GL canvas.
    const marker = container.querySelector('.campusmap__overlay .campusmap__marker')!;
    expect(marker.tagName).toBe('DIV');
    expect(marker.getAttribute('role')).toBe('button');

    act(() => {
      marker.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const card = container.querySelector('.campusmap__card')!;
    expect(card).not.toBeNull();
    // The card stands in for the chip.
    expect(container.querySelector('.campusmap__chip')).toBeNull();
    const heads = [...card.querySelectorAll('.campusmap__card-code')].map((h) => h.textContent);
    expect(heads).toEqual(['CSE-8A', 'MATH-20C']);
    const rows = [...card.querySelectorAll('.campusmap__card-rows li')].map((li) => li.textContent);
    expect(rows).toEqual(['LEC · Room 109', 'DIS · Room 212', 'LEC · Room 105']);
    expect(card.textContent).not.toContain('11:00');
    // The building's name heads the card, with Directions as the one primary action.
    expect(card.querySelector('.campusmap__card-place')!.textContent).toBe('Center Hall');
    expect(card.querySelectorAll('.campusmap__card-dir')).toHaveLength(1);
    const dir = card.querySelector('.campusmap__card-dir')!;
    expect(dir.textContent).toBe('Directions');
    expect(dir.classList.contains('btn--primary')).toBe(true);
    // The card is positioned in canvas px, off the marker.
    expect((card as HTMLElement).style.left).toMatch(/px$/);

    // A click on the map background closes it, and the chip comes back.
    act(() => {
      FakeMap.instances[0]!.simulateMapClick(0, 0);
    });
    expect(container.querySelector('.campusmap__card')).toBeNull();
    expect(container.querySelector('.campusmap__chip')).not.toBeNull();
  });

  it('floats a control island over the map: title, the view tabs, the day filter', async () => {
    render({ plan: planWithMeeting() });
    await settle();
    // Island and stage are siblings; the island comes first for tab order.
    const root = container.querySelector('.campusmap')!;
    const island = root.children[0]!;
    expect(island.classList.contains('campusmap__island')).toBe(true);
    expect(root.querySelector('.campusmap__bar')).toBeNull();
    expect(root.querySelector('.campusmap__hint')).toBeNull();
    expect(island.querySelector('.campusmap__title')!.textContent).toBe('Campus map');
    // The same segmented control as the planner toolbar, reading Classes here;
    // Midterms / Finals switch what the map shows.
    const tabs = [...island.querySelectorAll('[role="tab"]')] as HTMLButtonElement[];
    expect(tabs.map((t) => t.textContent)).toEqual(['Classes', 'Midterms', 'Finals']);
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    expect(tabs.map((t) => t.disabled)).toEqual([false, false, false]);
    // The day filter is the small segmented control (calseg), All first.
    const days = [...island.querySelectorAll('.campusmap__slices .calseg__btn')] as HTMLButtonElement[];
    expect(days.map((d) => d.textContent)).toEqual(['All', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    expect(days[0]!.classList.contains('calseg__btn--on')).toBe(true);
    act(() => days[1]!.click());
    expect(days[1]!.classList.contains('calseg__btn--on')).toBe(true);
    expect(days[0]!.classList.contains('calseg__btn--on')).toBe(false);
  });

  it('collapses the island to its title row plus a one-line summary of the view', async () => {
    render({ plan: planWithMeeting() });
    await settle();
    const island = container.querySelector('.campusmap__island')!;
    const fold = island.querySelector('.campusmap__collapse') as HTMLButtonElement;
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    expect(island.querySelector('.campusmap__summary')).toBeNull();
    // Pick a day first: the summary should say what the map is filtered to.
    const mon = [...island.querySelectorAll('.calseg__btn')].find((b) => b.textContent === 'Mon') as HTMLButtonElement;
    act(() => mon.click());
    act(() => fold.click());
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    expect(island.querySelector('[role="tablist"]')).toBeNull();
    expect(island.querySelector('.campusmap__slices')).toBeNull();
    expect(island.querySelector('.campusmap__summary')!.textContent).toBe('Classes · Mon');
    // Title row survives.
    expect(island.querySelector('.campusmap__title')!.textContent).toBe('Campus map');
    act(() => fold.click());
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    expect(island.querySelector('.campusmap__summary')).toBeNull();
    // Still on Mon after unfolding.
    const monAgain = [...island.querySelectorAll('.calseg__btn')].find((b) => b.textContent === 'Mon')!;
    expect(monAgain.classList.contains('calseg__btn--on')).toBe(true);
  });

  it('puts the 3D toggle and compass between the term button and close in the top-right cluster', async () => {
    const winter = winterPlan();
    render({ plan: winter, terms: termsFor(winter, planWithMeeting()) });
    await settle();
    const cluster = container.querySelector('.campusmap__cluster')!;
    const kinds = [...cluster.children].map((el) =>
      el.classList.contains('msel')
        ? 'term'
        : el.classList.contains('campusmap__mode3d')
          ? '3d'
          : el.classList.contains('campusmap__compass')
            ? 'compass'
            : el.classList.contains('campusmap__close')
              ? 'close'
              : el.className,
    );
    // 3D sits immediately left of the compass: both describe the camera, and a
    // tilt gesture can press the toggle by itself, so it belongs where the eye
    // already is rather than in the 28 px zoom column.
    expect(kinds).toEqual(['term', '3d', 'compass', 'close']);
    const compass = cluster.querySelector('.campusmap__compass') as HTMLButtonElement;
    expect(compass.tagName).toBe('BUTTON');
    // In 2D it still resets bearing AND pitch: a two-finger pitch on a flat map
    // has to be undoable, and this is the control that says so. In 3D the
    // mode owns pitch and the label changes with it — see the compass test below.
    expect(compass.getAttribute('aria-label')).toBe('Reset north and tilt');
    const map = FakeMap.instances[0]!;
    await act(async () => {
      map.easeTo({ pitch: 40, bearing: 30, duration: 0 });
    });
    await act(async () => compass.click());
    expect(map.getPitch()).toBe(0);
    expect(map.getBearing()).toBe(0);
  });

  it('never marks a pin booked on someone else’s plan, even in a course you take', async () => {
    const mine = new Set(['CSE-8A|2026|2']);
    // Control: on YOUR plan the solid dot is exactly the point.
    render({ plan: planWithMeeting(), booked: mine });
    await settle();
    expect(container.querySelectorAll('.campusmap__marker--booked')).toHaveLength(1);

    // Read-only: same course, same booked set, but the plan is someone else's — so
    // your enrolment says nothing about it and must not be painted onto it.
    render({ plan: planWithMeeting(), booked: mine, readOnly: true });
    await settle();
    expect(container.querySelectorAll('.campusmap__marker')).toHaveLength(1);
    expect(container.querySelectorAll('.campusmap__marker--booked')).toHaveLength(0);
  });

  it('abbreviates a long building name on the card instead of cutting it off', async () => {
    const plan = planWithMeeting();
    const meeting = plan.entries[0]!.course.options[0]!.components[0]!.meetings[0]!;
    meeting.building = 'Computer Science and Engineering Building';
    meeting.location = 'Computer Science and Engineering Building 1202';
    render({ plan });
    await settle();
    act(() => {
      container.querySelector('.campusmap__marker')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelector('.campusmap__card-place')!.textContent).toBe('Computer Science & Eng Bldg');
  });

  it('lists a class outside the mapped area instead of counting it as drawn', async () => {
    render({ plan: planOffTheMap() });
    await settle();
    expect(container.querySelectorAll('.campusmap__marker')).toHaveLength(0);
    // Collapsed to a pill over the map until asked for.
    const pill = container.querySelector('.campusmap__unlocated-toggle') as HTMLButtonElement;
    expect(pill.textContent).toContain('1 not on the map');
    expect(container.querySelector('.campusmap__unlocated-list')).toBeNull();
    act(() => pill.click());
    expect(container.textContent).toContain('304 Arbor Drive — outside the mapped area');
    expect(container.textContent).not.toContain('No class locations to place yet');
    act(() => pill.click());
    expect(container.querySelector('.campusmap__unlocated-list')).toBeNull();
  });

  it('draws a class the opening frame misses, instead of calling it unmapped', async () => {
    // What "on the map" means is the ground the basemap covers, not whatever the
    // first frame happened to include. Framing the home view tightly on the
    // teaching core would otherwise have turned every outlying class — and, on a
    // phone, most of campus — into "outside the mapped area", about buildings this
    // map draws and the student can simply pan to.
    render({ plan: planFarButMapped() });
    await settle();
    expect(container.querySelectorAll('.campusmap__marker')).toHaveLength(1);
    expect(container.querySelector('.campusmap__unlocated-toggle')).toBeNull();
    expect(container.textContent).not.toContain('outside the mapped area');
  });

  it('says an online class is online rather than calling it unplaceable', async () => {
    render({ plan: planOnline() });
    await settle();
    act(() => (container.querySelector('.campusmap__unlocated-toggle') as HTMLButtonElement).click());
    expect(container.textContent).toContain('Live Online');
    expect(container.textContent).not.toContain('no location listed in TSS');
  });

  it('shows no pill at all when everything is on the map', async () => {
    render({ plan: planWithMeeting() });
    await settle();
    expect(container.querySelector('.campusmap__unlocated')).toBeNull();
  });

  it('applies host colours to the map once it is ready', async () => {
    await act(async () =>
      root.render(
        <CampusMap plan={planWithMeeting()} booked={new Set()} readOnly={false} onClose={() => {}} />,
      ),
    );
    await settle();
    const filters = FakeMap.instances[0]!.calls.filter(
      (c) => c.method === 'setFilter' && c.args[0] === 'hosts',
    );
    expect(JSON.stringify(filters.at(-1)!.args[1])).toContain('Center Hall');
  });

  it('shows the WebGL message, with the buildings as text, when the map never starts', async () => {
    // What a browser with no WebGL2 actually does: the map object is built, it
    // reports an error, and `load` never comes. There is no camera, so no home
    // frame either — which is exactly the case the fallback list's "every located
    // group" branch exists for, since nothing can be classed on-canvas yet.
    FakeMap.autoLoad = false;
    await act(async () =>
      root.render(
        <CampusMap plan={planWithMeeting()} booked={new Set()} readOnly={false} onClose={() => {}} />,
      ),
    );
    await settleConstructed();
    await act(async () => {
      FakeMap.instances[0]!.fire('error', { error: new Error('WebGL2 unavailable') });
    });
    const box = container.querySelector('.campusmap__nogl')!;
    expect(box.textContent).toContain('The campus map needs WebGL');
    expect(box.textContent).toContain('Center Hall');
    expect(container.querySelector('.campusmap__marker')).toBeNull();
    // It replaces the loading pane rather than sitting beside it.
    expect(container.querySelector('.campusmap__loading')).toBeNull();
  });

  it('still names the sittings TSS has not roomed when the map never starts', async () => {
    // The centred "No rooms from TSS yet" island lives inside the ready branch, so
    // in the WebGL fallback it cannot render — and the fallback's own list only
    // names LOCATED buildings. If the flag that suppresses the bottom-left island
    // were not tied to that branch, a Midterms view whose sittings TSS hasn't
    // roomed would explain itself nowhere at all.
    FakeMap.autoLoad = false;
    render({ plan: planWithUnroomedMidterms(), initialView: 'midterms' });
    await settleConstructed();
    // Same reasoning one step earlier: while the map is still loading there is no
    // home frame either, and the island must already be speaking.
    expect(container.querySelector('.campusmap__loading')).not.toBeNull();
    expect(container.querySelector('.campusmap__noroom-toggle')).not.toBeNull();
    await act(async () => {
      FakeMap.instances[0]!.fire('error', { error: new Error('WebGL2 unavailable') });
    });
    expect(container.querySelector('.campusmap__nogl')).not.toBeNull();
    // Not the centred island — it is not in the branch that rendered.
    expect(container.querySelector('.campusmap__empty--noroom')).toBeNull();
    // So the bottom-left island has to take over.
    const pill = container.querySelector('.campusmap__noroom-toggle') as HTMLButtonElement;
    expect(pill).not.toBeNull();
    expect(pill.textContent).toContain('2 without a room yet');
    act(() => pill.click());
    expect(container.textContent).toContain('CSE-8A Midterm 1 — no room listed in TSS yet');
    expect(container.textContent).toContain('CSE-8A Midterm 2 — no room listed in TSS yet');
  });

  it('keeps a loaded map — and its markers and controls — through a recoverable error', async () => {
    // A glyph, sprite or source failure arrives on the very same `error` event as
    // a fatal one. Swapping a working map for the no-WebGL panel over one 404
    // would be a lie to the student and would take their markers with it.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await act(async () =>
      root.render(
        <CampusMap plan={planWithMeeting()} booked={new Set()} readOnly={false} onClose={() => {}} />,
      ),
    );
    await settle();
    await act(async () => {
      FakeMap.instances[0]!.fire('error', {
        error: new Error('Failed to load glyph range 0-255'),
      });
    });
    expect(container.querySelector('.campusmap__nogl')).toBeNull();
    expect(container.querySelectorAll('.campusmap__marker')).toHaveLength(1);
    expect(container.querySelector('.campusmap__zoom')).not.toBeNull();
    expect(container.querySelector('.campusmap__attrib')).not.toBeNull();
    // Not fatal, but not swallowed either.
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Failed to load glyph range 0-255'));
    warn.mockRestore();
  });

  it('opens a card from a click on the CANVAS, because the markers no longer take the pointer', async () => {
    // The marker overlay is a sibling of the GL canvas, so a marker that takes
    // the pointer (`pointer-events: auto`) keeps a press on a chip or a dot
    // from ever reaching MapLibre: no pan, no zoom, and no card opened either.
    // The markers are transparent instead, and this is the path a real
    // mouse takes — MapLibre's own click, hit-tested against the drawn chips.
    // (MapLibre does not fire `click` after a drag, so a drag STARTED on a chip
    // pans and opens nothing; that half is the library's, and is verified in a
    // real browser rather than here.)
    render({ plan: planWithMeeting() });
    await settle();
    const map = FakeMap.instances[0]!;
    const marker = container.querySelector('.campusmap__marker') as HTMLElement;
    const [x, y] = marker.style.transform.match(/[0-9.]+/g)!.map(Number);
    expect(container.querySelector('.campusmap__card')).toBeNull();

    await act(async () => map.simulateMapClick(Number(x), Number(y)));
    expect(container.querySelector('.campusmap__card')).not.toBeNull();

    // ...and its chip is a target too, not just the 15 px dot.
    await act(async () => map.simulateMapClick(0, 0));
    expect(container.querySelector('.campusmap__card')).toBeNull();
    const chip = container.querySelector('.campusmap__chip') as HTMLElement;
    const chipX = Number(x) + parseFloat(chip.style.left) + 4;
    const chipY = Number(y) + parseFloat(chip.style.top) + 4;
    await act(async () => map.simulateMapClick(chipX, chipY));
    expect(container.querySelector('.campusmap__card')).not.toBeNull();
  });

  it('closes the open card when its own dot is clicked again, exactly as the marker handler does', async () => {
    // The canvas handler used to assign the hit key outright, so clicking the OPEN
    // marker returned the key already set and nothing happened — while the marker's
    // own onClick (the path a screen reader takes) toggled. One control, two answers.
    render({ plan: planWithMeeting() });
    await settle();
    const map = FakeMap.instances[0]!;
    const marker = container.querySelector('.campusmap__marker') as HTMLElement;
    const [x, y] = marker.style.transform.match(/[0-9.]+/g)!.map(Number);
    await act(async () => map.simulateMapClick(x, y));
    expect(container.querySelector('.campusmap__card')).not.toBeNull();
    await act(async () => map.simulateMapClick(x, y));
    expect(container.querySelector('.campusmap__card')).toBeNull();
    // ...and the chip comes back, because the card is no longer standing in for it.
    expect(container.querySelector('.campusmap__chip')).not.toBeNull();
  });

  it('spends one Escape, not two, when the card is hidden because its dot left the canvas', async () => {
    // Panning the dot off the canvas hides the card without clearing the
    // selection, so `open` stays truthy.
    // Keyed off `open` alone, the first Escape cleared a card nobody could see and
    // the student had to press it twice to leave the map.
    const onClose = render({ plan: planWithMeeting() });
    await settle();
    const map = FakeMap.instances[0]!;
    const marker = container.querySelector('.campusmap__marker') as HTMLElement;
    const [x, y] = marker.style.transform.match(/[0-9.]+/g)!.map(Number);
    await act(async () => map.simulateMapClick(x, y));
    expect(container.querySelector('.campusmap__card')).not.toBeNull();

    await act(async () => map.simulateUserPan(1, 0)); // dot off the canvas; card hidden
    await settle();
    expect(container.querySelector('.campusmap__card')).toBeNull();

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('lights the hovered marker and the canvas cursor from the same hit test', async () => {
    render({ plan: planWithMeeting() });
    await settle();
    const map = FakeMap.instances[0]!;
    const marker = container.querySelector('.campusmap__marker') as HTMLElement;
    const [x, y] = marker.style.transform.match(/[0-9.]+/g)!.map(Number);
    expect(container.querySelector('.campusmap__gl')!.classList.contains('is-over-marker')).toBe(false);
    await act(async () => map.simulateMapMouseMove(Number(x), Number(y)));
    expect(container.querySelector('.campusmap__gl')!.classList.contains('is-over-marker')).toBe(true);
    expect(container.querySelector('.campusmap__marker--hover')).not.toBeNull();
    await act(async () => map.simulateMapMouseMove(0, 0));
    expect(container.querySelector('.campusmap__gl')!.classList.contains('is-over-marker')).toBe(false);
    expect(container.querySelector('.campusmap__marker--hover')).toBeNull();
  });

  it('hides the open card once its dot pans off the canvas, and brings it back when the dot returns', async () => {
    // Without the cull the card outlives its marker — `project()` keeps answering
    // off-screen coordinates and `cardPlacement` clamps them back inside, so it
    // parks in a corner over open ocean with no dot and no way to relate it to
    // anything. Hidden rather than closed: the card IS the marker's chip, so
    // panning past it and back must not have thrown the selection away.
    render({ plan: planWithMeeting() });
    await settle();
    const map = FakeMap.instances[0]!;
    const marker = container.querySelector('.campusmap__marker') as HTMLElement;
    const [x, y] = marker.style.transform.match(/[0-9.]+/g)!.map(Number);
    await act(async () => map.simulateMapClick(Number(x), Number(y)));
    expect(container.querySelector('.campusmap__card')).not.toBeNull();

    await act(async () => map.simulateUserPan(1, 0)); // a degree of longitude: far off screen
    await settle();
    expect(container.querySelector('.campusmap__marker')).toBeNull();
    expect(container.querySelector('.campusmap__card')).toBeNull();

    await act(async () => map.simulateUserPan(-1, 0));
    await settle();
    expect(container.querySelector('.campusmap__marker')).not.toBeNull();
    expect(container.querySelector('.campusmap__card')).not.toBeNull();
  });

  it('falls back to the building list when the map never finishes starting, error or no error', async () => {
    // Neither a 404'd worker chunk nor a container the CSS cascade collapsed
    // to zero height produces a MapLibre `error`, so `gl.error` stays null and
    // the WebGL fallback never fires — the student watches "Loading campus…"
    // forever with a clean console. This is the other way in.
    // The suite's own fake clock only fakes Date (so the "today" slice is
    // stable); the load timer needs setTimeout faked too, and its own pump.
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(new Date(2026, 7, 16, 12));
    const tick = async (ms: number) => {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });
    };
    FakeMap.autoLoad = false;
    render({ plan: planWithMeeting() });
    for (let i = 0; i < 40 && FakeMap.instances.length === 0; i++) await tick(20);
    expect(FakeMap.instances.length).toBeGreaterThan(0);
    expect(container.querySelector('.campusmap__loading')).not.toBeNull();
    expect(container.querySelector('.campusmap__nogl')).toBeNull();

    await tick(MAP_LOAD_TIMEOUT_MS + 10);
    const nogl = container.querySelector('.campusmap__nogl');
    expect(nogl).not.toBeNull();
    expect(container.querySelector('.campusmap__loading')).toBeNull();
    // Not the WebGL sentence — nothing here says the browser turned anything off.
    expect(nogl!.textContent).toContain('The campus map didn’t load');
    expect(nogl!.textContent).not.toContain('WebGL');
    // It still names every building it would have drawn.
    expect(nogl!.textContent).toContain('Center Hall');
  });

  it('falls back to the building list when the campus data itself never arrives', async () => {
    // The third silent hang, and the nastiest: with no geometry there is no style
    // and no home frame, so `new MapLibreMap()` never runs — which means the load
    // timeout never even starts. Same class of cause as the stall above (an asset
    // the build was supposed to emit), so it needs the same exit.
    chunks.fail = true;
    render({ plan: planWithMeeting() });
    for (let i = 0; i < 20 && !container.querySelector('.campusmap__nogl'); i++) await pump();

    const nogl = container.querySelector('.campusmap__nogl');
    expect(nogl).not.toBeNull();
    expect(FakeMap.instances).toHaveLength(0); // no map was ever built — nothing could time out
    expect(container.querySelector('.campusmap__loading')).toBeNull();
    expect(nogl!.textContent).toContain('The campus map didn’t load');
    expect(nogl!.textContent).not.toContain('WebGL');
    expect(nogl!.textContent).toContain('Center Hall');
  });

  it('makes the planner behind the overlay unreachable while the map is open, and gives itself focus', async () => {
    // `aria-modal="true"` with no containment means 43 Tab presses to the
    // first marker, 31 of them through invisible planner controls.
    // Mirrors App's shape: the map renders inline, as a SIBLING of the planner,
    // not through a portal — which is exactly why `inert` goes on the siblings.
    const app = (withMap: boolean) => (
      <div className="app">
        <button id="planner-btn">open in TSS</button>
        {withMap && (
          <CampusMap plan={planWithMeeting()} booked={new Set()} readOnly={false} onClose={() => {}} />
        )}
      </div>
    );
    await act(async () => root.render(app(false)));
    const outside = container.querySelector('#planner-btn') as HTMLButtonElement;
    outside.focus();
    expect(document.activeElement).toBe(outside);

    await act(async () => root.render(app(true)));
    await settle();
    expect(outside.hasAttribute('inert')).toBe(true);
    const dialog = container.querySelector('.campusmap') as HTMLElement;
    expect(dialog.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(dialog);

    // ...and the planner comes back, with focus, when the map closes.
    await act(async () => root.render(app(false)));
    expect(outside.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(outside);
  });

  it('deselects the open marker on a background click', async () => {
    await act(async () =>
      root.render(
        <CampusMap plan={planWithMeeting()} booked={new Set()} readOnly={false} onClose={() => {}} />,
      ),
    );
    await settle();
    await act(async () => {
      container.querySelector('.campusmap__marker')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelector('.campusmap__card')).not.toBeNull();
    await act(async () => {
      FakeMap.instances[0]!.simulateMapClick(0, 0);
    });
    expect(container.querySelector('.campusmap__card')).toBeNull();
  });

  it('zoom buttons drive the map and ⟲ lights up once the student has moved it, by any control', async () => {
    await act(async () =>
      root.render(
        <CampusMap plan={planWithMeeting()} booked={new Set()} readOnly={false} onClose={() => {}} />,
      ),
    );
    await settle();
    const map = FakeMap.instances[0]!;
    const z0 = map.getZoom();
    await act(async () => (container.querySelector('button[aria-label="Zoom in"]') as HTMLButtonElement).click());
    expect(map.getZoom()).toBeGreaterThan(z0);
    const reset = container.querySelector('button[aria-label="Reset view"]') as HTMLButtonElement;
    expect(reset.disabled).toBe(false); // ⊕ counts as moving the view
    await act(async () => {
      map.simulateUserPan(0.01, 0);
    });
    await settle();
    expect(reset.disabled).toBe(false);
    await act(async () => reset.click());
    await settle();
    expect(reset.disabled).toBe(true);
  });

  it('has a 3D toggle that extrudes the buildings and tilts the camera, and comes back flat', async () => {
    render({ plan: planWithMeeting() });
    await settle();
    const map = FakeMap.instances[0]!;
    const btn = container.querySelector('button[aria-label="3D view"]') as HTMLButtonElement;
    expect(btn.getAttribute('aria-pressed')).toBe('false');

    await act(async () => btn.click());
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    // The extruded layers take over from the flat ones — one switch, both ways.
    expect(map.calls).toContainEqual({ method: 'setLayoutProperty', args: ['buildings-3d', 'visibility', 'visible'] });
    expect(map.calls).toContainEqual({ method: 'setLayoutProperty', args: ['buildings', 'visibility', 'none'] });
    // …and the camera stands up: the mode owns pitch and bearing.
    expect(map.getPitch()).toBe(CAMERA.mode3d.pitch);
    expect(map.getBearing()).toBe(CAMERA.mode3d.bearing);

    await act(async () => btn.click());
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    expect(map.getPitch()).toBe(0);
    expect(map.getBearing()).toBe(0);
    expect(map.calls).toContainEqual({ method: 'setLayoutProperty', args: ['buildings', 'visibility', 'visible'] });
  });

  it('a hand-tilt past the entry pitch stands the buildings up on its own', async () => {
    // The camera could always be tilted in 2D, which parked the map in a pose
    // UCSD's own map does not allow at all: flat buildings under a horizon.
    // Rather than take the gesture away, the mode follows it.
    render({ plan: planWithMeeting() });
    await settle();
    const map = FakeMap.instances[0]!;
    const btn = container.querySelector('button[aria-label="3D view"]') as HTMLButtonElement;
    expect(btn.getAttribute('aria-pressed')).toBe('false');

    // Inside the dead band: nothing moves, so a camera parked on the line cannot flap.
    await act(async () => void map.simulateUserTilt((CAMERA.enter3dPitch + CAMERA.exit3dPitch) / 2));
    expect(btn.getAttribute('aria-pressed')).toBe('false');

    await act(async () => void map.simulateUserTilt(CAMERA.enter3dPitch + 5));
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    expect(map.calls).toContainEqual({ method: 'setLayoutProperty', args: ['buildings-3d', 'visibility', 'visible'] });
    // The camera is left exactly where the hand put it — the layers follow the
    // gesture, not the other way round.
    expect(map.getPitch()).toBe(CAMERA.enter3dPitch + 5);
    expect(map.easeRequests.some((r) => r.pitch === CAMERA.mode3d.pitch)).toBe(false);

    // …and laying it back down flattens it again.
    await act(async () => void map.simulateUserTilt(CAMERA.exit3dPitch - 1));
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    expect(map.calls).toContainEqual({ method: 'setLayoutProperty', args: ['buildings', 'visibility', 'visible'] });
  });

  it("the 3D button's own tilt sweep cannot trip the pitch rule on its way past it", async () => {
    // easeTo fires the same `pitch` events a drag does, minus `originalEvent`.
    // Without that discriminator the button's 0 → 55 sweep would cross
    // exit3dPitch first and flip the mode straight back off under itself.
    render({ plan: planWithMeeting() });
    await settle();
    const map = FakeMap.instances[0]!;
    const btn = container.querySelector('button[aria-label="3D view"]') as HTMLButtonElement;
    await act(async () => btn.click());
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    // A camera event with no hand behind it, at a pitch that would mean "flat".
    await act(async () => void map.fire('pitch', {}));
    expect(btn.getAttribute('aria-pressed')).toBe('true');
  });

  it('Reset view lies the map flat AND turns 3D off, leaving no lit toggle over a flat map', async () => {
    // It already zeroed the pitch. Now that pitch decides the mode, a pressed
    // 3D toggle over a flattened camera is the one contradiction left.
    render({ plan: planWithMeeting() });
    await settle();
    const map = FakeMap.instances[0]!;
    const btn = container.querySelector('button[aria-label="3D view"]') as HTMLButtonElement;
    await act(async () => btn.click());
    expect(btn.getAttribute('aria-pressed')).toBe('true');

    const reset = container.querySelector('button[aria-label="Reset view"]') as HTMLButtonElement;
    await act(async () => reset.click());
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    expect(map.getPitch()).toBe(0);
    expect(map.calls).toContainEqual({ method: 'setLayoutProperty', args: ['buildings', 'visibility', 'visible'] });
  });

  it('hands the map its tree billboard once, and only once', async () => {
    // The sprite is computed, not fetched (tree-sprite.ts), and `trees-3d` names
    // it before it exists — so this is the step that makes 3D trees appear at
    // all. Once: MapLibre throws on a duplicate image id, and StrictMode runs
    // every effect twice in development.
    render({ plan: planWithMeeting() });
    await settle();
    const map = FakeMap.instances[0]!;
    const adds = map.calls.filter((c) => c.method === 'addImage' && c.args[0] === 'tree');
    expect(adds).toHaveLength(1);
    expect(adds[0]!.args[2]).toEqual({ pixelRatio: 2 });
    const img = adds[0]!.args[1] as { width: number; height: number; data: Uint8ClampedArray };
    expect(img.width).toBe(img.height);
    expect(img.data.length).toBe(img.width * img.height * 4);
  });

  it('the compass follows the bearing, and in 3D resets north WITHOUT flattening the map', async () => {
    render({ plan: planWithMeeting() });
    await settle();
    const map = FakeMap.instances[0]!;
    await act(async () => (container.querySelector('button[aria-label="3D view"]') as HTMLButtonElement).click());
    const compass = container.querySelector('button.campusmap__compass') as HTMLButtonElement;
    // Mode 3D's bearing is -25, so the needle turns +25 to keep pointing north.
    expect((compass.querySelector('svg') as unknown as SVGElement).style.transform).toContain('rotate(25deg)');
    expect(compass.getAttribute('aria-label')).toBe('Reset north');

    await act(async () => compass.click());
    expect(map.getBearing()).toBe(0);
    // Pitch untouched: the 3D button is what stands the camera up, so a compass
    // that flattened it would leave a pressed 3D toggle over a flat map.
    expect(map.getPitch()).toBe(CAMERA.mode3d.pitch);
    // The needle catches up on the next camera tick (rAF-throttled, so one pump).
    await pump();
    expect((compass.querySelector('svg') as unknown as SVGElement).style.transform).toContain('rotate(0deg)');
  });

  it('remembers no 3D between mounts — session-only, default 2D', async () => {
    render({ plan: planWithMeeting() });
    await settle();
    await act(async () => (container.querySelector('button[aria-label="3D view"]') as HTMLButtonElement).click());
    expect(container.querySelector('button[aria-label="3D view"]')!.getAttribute('aria-pressed')).toBe('true');

    await act(async () => root.unmount());
    root = createRoot(container);
    render({ plan: planWithMeeting() });
    await settle();
    expect(container.querySelector('button[aria-label="3D view"]')!.getAttribute('aria-pressed')).toBe('false');
    // Nothing about the map's camera may be persisted — the plan is; the view is not.
    expect(Object.keys(localStorage).some((k) => /3d|mode|pitch|bearing/i.test(k))).toBe(false);
  });

  it('opens on the view it was given', async () => {
    // (The default — Classes — is already asserted by 'floats a control island…' above.
    // Do NOT re-render the same root with a different initialView: it is initial state,
    // a prop change after mount is deliberately ignored.)
    render({ plan: planWithFinal(), initialView: 'finals' });
    await settle();
    expect(tabNamed('Finals').getAttribute('aria-selected')).toBe('true');
    expect(tabNamed('Classes').getAttribute('aria-selected')).toBe('false');
  });

  it('Finals: exam chips, date slices, "Filter by date", and the folded summary names the view', async () => {
    render({ plan: planWithFinal() });
    await settle();
    // Classes view: the Monday lecture is on the map, the final is not. Either way
    // the chip names the course and only the course — one row, no component label
    // (the card is what says LEC or Final; see the exam-card test below).
    expect(container.querySelector('.campusmap__chipcode')!.textContent).toBe('CSE-8A');
    expect(container.querySelectorAll('.campusmap__chiprow')).toHaveLength(1);
    act(() => tabNamed('Finals').click());
    expect(tabNamed('Finals').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('.campusmap__chipcode')!.textContent).toBe('CSE-8A');
    expect(container.querySelectorAll('.campusmap__chiprow')).toHaveLength(1);
    expect(sliceButtons().map((b) => b.textContent)).toEqual(['All', 'Dec 09']);
    expect(container.querySelector('.campusmap__slices')!.getAttribute('aria-label')).toBe('Filter by date');
    act(() => sliceButtons()[1]!.click());
    act(() => (container.querySelector('.campusmap__collapse') as HTMLButtonElement).click());
    expect(container.querySelector('.campusmap__summary')!.textContent).toBe('Finals · Dec 09');
  });

  it('Midterms: one slice per Mon–Sun week that has an exam, "Filter by week"', async () => {
    render({ plan: planWithMidterms() });
    await settle();
    act(() => tabNamed('Midterms').click());
    expect(sliceButtons().map((b) => b.textContent)).toEqual(['All', 'Oct 26–Nov 01', 'Nov 09–15']);
    expect(container.querySelector('.campusmap__slices')!.getAttribute('aria-label')).toBe('Filter by week');
    // Both sittings are in Center Hall, and both belong to one course: one marker,
    // one chip row — the chip does not grow with repeat sittings.
    expect(container.querySelectorAll('.campusmap__marker')).toHaveLength(1);
    expect(container.querySelectorAll('.campusmap__chiprow')).toHaveLength(1);
    // Picking the week of the second sitting leaves only that one on the map, which
    // the card is where you see: the chip says the course either way.
    act(() => sliceButtons()[2]!.click());
    act(() => {
      container.querySelector('.campusmap__marker')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect([...container.querySelectorAll('.campusmap__card-rows li')].map((li) => li.textContent)).toEqual([
      'Midterm 2 · Room 109',
    ]);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    act(() => tabNamed('Classes').click());
    expect(container.querySelector('.campusmap__slices')!.getAttribute('aria-label')).toBe('Filter by day');
  });

  it('opens on today’s exam date when the map opens on Finals on that day', async () => {
    vi.setSystemTime(new Date(2026, 11, 9, 9)); // Wed Dec 09 — the day of the final
    render({ plan: planWithFinal(), initialView: 'finals' });
    await settle();
    expect(sliceOn()).toBe('Dec 09');
  });

  it('says why an exam view is empty, per view', async () => {
    render({ plan: planWithMeeting() }); // classes only: no midterm, no final
    await settle();
    expect(container.querySelector('.campusmap__empty')).toBeNull();
    act(() => tabNamed('Midterms').click());
    expect(container.querySelector('.campusmap__empty')!.textContent).toBe(
      'No midterm locations yet — TSS hasn’t announced a dated midterm for these courses.',
    );
    act(() => tabNamed('Finals').click());
    expect(container.querySelector('.campusmap__empty')!.textContent).toBe(
      'No final exam locations yet. Pick sections that carry a final and they’ll appear here.',
    );
  });

  it('the marker card in an exam view is dated on the code row', async () => {
    render({ plan: planWithFinal(), initialView: 'finals' });
    await settle();
    act(() => {
      container.querySelector('.campusmap__marker')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const card = container.querySelector('.campusmap__card')!;
    expect(card.querySelector('.campusmap__card-place')!.textContent).toBe('York Hall');
    expect(card.querySelector('.campusmap__card-date')!.textContent).toBe('Wed Dec 09');
    expect([...card.querySelectorAll('.campusmap__card-rows li')].map((li) => li.textContent)).toEqual(['Final · Room 2622']);
  });

  it('Classes opens on All even on a day that has classes — the today rule is for exams', async () => {
    // The map opened on today's weekday, which quietly hid four fifths of the
    // plan with nothing on screen saying why. A week is what a class plan IS, so
    // Classes shows the week; an exam view still opens on the sitting you came for.
    vi.setSystemTime(new Date(2026, 7, 17, 9)); // Monday — and the fixture's lecture is on Mondays
    render({ plan: planWithMeeting() });
    await settle();
    expect(sliceOn()).toBe('All');
    // The day tabs still work when the student asks for one.
    act(() => sliceButtons()[1]!.click());
    expect(sliceOn()).toBe('Mon');
  });

  it('re-runs the today rule when the tab changes: All on Classes, today’s date on Finals', async () => {
    vi.setSystemTime(new Date(2026, 11, 9, 9)); // Wed Dec 09, the final's day; the Monday lecture isn't today
    render({ plan: planWithFinal() });
    await settle();
    expect(sliceOn()).toBe('All');
    act(() => tabNamed('Finals').click());
    expect(sliceOn()).toBe('Dec 09');
    // …and back: Classes has nothing today, so it opens on All again.
    act(() => tabNamed('Classes').click());
    expect(sliceOn()).toBe('All');
  });

  it('Midterms opens on this week’s bucket when it has a sitting, whatever was picked before', async () => {
    vi.setSystemTime(new Date(2026, 9, 28, 9)); // Wed Oct 28: the week of the Oct 31 midterm
    render({ plan: planWithMidterms() });
    await settle();
    act(() => tabNamed('Midterms').click());
    expect(sliceOn()).toBe('Oct 26–Nov 01');
    // A pick sticks within the view…
    act(() => sliceButtons()[2]!.click());
    expect(sliceOn()).toBe('Nov 09–15');
    // …but leaving and coming back re-runs the rule.
    act(() => tabNamed('Finals').click());
    act(() => tabNamed('Midterms').click());
    expect(sliceOn()).toBe('Oct 26–Nov 01');
  });

  it('keeps the pick when the active tab is clicked again', async () => {
    vi.setSystemTime(new Date(2026, 9, 28, 9)); // Wed Oct 28: the week of the Oct 31 midterm
    render({ plan: planWithMidterms() });
    await settle();
    act(() => tabNamed('Midterms').click());
    act(() => sliceButtons()[2]!.click());
    expect(sliceOn()).toBe('Nov 09–15');
    act(() => tabNamed('Midterms').click()); // still in the view: nothing to re-run
    expect(sliceOn()).toBe('Nov 09–15');
  });

  it('a card left open in one view does not survive a tab switch: Escape then closes the map', async () => {
    const onClose = render({ plan: planWithFinal() });
    await settle();
    act(() => {
      container.querySelector('.campusmap__marker')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelector('.campusmap__card')).not.toBeNull();
    act(() => tabNamed('Finals').click());
    expect(container.querySelector('.campusmap__card')).toBeNull();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    // …and coming back does not resurrect it.
    act(() => tabNamed('Classes').click());
    expect(container.querySelector('.campusmap__card')).toBeNull();
  });

  it('says TSS has listed no room yet — icon, title, the sittings — instead of "not on the map"', async () => {
    render({ plan: planWithUnroomedMidterms() });
    await settle();
    act(() => tabNamed('Midterms').click());
    expect(container.querySelectorAll('.campusmap__marker')).toHaveLength(0);
    const empty = container.querySelector('.campusmap__empty--noroom')!;
    expect(empty).not.toBeNull();
    expect(empty.querySelector('.empty__mark')).not.toBeNull();
    expect(empty.querySelector('.empty__title')!.textContent).toBe('No rooms from TSS yet');
    expect(empty.querySelector('.empty__text')!.textContent).toBe(
      'TSS hasn’t listed a room for these midterms yet — check back after browsing the course again.',
    );
    expect([...empty.querySelectorAll('.campusmap__noroom-list li')].map((li) => li.textContent)).toEqual([
      'CSE-8A Midterm 1',
      'CSE-8A Midterm 2',
    ]);
    // A sitting with no place is not "not on the map" — that list must not appear.
    expect(container.querySelector('.campusmap__unlocated')).toBeNull();
    expect(container.textContent).not.toContain('not on the map');
    expect(container.textContent).not.toContain('mapped part of campus');
  });

  it('with some sittings placed, the roomless ones get their own bottom-left line, not the "not on the map" list', async () => {
    render({ plan: planWithMixedMidterms() });
    await settle();
    act(() => tabNamed('Midterms').click());
    expect(container.querySelectorAll('.campusmap__marker')).toHaveLength(1);
    expect(container.querySelector('.campusmap__empty')).toBeNull();
    expect(container.textContent).not.toContain('not on the map');
    const pill = container.querySelector('.campusmap__noroom-toggle') as HTMLButtonElement;
    expect(pill.textContent).toContain('1 without a room yet');
    act(() => pill.click());
    expect(container.textContent).toContain('CSE-8A Midterm 2 — no room listed in TSS yet');
  });

  it('a vertical wheel over the slice row scrolls it sideways (mouse users have no other way in)', async () => {
    render({ plan: planWithMidterms() });
    await settle();
    act(() => tabNamed('Midterms').click());
    const row = container.querySelector('.campusmap__slices') as HTMLDivElement;
    // jsdom lays nothing out; give the row an overflow to scroll.
    Object.defineProperty(row, 'scrollWidth', { value: 420, configurable: true });
    Object.defineProperty(row, 'clientWidth', { value: 316, configurable: true });
    const consumed = !row.dispatchEvent(new WheelEvent('wheel', { deltaY: 40, bubbles: true, cancelable: true }));
    expect(consumed).toBe(true);
    expect(row.scrollLeft).toBe(40);
    // A sideways gesture is the browser's own business.
    const passed = row.dispatchEvent(new WheelEvent('wheel', { deltaX: 30, deltaY: 5, bubbles: true, cancelable: true }));
    expect(passed).toBe(true);
  });

  it('the no-room copy names the view: classes, midterms, finals', async () => {
    const course = courseWithMeeting();
    const meeting = course.options[0]!.components[0]!.meetings[0]!;
    delete (meeting as { building?: string }).building;
    delete (meeting as { room?: string }).room;
    delete (meeting as { location?: string }).location;
    course.options[0]!.final = { date: '2026-12-09', start: '11:30', end: '14:29', modality: 'In Person' };
    render({ plan: { version: 1, term: { year: '2026', period: '2', label: 'Fall 2026' }, entries: [{ course, selectedOptionId: course.options[0]!.id, color: '231' }] } });
    await settle();
    expect(container.querySelector('.campusmap__empty--noroom .empty__text')!.textContent).toContain('for these classes yet');
    act(() => tabNamed('Finals').click());
    expect(container.querySelector('.campusmap__empty--noroom .empty__text')!.textContent).toContain('for these finals yet');
  });
});
