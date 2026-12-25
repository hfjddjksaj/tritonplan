import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { PlanEntry } from '@triton/shared';
import { makeClashPlan, makeCourse } from '../lib/fixtures';
import { sharedController } from '../hooks/sharedController';
import { CourseCard } from './CourseCard';
import { CoursePanel } from './CoursePanel';
import { TooltipLayer, TIP_DELAY } from './Tooltip';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Entry whose EVERY option has zero seats — courseFull(course) === true. */
function fullEntry(): PlanEntry {
  const course = makeCourse('CHEM-43A');
  course.options = course.options.map((o) => ({ ...o, seatsAvailable: 0, limit: 23 }));
  return { course, selectedOptionId: course.options[0]!.id, color: '10' };
}

describe('CourseCard booked state', () => {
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

  function renderCard(booked: boolean, onToggleBooked = vi.fn()) {
    act(() => {
      root.render(
        <CourseCard
          entry={fullEntry()} index={0} conflicted={false}
          booked={booked} onToggleBooked={onToggleBooked}
          onSelect={() => {}} onRemove={() => {}} onOpenTss={() => {}}
        />,
      );
    });
    return onToggleBooked;
  }

  it('booked replaces Full: green badge, no gray card, selected code not grayed', () => {
    renderCard(true);
    expect(container.querySelector('.tag--booked')?.textContent).toBe('Enrolled');
    expect(container.querySelector('.tag--full')).toBeNull();
    expect(container.querySelector('.course-card')!.classList.contains('course-card--full')).toBe(false);
    expect(container.querySelector('.picker__selected--full')).toBeNull(); // collapsed by default
  });

  it('not booked + all sections 0 seats keeps today\'s Full treatment', () => {
    renderCard(false);
    expect(container.querySelector('.tag--full')?.textContent).toBe('Full');
    expect(container.querySelector('.tag--booked')).toBeNull();
    expect(container.querySelector('.course-card')!.classList.contains('course-card--full')).toBe(true);
    expect(container.querySelector('.picker__selected--full')).not.toBeNull();
  });

  it('the action-row toggle reads "mark booked" / "unmark" and fires the callback', () => {
    const spy = renderCard(false);
    const btn = [...container.querySelectorAll('button')].find((b) => b.textContent === 'mark enrolled')!;
    act(() => btn.click());
    expect(spy).toHaveBeenCalledTimes(1);
    renderCard(true);
    expect([...container.querySelectorAll('button')].some((b) => b.textContent === 'unmark')).toBe(true);
  });

  describe('a course TSS itself reports as booked', () => {
    function render(bookedByTss: boolean) {
      act(() => {
        root.render(
          <CourseCard
            entry={fullEntry()} index={0} conflicted={false}
            booked={true} bookedByTss={bookedByTss} onToggleBooked={vi.fn()}
            onSelect={() => {}} onRemove={() => {}} onOpenTss={() => {}}
          />,
        );
      });
    }

    it('drops the toggle — enrolment is TSS\'s fact, not a preference', () => {
      render(true);
      expect(container.querySelector('.tag--booked')?.textContent).toBe('Enrolled');
      expect([...container.querySelectorAll('button')].some((b) => b.textContent === 'unmark')).toBe(false);
    });

    it('keeps the toggle for a course TSS has said nothing about', () => {
      render(false);
      expect([...container.querySelectorAll('button')].some((b) => b.textContent === 'unmark')).toBe(true);
    });
  });

  describe('booked, but not the section on the grid', () => {
    function render(code?: string, over: { readOnly?: boolean; shared?: boolean } = {}) {
      const onSelect = vi.fn();
      act(() => {
        root.render(
          <CourseCard
            entry={fullEntry()} index={0} conflicted={false}
            booked={true} bookedByTss={true}
            {...(code ? { bookedOption: { id: `id of ${code}`, code } } : {})}
            onSelect={onSelect} onRemove={() => {}} onOpenTss={() => {}}
            {...over}
          />,
        );
      });
      return onSelect;
    }
    const openAlert = () => act(() => (container.querySelector('.tag--alert') as HTMLButtonElement).click());
    const actions = () => [...document.querySelectorAll<HTMLButtonElement>('.bookedpop .mappop__actions button')];

    it('puts an alert chip beside Booked, naming the package TSS actually has', () => {
      render('P-002-004');
      const warn = container.querySelector('.tag--alert');
      expect(warn?.querySelector('svg')).not.toBeNull(); // drawn, not typed — see WarnCircle
      expect(warn?.tagName).toBe('BUTTON'); // opens the explanation, not hover-only
      // The hover wording lives in the tooltip layer, not a `title`; the
      // package still has to be named to a screen reader either way.
      expect(warn?.getAttribute('title')).toBeNull();
      expect(warn?.getAttribute('aria-label')).toMatch(/TSS has P-002-004/);
    });

    it('opens a popover naming both packages, and changes nothing until asked', () => {
      const onSelect = render('P-002-004');
      openAlert();
      const pop = document.querySelector('.bookedpop');
      expect(pop?.textContent).toContain('P-002-004'); // what TSS has
      expect(pop?.textContent).toContain('P-001-001'); // what the plan shows
      expect(actions().map((b) => b.textContent)).toEqual(['Change']);
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('Change puts the plan on the section TSS has, in one click', () => {
      const onSelect = render('P-002-004');
      openAlert();
      act(() => actions()[0]!.click());
      expect(onSelect.mock.calls).toEqual([['id of P-002-004']]);
      expect(document.querySelector('.bookedpop')).toBeNull();
      expect(container.querySelector('.picker__list')).toBeNull(); // no list to hunt through
    });

    it('explains but offers no Change where the plan cannot be edited', () => {
      render('P-002-004', { readOnly: true }); // an archived term
      openAlert();
      expect(document.querySelector('.bookedpop')?.textContent).toContain('P-002-004');
      expect(actions()).toEqual([]);
    });

    it('through the rail: Change picks the right section and the alert goes away', () => {
      const plan = makeClashPlan();
      const id = plan.entries[0]!.course.id;
      function Host() {
        const [view, setView] = useState(plan);
        const ctl = sharedController(view, (courseId, optionId) =>
          setView((v) => ({
            ...v,
            entries: v.entries.map((e) => (e.course.id === courseId ? { ...e, selectedOptionId: optionId } : e)),
          })));
        return (
          <CoursePanel
            ctl={{
              ...ctl, readOnly: false, shared: false,
              bookedIds: new Set([id]), tssBookedIds: new Set([id]), bookedOptionCodes: new Map([[id, 'P-002']]),
            }}
          />
        );
      }
      act(() => root.render(<Host />));
      expect(container.querySelector('.picker__selected')?.textContent).toBe('P-001');
      openAlert();
      act(() => actions()[0]!.click());
      expect(container.querySelector('.picker__selected')?.textContent).toBe('P-002');
      expect(container.querySelector('.tag--alert')).toBeNull();
      expect(document.querySelector('.bookedpop')).toBeNull();
    });

    it('stays quiet when the two agree — silence is the normal case', () => {
      render();
      expect(container.querySelector('.tag--alert')).toBeNull();
      expect(container.querySelector('.tag--booked')?.textContent).toBe('Enrolled');
    });
  });
});

describe('CourseCard waitlisted state', () => {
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

  function render(props: { booked?: boolean; waitlisted?: boolean }) {
    act(() => {
      root.render(
        <CourseCard
          entry={fullEntry()} index={0} conflicted={false}
          booked={props.booked ?? false}
          waitlisted={props.waitlisted}
          onSelect={() => {}} onRemove={() => {}} onOpenTss={() => {}}
        />,
      );
    });
  }

  it('takes the badge slot from Full — a place in the queue is the better news', () => {
    render({ waitlisted: true });
    expect(container.querySelector('.tag--waitlisted')?.textContent).toBe('Waitlisted');
    expect(container.querySelector('.tag--full')).toBeNull();
    expect(container.querySelector('.tag--booked')).toBeNull();
  });

  it('does not grey the card out: the student has a place in this course', () => {
    render({ waitlisted: true });
    expect(container.querySelector('.course-card')!.classList.contains('course-card--full')).toBe(false);
  });

  it('never shows next to Booked — enrolled beats queued', () => {
    // Both at once would be TSS contradicting itself; the enrolment is the one
    // that decides what the student should do next.
    render({ booked: true, waitlisted: true });
    expect(container.querySelector('.tag--booked')?.textContent).toBe('Enrolled');
    expect(container.querySelector('.tag--waitlisted')).toBeNull();
  });

  it('says THAT the student is queued, and nowhere says where in the queue', () => {
    // The position is not a prop, so the guard is on what the card actually
    // says — badge, label, and the hover wording, the one place a position
    // could leak back in. A number that moves as others drop, on a page TSS
    // never prints one on, can only ever be believed and be wrong.
    vi.useFakeTimers();
    const layerHost = document.createElement('div');
    document.body.appendChild(layerHost);
    const layer = createRoot(layerHost);
    act(() => layer.render(<TooltipLayer />));
    try {
      render({ waitlisted: true });
      const badge = container.querySelector('.tag--waitlisted')!;
      expect(badge.textContent).toBe('Waitlisted');
      expect(badge.getAttribute('aria-label')).toBeNull();
      // jsdom has no PointerEvent, and React delivers onPointerEnter off `pointerover`;
      // a MouseEvent carrying pointerType is indistinguishable to the code.
      const enter = new MouseEvent('pointerover', { bubbles: true });
      Object.defineProperty(enter, 'pointerType', { value: 'mouse' });
      act(() => { badge.dispatchEvent(enter); });
      act(() => { vi.advanceTimersByTime(TIP_DELAY + 10); });
      const bubble = document.querySelector('[role="tooltip"]');
      expect(bubble?.textContent).toBe("TSS has you on this course's waitlist. You are not enrolled.");
      expect(bubble?.textContent).not.toMatch(/\d|position/i);
    } finally {
      act(() => layer.unmount());
      layerHost.remove();
      vi.useRealTimers();
    }
  });

  it('hides the manual mark toggle — the queue is TSS\'s fact, not a preference', () => {
    render({ waitlisted: true });
    expect([...container.querySelectorAll('button')].some((b) => b.textContent === 'mark enrolled')).toBe(false);
  });

  describe('queued, but not for the section on the grid', () => {
    function renderQueued(props: { waitlisted?: boolean; booked?: boolean; code?: string }) {
      const onSelect = vi.fn();
      act(() => {
        root.render(
          <CourseCard
            entry={fullEntry()} index={0} conflicted={false}
            booked={props.booked ?? false}
            waitlisted={props.waitlisted}
            bookedByTss={props.booked ?? false}
            {...(props.code ? { bookedOption: { id: `id of ${props.code}`, code: props.code } } : {})}
            onSelect={onSelect} onRemove={() => {}} onOpenTss={() => {}}
          />,
        );
      });
      return onSelect;
    }

    it('puts the alert chip beside Waitlisted, in the queue\'s own colour', () => {
      renderQueued({ waitlisted: true, code: 'P-003-004' });
      const warn = container.querySelector('.tag--alert');
      expect(warn?.tagName).toBe('BUTTON');
      expect(warn?.classList.contains('tag--alert-queued')).toBe(true);
      expect(warn?.querySelector('svg')).not.toBeNull(); // drawn, not typed
      expect(warn?.getAttribute('aria-label')).toMatch(/queued for P-003-004/);
    });

    it('says QUEUED, never enrolled — the one word this card must not get wrong', () => {
      const onSelect = renderQueued({ waitlisted: true, code: 'P-003-004' });
      expect(container.querySelector('.tag--alert')?.getAttribute('aria-label'))
        .not.toMatch(/booked|enrolled/i);
      act(() => (container.querySelector('.tag--alert') as HTMLButtonElement).click());
      const pop = document.querySelector('.bookedpop')!;
      expect(pop.textContent).toContain('TSS has you queued for');
      expect(pop.textContent).toContain('P-003-004'); // the package TSS has them queued for
      expect(pop.textContent).toContain('P-001-001'); // the one the plan shows
      expect(pop.querySelector('.eyebrow')?.textContent).toBe('Waitlisted section');
      expect(pop.querySelector('.bookedpop__code--queued')).not.toBeNull();
      // Same offer as the enrolled half: one click puts the plan on that section.
      const change = [...pop.querySelectorAll<HTMLButtonElement>('.mappop__actions button')];
      expect(change.map((b) => b.textContent)).toEqual(['Change']);
      act(() => change[0]!.click());
      expect(onSelect.mock.calls).toEqual([['id of P-003-004']]);
    });

    it('keeps the red circle for an ENROLMENT elsewhere — one slot, two shapes', () => {
      renderQueued({ booked: true, code: 'P-002-004' });
      const warn = container.querySelector('.tag--alert');
      expect(warn?.classList.contains('tag--alert-queued')).toBe(false);
      expect(warn?.getAttribute('aria-label')).toMatch(/TSS has P-002-004/);
    });

    it('stays quiet when the queued package is the one planned', () => {
      renderQueued({ waitlisted: true });
      expect(container.querySelector('.tag--alert')).toBeNull();
      expect(container.querySelector('.tag--waitlisted')?.textContent).toBe('Waitlisted');
    });

    it('says nothing for a course that is neither booked nor queued', () => {
      // The code can only reach the card for a course TSS reported; a term whose
      // workspace never took the push leaves both states false, and an alert with
      // no standing behind it would be a warning about nothing.
      renderQueued({ code: 'P-003-004' });
      expect(container.querySelector('.tag--alert')).toBeNull();
    });
  });
});
