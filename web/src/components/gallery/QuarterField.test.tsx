import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Dialog } from '../Dialog';
import { QuarterField } from './QuarterField';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-12-25T12:00:00');
let container: HTMLDivElement;
let root: Root;
const onChange = vi.fn();
const onClose = vi.fn();

function Harness({ value: first = null, problem, inDialog }: { value?: string | null; problem?: string; inDialog?: boolean }) {
  const [value, setValue] = useState(first);
  const field = (
    <QuarterField
      value={value}
      problem={problem}
      now={NOW}
      onChange={(code) => {
        onChange(code);
        setValue(code);
      }}
    />
  );
  return inDialog ? <Dialog label="Question" onClose={onClose}>{field}</Dialog> : field;
}

beforeEach(() => {
  onChange.mockReset();
  onClose.mockReset();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  // A browser gives no focus to what is hidden, which the panel is until it has its place; jsdom would.
  const focus = HTMLElement.prototype.focus;
  vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement, options) {
    if (!this.closest('[style*="visibility: hidden"]')) focus.call(this, options);
  });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const render = (p: Parameters<typeof Harness>[0] = {}) => act(() => root.render(<StrictMode><Harness {...p} /></StrictMode>));
const button = () => document.body.querySelector<HTMLButtonElement>('.msel')!;
const panel = () => document.body.querySelector('.gal-quarters');
const cells = () => [...document.body.querySelectorAll<HTMLButtonElement>('.gal-years button')];
const focused = () => document.activeElement!.getAttribute('aria-label');
const press = (key: string) => act(() => {
  document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
});
const says = (el: Element) => el.getAttribute('aria-labelledby')!.split(' ').map((id) => document.getElementById(id)!.textContent).join(' ');

describe('the field for a quarter', () => {
  it('says what it is and what is chosen in it', () => {
    render();
    expect(says(button())).toBe('Quarter Choose a quarter');
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(panel()).toBeNull();
    render({ value: 'WI27' });
    act(() => root.render(<Harness key="2" value="WI27" />));
    expect(says(button())).toBe('Quarter Winter 2027');
  });

  it('opens every quarter one can add to, a row for each school year, and begins at the one it is now', () => {
    render();
    act(() => button().click());
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(panel()!.getAttribute('role')).toBe('dialog');
    const rows = [...panel()!.querySelectorAll('[role="group"]')];
    expect(rows.slice(0, 2).map((r) => r.textContent)).toEqual(['2027–28FallWinterSpring', '2026–27FallWinterSpringSummer ISummer II']);
    expect(rows).toHaveLength(14);
    expect(cells()[0]!.getAttribute('aria-label')).toBe('Fall 2027');
    expect(focused()).toBe('Fall 2026');
    expect(panel()!.querySelector('[aria-current]')).toBeNull();
  });

  it('one press chooses, closes and gives the focus back; it opens at what was chosen', () => {
    render();
    act(() => button().click());
    press('ArrowRight');
    act(() => (document.activeElement as HTMLElement).click());
    expect(onChange.mock.calls).toEqual([['WI27']]);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button());
    expect(says(button())).toBe('Quarter Winter 2027');
    act(() => button().click());
    expect(focused()).toBe('Winter 2027');
    expect(document.activeElement!.getAttribute('aria-current')).toBe('true');
  });

  it.each(['Escape', 'Tab'])('%s closes it, and not the dialog it stands in', (key) => {
    render({ inDialog: true });
    button().focus();
    press('ArrowDown');
    expect(focused()).toBe('Fall 2026');
    press(key);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button());
    expect(onClose).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('a press elsewhere closes it', () => {
    render();
    act(() => button().click());
    act(() => { cells()[3]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
    expect(panel()).not.toBeNull();
    act(() => { document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
    expect(panel()).toBeNull();
  });

  it('says under it what is wrong', () => {
    render({ problem: 'Choose a quarter.' });
    expect(button().getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(button().getAttribute('aria-describedby')!)!.textContent).toBe('Choose a quarter.');
  });
});
