/** Rendered with createRoot + act (see DistanceBar.test.tsx). Only `Date` is
 *  faked so React's act keeps working. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Term } from '@triton/shared';
import { TermSwitcher } from './TermSwitcher';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FALL_2026: Term = { year: '2026', period: '2', label: 'Fall 2026' };

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-06T20:00:00Z'));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe('TermSwitcher creatable cells', () => {
  it('turns the missing Winter cell into a create button and leaves Spring inert', () => {
    const onCreate = vi.fn();
    act(() =>
      root.render(
        <TermSwitcher
          terms={[FALL_2026]}
          activeKey="2026|2"
          activeLabel="Fall 2026"
          archived={false}
          onSwitch={() => {}}
          onCreate={onCreate}
        />,
      ),
    );
    act(() => container.querySelector<HTMLButtonElement>('.termsw__trigger')!.click());

    const spring = [...container.querySelectorAll('.termsw__cell--placeholder')].find(
      (el) => el.tagName === 'SPAN',
    );
    expect(spring).toBeTruthy();

    const winter = container.querySelector<HTMLButtonElement>(
      'button.termsw__cell--placeholder[aria-label="Create Winter 2026"]',
    );
    expect(winter).toBeTruthy();
    expect(winter!.hasAttribute('title')).toBe(false); // the shared tip(), never the OS tooltip
    act(() => winter!.click());

    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(onCreate).toHaveBeenCalledWith({ year: '2026', period: '3', label: 'Winter 2026' });
    expect(container.querySelector('.termsw__panel')).toBeNull();
  });
});

describe('TermSwitcher archived terms', () => {
  const WINTER_2026: Term = { year: '2026', period: '3', label: 'Winter 2026' };
  const show = (archived: boolean) =>
    act(() =>
      root.render(
        <TermSwitcher
          terms={[FALL_2026, WINTER_2026]}
          activeKey={archived ? '2026|2' : '2026|3'}
          activeLabel={archived ? 'Fall 2026' : 'Winter 2026'}
          archived={archived}
          onSwitch={() => {}}
          onCreate={() => {}}
        />,
      ),
    );
  const mark = (el: Element) => el.querySelector('[role="img"][aria-label="Archived"]');

  it('marks the archived term and only it, and its name is still all the text there is', () => {
    vi.setSystemTime(new Date(2026, 11, 25)); // Fall 2026 is archived on December 20
    show(false);
    const trigger = container.querySelector<HTMLButtonElement>('.termsw__trigger')!;
    expect(mark(trigger)).toBeNull();
    act(() => trigger.click());
    const cells = [...container.querySelectorAll('button.termsw__cell')];
    expect(cells.map((c) => [c.textContent, mark(c) !== null])).toEqual([['Fall 2026', true], ['Winter 2026', false]]);
  });

  it('marks the term on screen when that one is archived', () => {
    vi.setSystemTime(new Date(2026, 11, 25));
    show(true);
    expect(mark(container.querySelector('.termsw__trigger')!)).not.toBeNull();
  });
});
