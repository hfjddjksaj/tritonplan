/** The icons only the map draws. Apart from the others, which are all part of the planner's first load. */
import { base, type P } from './icons';

export const Minus = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 12h14" />
  </svg>
);
/** A north needle — the map's compass, drawn as a control, not on the canvas. */
export const Compass = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 2.5 16.5 12h-9L12 2.5Z" fill="currentColor" stroke="none" />
    <path d="M7.5 12h9L12 21.5 7.5 12Z" fill="none" strokeWidth="1.6" />
  </svg>
);
