/**
 * An open file: the bar that says what it is and what can be done with it, and under it the box that its pages scroll in,
 * whose scrollbar is as long as the pages are in sight. In little room a part of the bar goes into a second row.
 */
import { useRef, type KeyboardEvent, type ReactNode } from 'react';

const SCROLLING = ['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End'];

export function FileFrame({ bar, busy, children }: { bar: ReactNode; busy: boolean; children: ReactNode }): JSX.Element {
  const view = useRef<HTMLDivElement>(null);
  /**
   * The name of the file has the focus when it opens, and a button that was pressed keeps it, but the keys scroll the box
   * around what has the focus: on the first of them it goes to the pages, which the browser then scrolls.
   */
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const on = e.target as HTMLElement;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !e.currentTarget.contains(on)) return;
    // Space presses a button, and the field has its own use for some of them. What is open over the page is not in the bar.
    if (on.matches('h1') ? SCROLLING.includes(e.key) || e.key === ' ' : on.matches('button, a') && SCROLLING.includes(e.key)) {
      view.current!.focus({ preventScroll: true });
    }
  };
  return (
    <main className="gal-open" aria-busy={busy}>
      {bar && <div className="gal-bar" data-over onKeyDown={onKeyDown}>{bar}</div>}
      <div ref={view} className="gal-view" tabIndex={-1}>{children}</div>
    </main>
  );
}
