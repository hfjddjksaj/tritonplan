import type { MouseEvent, ReactNode } from 'react';
import { Check, External } from './icons';

/** One row of a menu: a button, or with `href` a link. One that leaves the site opens in a new tab and is marked ↗. */
export function MenuRow({
  icon,
  danger = false,
  href,
  here = false,
  onClick,
  children,
}: {
  icon: ReactNode;
  danger?: boolean;
  /** A real link, so middle-click and "copy link" work. It is followed after `onClick`, unless that prevents it. */
  href?: string;
  /** The link leads to where you are: ticked. */
  here?: boolean;
  onClick: (e: MouseEvent) => void;
  children: ReactNode;
}) {
  const out = href?.startsWith('http');
  const row = {
    className: `menu__row${danger ? ' menu__row--danger' : ''}`,
    role: 'menuitem',
    onClick,
    children: (
      <>
        <span className="menu__icon" aria-hidden="true">{icon}</span>
        <span className="menu__label">{children}</span>
        {out && <span className="menu__icon" aria-hidden="true"><External size={11} /></span>}
        {here && <span className="menu__check" aria-hidden="true"><Check size={14} strokeWidth={2.6} /></span>}
      </>
    ),
  };
  return href ? (
    <a
      {...row}
      href={href}
      target={out ? '_blank' : undefined}
      rel={out ? 'noopener noreferrer' : undefined}
      aria-current={here ? 'page' : undefined}
    />
  ) : (
    <button type="button" {...row} />
  );
}
