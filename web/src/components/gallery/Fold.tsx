import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { ChevronDown } from '../icons';

/**
 * A grey name with a line across that opens and closes what is under it. The name stays in sight while its own rows scroll
 * by, so that a long one can be closed from anywhere in it.
 */
export function Fold({ name, open, onToggle, children }: {
  name: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}): JSX.Element {
  const box = useRef<HTMLElement>(null);
  const pressed = useRef(false);
  // Closed from the middle, it would be gone upwards, and one would look at whatever has moved into its place.
  useLayoutEffect(() => {
    if (pressed.current && !open) box.current!.scrollIntoView({ block: 'nearest' });
    pressed.current = false;
  }, [open]);
  return (
    <section ref={box} className="gal-fold">
      <button
        type="button"
        className="gal-fold__head"
        aria-expanded={open}
        onClick={() => {
          pressed.current = true;
          onToggle();
        }}
      >
        <span className="eyebrow">{name}</span>
        <ChevronDown size={14} strokeWidth={2.2} className="gal-fold__chev" />
      </button>
      {open && children}
    </section>
  );
}
