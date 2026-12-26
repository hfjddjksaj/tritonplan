/** The icons only the gallery draws. Apart from the others, which are all part of the planner's first load. */
import { base, type P } from '../icons';

/** An upright page: a syllabus. */
export const Page = (p: P) => (
  <svg {...base(p)}>
    <rect x="5" y="3" width="14" height="18" rx="2" />
    <path d="M9 8h6M9 12h6M9 16h3" />
  </svg>
);
/** A lying page: slides. */
export const Slide = (p: P) => (
  <svg {...base(p)}>
    <rect x="2.5" y="5" width="19" height="14" rx="2" />
    <path d="M7 10h7M7 14h4" />
  </svg>
);
export const Upload = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 15V3" />
    <path d="m7 8 5-5 5 5" />
    <path d="M5 21h14" />
  </svg>
);
export const Flag = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 21V4h13l-3 4.5 3 4.5H5" />
  </svg>
);
export const ChevronLeft = (p: P) => (
  <svg {...base(p)}>
    <path d="m15 6-6 6 6 6" />
  </svg>
);
export const Dots = (p: P) => (
  <svg {...base({ strokeWidth: 3, ...p })}>
    <path d="M5 12h.01M12 12h.01M19 12h.01" />
  </svg>
);
export const Minus = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 12h14" />
  </svg>
);
