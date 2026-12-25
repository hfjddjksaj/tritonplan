/** What makes a calendar's course blocks glass: two classes and three custom properties for styles/skins.css. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { UserPrefs } from '@triton/shared';
import type { MeetingInstance } from '../../lib/layout';
import type { FinalItem } from '../../lib/plan';
import { GLASS } from '../../lib/skins/look';
import { fixedPrefsStore } from '../../lib/skins/store';
import { CalendarGrid } from '../CalendarGrid';
import { FinalsCalendar } from '../FinalsCalendar';
import { glassSupported } from './glass';
import { SkinProvider } from './SkinProvider';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Variant = 'desktop' | 'fit' | 'scroll';
const noop = () => {};
const lecture: MeetingInstance = {
  courseId: 'CSE-8A|2026|3', courseCode: 'CSE-8A', typeText: 'Lecture', type: 'LE', hue: 231,
  start: '11:00', end: '11:50', day: 'Mon', full: false,
};
const exam: FinalItem = {
  courseId: 'CSE-8A|2026|3', courseCode: 'CSE-8A', title: 'CSE-8A', hue: 231, full: false,
  final: { date: '2027-03-15', start: '11:30', end: '14:29', modality: 'In Person' },
};
const week = (variant?: Variant) => (
  <CalendarGrid instances={[lecture]} onOpenCourse={noop} onOpenLocation={noop} onFocusCourse={noop} variant={variant} />
);
const exams = (variant?: Variant) => <FinalsCalendar finals={[exam]} onOpenCourse={noop} variant={variant} />;

const jan20 = () => new Date(2027, 0, 20);
const under = (prefs: UserPrefs | null, ui: ReactNode) => (
  <SkinProvider store={fixedPrefsStore(prefs)} seed={7} now={jan20}>{ui}</SkinProvider>
);

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn(); // not in jsdom; the Days view opens at today's column
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

/** The calendar's outermost element, once `ui` is on screen. */
function host(ui: ReactNode): HTMLElement {
  act(() => root.render(ui));
  return container.firstElementChild as HTMLElement;
}
const glassVars = ({ style }: HTMLElement) =>
  Object.fromEntries(Array.from(style, (name) => [name, style.getPropertyValue(name)]).filter(([name]) => name.startsWith('--glass-')));
const DEFAULT_GLASS = { '--glass-fill': '52%', '--glass-ink': '26.4%', '--glass-tag': '20.64%' };
/** The stylesheet without its comments, from disk: jsdom applies none, and Vitest hands an imported one over empty. */
const sheet = readFileSync(join(import.meta.dirname, '../../styles/skins.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** The one block of `css` that opens with `opening`, to its own closing brace, and what stands around it. */
function block(css: string, opening: string): { before: string; inside: string; after: string; outside: string } {
  const parts = css.split(`${opening} {`);
  expect(parts, opening).toHaveLength(2);
  const [before, rest] = parts;
  let end = 0;
  for (let depth = 1; end < rest.length; end++) {
    if (rest[end] === '{') depth++;
    if (rest[end] === '}' && --depth === 0) break;
  }
  expect(end, opening).toBeLessThan(rest.length);
  const after = rest.slice(end + 1);
  return { before, inside: rest.slice(0, end), after, outside: before + after };
}
/** A block that may be see-through, in a calendar with a scene in it. */
const ON_SCENE = ':has(.skinlayer__scene) .block:not(.block--full)';

describe('glass course blocks', () => {
  it('marks a desktop calendar as glass with its blur and the three variables', () => {
    const el = host(under(null, week()));
    expect(el.className).toBe('cal-wrap glass glass--b7');
    expect(glassVars(el)).toEqual(DEFAULT_GLASS);
  });

  it("carries the student's own values", () => {
    const el = host(under({ glassFill: 0.3, glassBlur: 20 }, week()));
    expect(el.className).toBe('cal-wrap glass glass--b20');
    expect(glassVars(el)).toEqual({ '--glass-fill': '30%', '--glass-ink': '38.5%', '--glass-tag': '30.1%' });
  });

  it.each(['fit', 'scroll'] as const)('never on the phone variant %s', (variant) => {
    for (const [ui, className] of [[week(variant), 'cal-wrap'], [exams(variant), 'fincal']] as const) {
      const el = host(under(null, ui));
      expect(el.className).toBe(`${className} cal--${variant}`);
      expect(glassVars(el)).toEqual({});
    }
  });

  it('not at 100% opacity, not with the skin off, not without a provider', () => {
    for (const ui of [under({ glassFill: 1 }, week()), under({ skin: 'off' }, week()), week()]) {
      const el = host(ui);
      expect(el.className).toBe('cal-wrap');
      expect(glassVars(el)).toEqual({});
    }
  });

  it('the exam calendar follows the same rule', () => {
    const glass = host(under(null, exams()));
    expect(glass.className).toBe('fincal glass glass--b7');
    expect(glassVars(glass)).toEqual(DEFAULT_GLASS);
    for (const ui of [under({ glassFill: 1 }, exams()), under({ skin: 'off' }, exams()), exams()]) {
      const el = host(ui);
      expect(el.className).toBe('fincal');
      expect(glassVars(el)).toEqual({});
    }
  });

  it('is see-through only where it can also blur, with a scene behind it, and never on a full block', () => {
    const guard = '@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))'
      + ' and (color: color-mix(in srgb, red, blue)) and selector(:has(*))';
    const { inside, outside } = block(sheet, guard);
    expect(outside).not.toMatch(/\.glass|backdrop-filter|color-mix/);
    const selectors = [...inside.matchAll(/([^{};]*\.block[^{};]*)\{/g)].map(([, selector]) => selector.trim());
    expect(selectors.length).toBeGreaterThan(GLASS.blurMax - GLASS.blurMin);
    // The class is on the calendar as soon as a skin is chosen; the scene is in it once its art has arrived.
    for (const selector of selectors) {
      expect(selector).toMatch(/^\.glass(--b\d+)?:has\(\.skinlayer__scene\) \.block/);
      expect(selector).toContain(':not(.block--full)');
    }
  });

  it('is solid again on paper and for who asks for less transparency, more contrast or a palette of their own', () => {
    const { inside: media, before, after } = block(sheet,
      '@media print, (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)');
    const rules = [...media.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .map(([, selector, body]) => [selector.trim(), body.split(';').map((line) => line.trim()).filter(Boolean)]);
    expect(rules).toEqual([
      ['.glass', ['--glass-fill: 100% !important', '--glass-ink: 0% !important', '--glass-tag: 0% !important']],
      [`.glass${ON_SCENE}`, ['--rim: 0 0 transparent', '-webkit-backdrop-filter: none', 'backdrop-filter: none']],
    ]);
    // It outdoes a blur by coming last: its selector weighs the same as theirs.
    expect(before).toContain(`.glass--b${GLASS.blurMax}${ON_SCENE} {`);
    expect(after).not.toMatch(/backdrop-filter|--glass-|--rim:/);
  });

  it('has a blur of its own, in literal pixels, for every whole number the student can choose', () => {
    const rules = [...sheet.matchAll(/\.glass--b(\d+):has\(\.skinlayer__scene\) \.block:not\(\.block--full\)\s*\{([^}]*)\}/g)];
    const written = rules.map(([, n, body]) => [Number(n), body.split(';').map((line) => line.trim()).filter(Boolean)]);
    const wanted = Array.from({ length: GLASS.blurMax - GLASS.blurMin + 1 }, (_, i) => {
      const n = GLASS.blurMin + i;
      return [n, [`-webkit-backdrop-filter: blur(${n}px) saturate(1.2)`, `backdrop-filter: blur(${n}px) saturate(1.2)`]];
    });
    expect(written).toEqual(wanted);
    // Some Safaris drop the blur when a variable is anywhere in the value, and leave the block see-through.
    expect(sheet).not.toMatch(/backdrop-filter:[^;]*var\(/);
  });
});

describe('glassSupported', () => {
  /** A browser that knows these properties, `color-mix` and `:has()`, on a system that asks for `media`, if anything. */
  function browser(properties: string[], { mixes = true, has = true, asks = '' } = {}) {
    const supports = (property: string, value?: string) => {
      if (value === undefined) return property === 'selector(:has(*))' && has;
      return value.startsWith('color-mix(') ? mixes : properties.includes(property);
    };
    vi.stubGlobal('CSS', { supports });
    vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: media === asks }));
  }

  it('is false where CSS.supports is missing, and under reduced transparency, more contrast or a forced palette', () => {
    vi.stubGlobal('CSS', undefined);
    expect(glassSupported()).toBe(false);
    vi.stubGlobal('CSS', {});
    expect(glassSupported()).toBe(false);

    browser(['backdrop-filter']);
    expect(glassSupported()).toBe(true);
    for (const asks of ['(prefers-reduced-transparency: reduce)', '(prefers-contrast: more)', '(forced-colors: active)']) {
      browser(['backdrop-filter'], { asks });
      expect(glassSupported()).toBe(false);
    }
  });

  it('takes the blur under either name, and needs color-mix and :has() as well', () => {
    browser(['-webkit-backdrop-filter']);
    expect(glassSupported()).toBe(true);
    browser([]);
    expect(glassSupported()).toBe(false);
    browser(['backdrop-filter'], { mixes: false });
    expect(glassSupported()).toBe(false);
    browser(['backdrop-filter'], { has: false });
    expect(glassSupported()).toBe(false);
  });
});
