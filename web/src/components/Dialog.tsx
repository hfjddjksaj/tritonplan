/**
 * The planner's one modal shell. Every dialog — the building, requirements,
 * enrolled-section and appointment popovers, the phone's block sheet, Share,
 * the calendar, the account dialogs, the ratings, the plan picker — is this:
 * a dimmed backdrop, the `mappop` card, × top-right, Escape and a click on
 * the backdrop close it, then an optional eyebrow / title / meta stack, then
 * whatever the dialog is for. A dialog brings content, never a shell of its own.
 * What makes it modal is `Modal`, which the sign-in card over a page is too.
 */
import { useLayoutEffect, useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { X } from './icons';

/** A course's own colours, for a dialog about one course: its code in the title, its dots. */
export interface DialogAccent {
  text: string;
  spine: string;
}

/** What Tab can stop at in a dialog. Of radio buttons it does so at one: `together`. */
const STOPS = 'a[href],:enabled:not([tabindex="-1"])';
const STILL = { preventScroll: true };
const focused = () => document.activeElement as HTMLInputElement;
/** One and the same, or radio buttons of one group: Tab stops once for all of them. */
const together = (a: HTMLInputElement) => (b: HTMLInputElement) =>
  a === b || (a.type === 'radio' && b.type === 'radio' && a.name !== '' && a.name === b.name && a.form === b.form);

/**
 * The backdrop and the panel over it, with the ×. The focus goes to the panel unless something in it has taken it: a field
 * would bring a phone's keyboard up, a button its tooltip. Tab stays inside, and at the end the focus is given back.
 */
export function Modal({ backdrop, onClose, children, ...props }: {
  /** The backdrop's class. */
  backdrop: string;
  onClose: () => void;
} & HTMLAttributes<HTMLDivElement>) {
  useEscapeKey(onClose);
  const panel = useRef<HTMLDivElement>(null);
  /** Who had the focus and gets it back. Asked before there is a panel, for one with a field that takes it at once. */
  const from = useRef<HTMLElement | null>(null);
  from.current ??= focused();
  /** What took it by itself. StrictMode gives the focus back and takes it again. */
  let own: HTMLElement | undefined;

  const take = () => {
    const el = panel.current!;
    const at = focused();
    if (el.contains(at)) {
      own = at;
    } else {
      if (at !== document.body) from.current = at;
      (own ?? el).focus(STILL);
    }
  };
  // While the page is being changed, not after: the panel is then still there at the end, and tooltips hear nothing of it.
  useLayoutEffect(() => {
    const el = panel.current!;
    take();
    const onKey = (e: KeyboardEvent) => {
      const at = focused();
      const modal = at.closest('[aria-modal]');
      // A list over the dialog has a Tab of its own, and so has another dialog.
      if (e.key !== 'Tab' || e.defaultPrevented || (modal ?? el) !== el) return;
      const all = [...el.querySelectorAll<HTMLInputElement>(STOPS)];
      if (e.shiftKey) all.reverse();
      // Of a group the chosen one, or else the first on the way.
      const stops = all.filter((stop) => {
        const group = all.filter(together(stop));
        return stop === (group.find((one) => one.checked) ?? group[0]);
      });
      // Anywhere but at the end the browser knows better what comes next.
      if (!modal || together(at)(stops.at(-1)!) || (e.shiftKey && at === el)) {
        e.preventDefault();
        stops[0]!.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (focused() === document.body || el.contains(focused())) from.current!.focus(STILL);
    };
  }, []);

  return (
    // Nothing hidden gets the focus, so a backdrop that fades in after a while asks for it once more.
    <div className={backdrop} onClick={onClose} onAnimationEnd={(e) => e.target === e.currentTarget && take()}>
      <div ref={panel} role="dialog" aria-modal="true" tabIndex={-1} onClick={(e) => e.stopPropagation()} {...props}>
        <button type="button" className="mappop__close" onClick={onClose} aria-label="Close">
          <X size={14} />
        </button>
        {children}
      </div>
    </div>
  );
}

interface Props {
  /** The dialog's accessible name. */
  label: string;
  onClose: () => void;
  /** Extra class on the card, for the dialog's own width or content rules. */
  className?: string;
  accent?: DialogAccent;
  eyebrow?: ReactNode;
  /** 18px/800, in the accent's text colour when there is one. */
  title?: ReactNode;
  /** One short muted paragraph under the title. */
  meta?: ReactNode;
  busy?: boolean;
  /**
   * Portaled to <body> by default: the topbar and the course rail are positioned or
   * clipping ancestors. The campus map renders its building popover in place instead,
   * because the map is itself a fixed layer above the page's dialogs.
   */
  inline?: boolean;
  children?: ReactNode;
}

export function Dialog({
  label, onClose, className, accent, eyebrow, title, meta, busy, inline = false, children,
}: Props) {
  const style = accent
    ? ({ '--c-text': accent.text, '--c-spine': accent.spine } as CSSProperties)
    : undefined;
  const shell = (
    <Modal
      backdrop="mappop__backdrop"
      onClose={onClose}
      className={className ? `mappop ${className}` : 'mappop'}
      aria-label={label}
      aria-busy={busy || undefined}
      style={style}
    >
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      {title && <div className="mappop__name">{title}</div>}
      {meta && <p className="mappop__meta">{meta}</p>}
      {children}
    </Modal>
  );
  return inline ? shell : createPortal(shell, document.body);
}
