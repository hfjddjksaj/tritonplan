import { useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { quarterLabel } from '@triton/shared';
import { isPlainClick } from '../../lib/gallery/nav';
import { isSummer, seasonName, type YearTable } from '../../lib/gallery/quarters';

/** Where an arrow key leads from `code`: along the rows as one reads them, or to what lies nearest in the next year up or down. */
function towards({ years }: YearTable, code: string, key: string): string | null | undefined {
  const all = years.flatMap((y) => y.cells).filter((c) => c !== null);
  switch (key) {
    case 'ArrowRight':
      return all[all.indexOf(code) + 1];
    case 'ArrowLeft':
      return all[all.indexOf(code) - 1];
    case 'Home':
      return all[0];
    case 'End':
      return all[all.length - 1];
    default: {
      const row = years.findIndex((y) => y.cells.includes(code));
      const column = years[row]!.cells.indexOf(code);
      const far = (c: string | null, i: number) => (c === null ? Infinity : Math.abs(i - column));
      const next = years[row + (key === 'ArrowUp' ? -1 : 1)]?.cells;
      const nearest = Math.min(...(next?.map(far) ?? []));
      return next?.find((c, i) => far(c, i) === nearest);
    }
  }
}
const KEYS = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'];

/** Gives the focus to a quarter and brings it into sight. The grid scrolls for that, and nothing around it. */
function show(grid: HTMLElement, el: HTMLElement): void {
  el.focus({ preventScroll: true });
  const [box, at] = [grid.getBoundingClientRect(), el.getBoundingClientRect()];
  if (at.top < box.top || at.bottom > box.bottom) grid.scrollTop += (at.top + at.bottom - box.top - box.bottom) / 2;
}

/**
 * Quarters to choose from: a row for every school year, each quarter in the place of its season. It is as high as whoever
 * shows it lets it be, and scrolls. It takes the focus when it opens; inside, the arrow keys lead from quarter to quarter.
 */
export function YearGrid({ table, current, start = null, onPick, cell, href }: {
  table: YearTable;
  current: string | null;
  /** Where one begins while there is no current one. Without it, at the newest. */
  start?: string | null;
  onPick: (code: string) => void;
  /** What stands in the place of a quarter. The place of one that is not there has the name of its season. */
  cell: (code: string) => ReactNode;
  /** The address of a quarter that is a page of its own: its place is then a link. */
  href?: (code: string) => string;
}): JSX.Element {
  const grid = useRef<HTMLDivElement>(null);
  const [last, setLast] = useState(current); // the one that has, or had, the focus
  const held = useRef<Element | null>(null); // its place, while it has it
  const codes = table.years.flatMap((y) => y.cells).filter((c) => c !== null);
  const stop = [last, current, start].find((c) => c !== null && codes.includes(c)) ?? codes[0];

  const enter = () => {
    const el = grid.current!.querySelector<HTMLElement>('[tabindex="0"]');
    if (el) show(grid.current!, el);
  };
  useLayoutEffect(enter, []);
  // A quarter may go while it has the focus.
  useLayoutEffect(() => {
    if (held.current && !held.current.isConnected) enter();
  }, [table]);

  function onKeyDown(e: KeyboardEvent) {
    const el = (e.target as Element).closest<HTMLElement>('[data-quarter]');
    if (!el || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' && href) {
      e.preventDefault();
      el.click();
    }
    if (!KEYS.includes(e.key)) return;
    e.preventDefault();
    const next = towards(table, el.dataset.quarter!, e.key);
    if (next) show(grid.current!, grid.current!.querySelector<HTMLElement>(`[data-quarter="${next}"]`)!);
  }

  function place(code: string) {
    const own = {
      className: 'gal-years__cell',
      'data-quarter': code,
      'aria-label': quarterLabel(code),
      'aria-current': code === current || undefined,
      tabIndex: code === stop ? 0 : -1,
      onFocus: (e: FocusEvent) => {
        setLast(code);
        held.current = e.currentTarget;
      },
      onBlur: () => { held.current = null; },
      children: cell(code),
    };
    if (!href) return <button key={code} type="button" {...own} onClick={() => onPick(code)} />;
    return (
      <a
        key={code}
        {...own}
        href={href(code)}
        onClick={(e: MouseEvent) => {
          if (!isPlainClick(e)) return;
          e.preventDefault();
          onPick(code);
        }}
      />
    );
  }

  return (
    <div ref={grid} className="gal-years" data-columns={table.columns.length} onKeyDown={onKeyDown}>
      {table.years.map(({ label, cells }) => (
        <div key={label} role="group" aria-label={label} className="gal-years__row">
          <span className="gal-years__year" aria-hidden="true">{label}</span>
          {cells.map((code, i) => {
            if (code !== null) return place(code);
            const column = table.columns[i]!;
            return isSummer(column)
              ? <span key={column} />
              : <span key={column} className="gal-years__none" aria-hidden="true">{seasonName(`${column}00`)}</span>;
          })}
        </div>
      ))}
    </div>
  );
}
