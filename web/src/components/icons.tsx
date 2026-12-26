/** Inline SVG icons — no network, no icon-font dependency. */
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
function base({ size = 16, ...props }: P) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    ...props,
  };
}

/** Triton trident — the brand mark. */
export function Trident({ size = 20, ...props }: P) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M12 3v18" />
      <path d="M5 4v3a7 7 0 0 0 14 0V4" />
      <path d="M5 4l-1.5 2M19 4l1.5 2" />
      <path d="M9 21h6" />
    </svg>
  );
}

export const Search = (p: P) => (
  <svg {...base(p)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.2-3.2" />
  </svg>
);
export const Share = (p: P) => (
  <svg {...base(p)}>
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
  </svg>
);
export const Warning = (p: P) => (
  <svg {...base(p)}>
    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    <path d="M12 9v4" />
    <path d="M12 17h.01" />
  </svg>
);
export const Trash = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 7h16" />
    <path d="M9 7V4h6v3" />
    <path d="M6 7l1 13h10l1-13" />
  </svg>
);
export const Clock = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);
export const Calendar = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 9h18M8 3v4M16 3v4" />
  </svg>
);
export const Cap = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 4 2 9l10 5 10-5-10-5Z" />
    <path d="M5 11v5c0 1 3 3 7 3s7-2 7-3v-5" />
  </svg>
);
/** Pen over a line — exams/writing (the Midterms tab). */
export const PenLine = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);
export const Plus = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const Minus = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 12h14" />
  </svg>
);
export const X = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const Check = (p: P) => (
  <svg {...base(p)}>
    <path d="m5 12 5 5 9-11" />
  </svg>
);
export const Pencil = (p: P) => (
  <svg {...base(p)}>
    <path d="M17 3.5a2.1 2.1 0 0 1 3 3L7.5 19 3 20.5 4.5 16Z" />
  </svg>
);
export const Copy = (p: P) => (
  <svg {...base(p)}>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);
export const Link = (p: P) => (
  <svg {...base(p)}>
    <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
    <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
  </svg>
);
/** A page on a page: the gallery. */
export const Pages = (p: P) => (
  <svg {...base(p)}>
    <rect x="8" y="3" width="12" height="15" rx="2" />
    <path d="M16 21H6a2 2 0 0 1-2-2V8" />
    <path d="M12 8h4M12 12h4" />
  </svg>
);
export const Eye = (p: P) => (
  <svg {...base(p)}>
    <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z" />
    <circle cx="12" cy="12" r="2.6" />
  </svg>
);
/** Filled rating star; takes its color from `currentColor`. */
export const Star = (p: P) => (
  <svg {...base(p)} fill="currentColor" strokeWidth={1.5}>
    <path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8Z" />
  </svg>
);
export const ChevronDown = (p: P) => (
  <svg {...base(p)}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);
export const ChevronRight = (p: P) => (
  <svg {...base(p)}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);
/** Account menu: appearance. */
export const Palette = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 22a10 10 0 0 1 0-20c5.5 0 10 4 10 9a5 5 0 0 1-5 5h-2.3a1.7 1.7 0 0 0-1.3 2.8l.3.4A1.7 1.7 0 0 1 12.3 22Z" />
    <path d="M6.5 12.5h.01M8.5 7.5h.01M13.5 6.5h.01M17.5 10.5h.01" />
  </svg>
);
/** A term that is over: a box in the archive. */
export const Archive = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="4" width="18" height="5" rx="1" />
    <path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4" />
  </svg>
);
/** Account menu: password. */
export const Key = (p: P) => (
  <svg {...base(p)}>
    <circle cx="7.5" cy="15.5" r="4.5" />
    <path d="m10.7 12.3 9.3-9.3M17 6l3 3M14.5 8.5l2 2" />
  </svg>
);
/** Account menu: disconnect a sign-in method. */
export const Unlink = (p: P) => (
  <svg {...base(p)}>
    <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
    <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
    <path d="M3 3l18 18" />
  </svg>
);
/** Account menu: sign out. */
export const SignOut = (p: P) => (
  <svg {...base(p)}>
    <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
    <path d="M10 17l-5-5 5-5" />
    <path d="M5 12h11" />
  </svg>
);
/** Account menu: bring plans in from elsewhere. */
export const Download = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 3v12" />
    <path d="m7 10 5 5 5-5" />
    <path d="M5 21h14" />
  </svg>
);
/** Account menu: report a bug. */
export const Bug = (p: P) => (
  <svg {...base(p)}>
    <path d="m8 2 1.88 1.88" />
    <path d="M14.12 3.88 16 2" />
    <path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1" />
    <path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6" />
    <path d="M12 20v-9" />
    <path d="M6.53 9C4.6 8.8 3 7.1 3 5" />
    <path d="M6 13H2" />
    <path d="M3 21c0-2.1 1.7-3.9 3.8-4" />
    <path d="M20.97 5c0 2.1-1.6 3.8-3.5 4" />
    <path d="M22 13h-4" />
    <path d="M17.2 17c2.1.1 3.8 1.9 3.8 4" />
  </svg>
);
export const External = (p: P) => (
  <svg {...base(p)}>
    <path d="M14 4h6v6" />
    <path d="M20 4 10 14" />
    <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);
export const List = (p: P) => (
  <svg {...base(p)}>
    <line x1="8" y1="6" x2="21" y2="6" />
    <line x1="8" y1="12" x2="21" y2="12" />
    <line x1="8" y1="18" x2="21" y2="18" />
    <line x1="3" y1="6" x2="3.01" y2="6" />
    <line x1="3" y1="12" x2="3.01" y2="12" />
    <line x1="3" y1="18" x2="3.01" y2="18" />
  </svg>
);
export const QrCode = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <path d="M14 14h3v3h-3zM21 14v.01M14 21v.01M17.5 17.5v.01M21 21v.01" />
  </svg>
);
export const MapPinIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z" />
    <circle cx="12" cy="10" r="2.5" />
  </svg>
);
/** ⇄ — two arrows passing each other: a plan going back and forth between friends. */
export const Swap = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 8h15M15 4l4 4-4 4" />
    <path d="M20 16H5M9 12l-4 4 4 4" />
  </svg>
);
/** A north needle — the map's compass, drawn as a control, not on the canvas. */
export const Compass = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 2.5 16.5 12h-9L12 2.5Z" fill="currentColor" stroke="none" />
    <path d="M7.5 12h9L12 21.5 7.5 12Z" fill="none" strokeWidth="1.6" />
  </svg>
);

/** The bang of both warning marks: cut out of a solid shape, so that the page shows through it. */
const Bang = ({ shape, bang, size, ...props }: P & { shape: string; bang: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
    <path fillRule="evenodd" clipRule="evenodd" d={shape + bang} />
  </svg>
);

/**
 * The two warning marks: one solid shape, and in it a bang drawn as heavy as the shape allows. Any more, such as an
 * outline or a plate behind, turns to mud at the 14 to 16px they are shown at. They are drawn and not typed because a
 * "!" sits high in whatever it is centred in.
 *
 * The shape says which it is: a triangle is about the waitlist (a section that has only that left, or a place in line
 * for another section than the plan's), a circle is an enrollment in another section than the plan's.
 */
export const WarnTriangle = ({ size = 14, ...props }: P) => (
  <Bang
    size={size}
    shape="M9.85 3.22a2.5 2.5 0 0 1 4.3 0l9 15.1A2.5 2.5 0 0 1 21 22.1H3a2.5 2.5 0 0 1-2.15-3.78z"
    bang="M10.2 9.4a1.8 1.8 0 0 1 3.6 0l-.55 4.05a1.25 1.25 0 0 1-2.5 0zM12 16.2a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z"
    {...props}
  />
);
export const WarnCircle = ({ size = 16, ...props }: P) => (
  <Bang
    size={size}
    shape="M12 .5a11.5 11.5 0 1 0 0 23 11.5 11.5 0 0 0 0-23z"
    bang="M10.05 7.05a1.95 1.95 0 0 1 3.9 0l-.6 5.3a1.35 1.35 0 0 1-2.7 0zM12 15.3a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z"
    {...props}
  />
);
