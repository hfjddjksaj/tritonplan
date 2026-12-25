import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Dialog } from './Dialog';
import { MenuSelect, type MenuOption } from './MenuSelect';
import { menuOptions, menuPick, menuSelects, menuShown, menuValue } from '../test/menu-select';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const OPTIONS: MenuOption[] = [
  { value: '', label: 'Not in calendar', faint: true },
  { value: 'a', label: 'Plan A', divider: true },
  { value: 'x', label: 'Gone plan', disabled: true },
  { value: 'b', label: 'Plan B' },
];

let container: HTMLDivElement;
let root: Root;
const onChange = vi.fn();
const onClose = vi.fn();

function Harness({ inDialog = false }: { inDialog?: boolean }) {
  const [value, setValue] = useState('a');
  const select = (
    <MenuSelect
      label="Plan"
      value={value}
      options={OPTIONS}
      onChange={(v) => {
        onChange(v);
        setValue(v);
      }}
    />
  );
  return inDialog ? <Dialog label="Test" onClose={onClose}>{select}</Dialog> : select;
}

beforeEach(() => {
  onChange.mockClear();
  onClose.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const list = () => document.body.querySelector('[role="listbox"]');
const key = (el: Element, k: string) =>
  act(() => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); });

describe('MenuSelect', () => {
  it('shows the choice on its button and lists every option, the chosen one marked', () => {
    act(() => root.render(<Harness />));
    const b = menuSelects()[0]!;
    expect(menuShown(b)).toBe('Plan A');
    expect(menuOptions(b)).toEqual([
      { value: '', label: 'Not in calendar', disabled: false, selected: false },
      { value: 'a', label: 'Plan A', disabled: false, selected: true },
      { value: 'x', label: 'Gone plan', disabled: true, selected: false },
      { value: 'b', label: 'Plan B', disabled: false, selected: false },
    ]);
    expect(list()).toBeNull();
  });

  it('a click on a row picks it and closes the list; the same row again changes nothing', () => {
    act(() => root.render(<Harness />));
    const b = menuSelects()[0]!;
    menuPick(b, 'b');
    expect(onChange).toHaveBeenCalledWith('b');
    expect(menuValue(b)).toBe('b');
    expect(list()).toBeNull();
    menuPick(b, 'b');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('a disabled row cannot be picked', () => {
    act(() => root.render(<Harness />));
    const b = menuSelects()[0]!;
    act(() => b.click());
    const gone = document.body.querySelector<HTMLButtonElement>('[role="option"][data-value="x"]')!;
    act(() => gone.click());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('opens on the chosen row; arrows skip disabled rows; Enter picks', () => {
    act(() => root.render(<Harness />));
    const b = menuSelects()[0]!;
    b.focus();
    key(b, 'ArrowDown');
    expect((document.activeElement as HTMLElement).dataset.value).toBe('a');
    key(document.activeElement!, 'ArrowDown');
    expect((document.activeElement as HTMLElement).dataset.value).toBe('b');
    act(() => (document.activeElement as HTMLButtonElement).click()); // what Enter does on a button
    expect(onChange).toHaveBeenCalledWith('b');
    expect(document.activeElement).toBe(b);
  });

  describe('the very first time it opens', () => {
    // A browser gives no focus to what is hidden, which the list is until it has been placed; jsdom would.
    beforeEach(() => {
      const focus = HTMLElement.prototype.focus;
      vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement, options) {
        if (!this.closest('[style*="visibility: hidden"]')) focus.call(this, options);
      });
    });
    afterEach(() => { vi.restoreAllMocks(); });

    const TERMS: MenuOption[] = [
      { value: 'old', label: 'Spring 2026', disabled: true },
      { value: 'f', label: 'Fall 2026' },
      { value: 'w', label: 'Winter 2026' },
      { value: 's', label: 'Spring 2027' },
    ];
    const focused = () => (document.activeElement as HTMLElement).dataset.value;

    it.each([
      ['a click', (b: HTMLButtonElement) => act(() => b.click())],
      ['ArrowDown', (b: HTMLButtonElement) => key(b, 'ArrowDown')],
    ])('%s puts the focus on the chosen row, or on the first that can be picked, and the arrows go on from there', (_how, open) => {
      for (const [value, first, next] of [['w', 'w', 's'], ['gone', 'f', 'w']]) {
        act(() => root.render(<MenuSelect key={value} label="Term" value={value} options={TERMS} onChange={onChange} />));
        const b = menuSelects()[0]!;
        b.focus();
        open(b);
        expect(document.activeElement!.getAttribute('role')).toBe('option');
        expect(focused()).toBe(first);
        key(document.activeElement!, 'ArrowDown');
        expect(focused()).toBe(next);
      }
    });
  });

  it('Escape closes the list and hands focus back, without closing the dialog it sits in', () => {
    act(() => root.render(<Harness inDialog />));
    const b = menuSelects()[0]!;
    act(() => b.click());
    expect(list()).not.toBeNull();
    key(document.activeElement!, 'Escape');
    expect(list()).toBeNull();
    expect(document.activeElement).toBe(b);
    expect(onClose).not.toHaveBeenCalled();
    // With the list shut, Escape is the dialog's again.
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('shows an option’s short form on its button and the full label in the list', () => {
    const terms: MenuOption[] = [
      { value: 'f', label: 'Fall 2026', short: 'FA26' },
      { value: 'w', label: 'Winter 2026', short: 'WI26' },
    ];
    act(() => root.render(<MenuSelect label="Term" value="f" options={terms} onChange={onChange} />));
    const b = menuSelects()[0]!;
    expect(menuShown(b)).toBe('FA26');
    expect(menuOptions(b).map((o) => o.label)).toEqual(['Fall 2026', 'Winter 2026']);
  });

  it('marks an archived term after its label', () => {
    const terms: MenuOption[] = [
      { value: 'old', label: 'Spring 2026', archived: true },
      { value: 'f', label: 'Fall 2026' },
    ];
    act(() => root.render(<MenuSelect label="Term" value="f" options={terms} onChange={onChange} />));
    const b = menuSelects()[0]!;
    act(() => b.click());
    const marked = [...document.body.querySelectorAll('[role="option"]:has([aria-label="Archived"])')];
    expect(marked.map((o) => o.getAttribute('data-value'))).toEqual(['old']);
    act(() => b.click());
    // The mark sits beside the label, not in it: the row is still called "Spring 2026".
    expect(menuOptions(b)[0]!.label).toBe('Spring 2026');
  });

  it('a press outside closes the list', () => {
    act(() => root.render(<Harness />));
    act(() => menuSelects()[0]!.click());
    expect(list()).not.toBeNull();
    act(() => { document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
    expect(list()).toBeNull();
  });
});
