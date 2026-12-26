/**
 * The bar over an open file: what it is, and what can be done with it. In little room a part of it goes into a second row
 * (gallery.css). The pages scroll under it, so whoever stands clear of it is told how high it is.
 */
import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function FileBar({ children }: { children: ReactNode }): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const bar = ref.current!;
    const watcher = new ResizeObserver(() => bar.parentElement!.style.setProperty('--gal-bar-h', `${bar.offsetHeight}px`));
    watcher.observe(bar);
    return () => watcher.disconnect();
  }, []);
  return <div ref={ref} className="gal-bar">{children}</div>;
}
