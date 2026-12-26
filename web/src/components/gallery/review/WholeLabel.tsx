/** On a phone, over the pages: what the bar has cut off of the file's name, or of where it belongs. The owner decides by it. */
import { useLayoutEffect, useState } from 'react';
import { useIsMobile } from '../../../hooks/useIsMobile';
import '../../../styles/review.css';

/** `name` and `from`: the two lines of the bar, whole. */
export function WholeLabel({ name, from }: { name: string; from: string }): JSX.Element | null {
  const phone = useIsMobile();
  const [cut, setCut] = useState({ name: false, from: false });
  useLayoutEffect(() => {
    if (!phone) return;
    const lines = ['.gal-bar__title', '.gal-bar__meta'].map((line) => document.querySelector<HTMLElement>(line)!);
    const look = () => {
      const [a, b] = lines.map((line) => line.scrollWidth > line.clientWidth) as [boolean, boolean];
      if (a !== cut.name || b !== cut.from) setCut({ name: a, from: b });
    };
    look();
    if (typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(look);
    lines.forEach((line) => watcher.observe(line));
    return () => watcher.disconnect();
  }); // each time: the state in the bar takes room too
  if (!phone || !(cut.name || cut.from)) return null;
  return (
    <div className="gal-whole" aria-hidden="true">
      {cut.name && <p className="gal-whole__name">{name}</p>}
      {cut.from && <p>{from}</p>}
    </div>
  );
}
