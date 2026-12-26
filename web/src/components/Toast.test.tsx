import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Toast } from './Toast';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const show = (text: string | null, onDone = () => {}, ticked = true) =>
  act(() => root.render(<Toast text={text} ticked={ticked} onDone={onDone} />));
const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe('Toast', () => {
  it('says its text aloud, with a tick beside good news only, and is nothing without a text', () => {
    show('Plan cleared');
    const el = container.querySelector('.toast')!;
    expect(el.getAttribute('role')).toBe('status');
    expect(el.textContent).toBe(' Plan cleared');
    expect(el.querySelector('svg.toast__check')).not.toBeNull();
    show('Try again.', undefined, false);
    expect(container.querySelector('.toast')!.innerHTML).toBe(' Try again.');
    show(null);
    expect(container.innerHTML).toBe('');
  });

  it('is done after 2.6 s, counted from its text and not from the last render', () => {
    const first = vi.fn();
    const last = vi.fn();
    show('One', first);
    pass(2_599);
    show('One', last); // the page rendered again, with a new function
    expect(last).not.toHaveBeenCalled();
    pass(1);
    expect(last).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it('another text starts the time over; no text and a page that is gone end it', () => {
    const onDone = vi.fn();
    show('One', onDone);
    pass(2_000);
    show('Two', onDone);
    pass(2_000);
    expect(onDone).not.toHaveBeenCalled();
    show(null, onDone);
    pass(5_000);
    show('Three', onDone);
    act(() => root.render(null));
    pass(5_000);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('stays longer where there is more to read', () => {
    const done = vi.fn();
    act(() => root.render(<Toast text="A long sentence" ticked ms={5000} onDone={done} />));
    pass(4_999);
    expect(done).not.toHaveBeenCalled();
    pass(1);
    expect(done).toHaveBeenCalledTimes(1);
  });
});
