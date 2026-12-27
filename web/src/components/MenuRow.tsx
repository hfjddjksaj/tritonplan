import type { MouseEvent, ReactNode } from 'react';
import { Check, External } from './icons';

/**
 * One row of a menu: a button, or with `href` a link. One that leaves the site opens in a new tab and is marked ↗.
 * With a `note` it is a tall row, for a menu that switches between a few things: the tick, a picture, the name over a line about it.
 */
export function MenuRow({
  icon,
  danger = false,
  href,
  here,
  note,
  still = false,
  onClick,
  children,
}: {
  icon: ReactNode;
  danger?: boolean;
  /** A real link, so middle-click and "copy link" work. It is followed after `onClick`, unless that prevents it. */
  href?: string;
  /** Where the link leads is where you are, or this button is the choice in force: ticked. */
  here?: boolean;
  note?: ReactNode;
  /** A picture of the row, with nothing to press. */
  still?: boolean;
  onClick?: (e: MouseEvent) => void;
  children: ReactNode;
}) {
  const out = href?.startsWith('http');
  const tall = note !== undefined;
  const tick = (here || tall) && <span className="menu__check" aria-hidden="true">{here && <Check size={14} strokeWidth={2.6} />}</span>;
  const face = {
    className: `menu__row${danger ? ' menu__row--danger' : ''}${tall ? ' menu__row--tall' : ''}`,
    children: (
      <>
        {tall && tick}
        <span className="menu__icon" aria-hidden="true">{icon}</span>
        {tall ? (
          <span className="menu__two">
            <span className="menu__name">{children}</span>
            <span className="menu__note">{note}</span>
          </span>
        ) : (
          <span className="menu__label">{children}</span>
        )}
        {out && <span className="menu__icon" aria-hidden="true"><External size={11} /></span>}
        {!tall && tick}
      </>
    ),
  };
  if (still) return <span {...face} aria-current={here || undefined} />;
  const row = { ...face, onClick };
  if (href) {
    return (
      <a
        {...row}
        role="menuitem"
        href={href}
        target={out ? '_blank' : undefined}
        rel={out ? 'noopener noreferrer' : undefined}
        aria-current={here ? 'page' : undefined}
      />
    );
  }
  return <button type="button" {...row} {...(here === undefined ? { role: 'menuitem' } : { role: 'menuitemradio', 'aria-checked': here })} />;
}
