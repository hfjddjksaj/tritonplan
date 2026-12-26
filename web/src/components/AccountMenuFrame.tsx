/**
 * The account's button and menu, in the planner and in the gallery: whose account it is, and the rows about the account
 * itself (password, Google, signing out, deleting it) with their dialogs. What else its menu offers, each app brings.
 */
import { useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { apiPost, type Me } from '../lib/cloud/api';
import { saveBeforeLeaving } from '../lib/leave';
import { nav } from '../lib/nav';
import { clearPendingMigration } from '../lib/migration';
import { forgetLocalAppearance } from '../lib/skins/local';
import { useClickAway } from '../hooks/useClickAway';
import { Check, ChevronDown, External, Key, SignOut, Trash, Unlink } from './icons';
import { ChangePasswordDialog } from './ChangePasswordDialog';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import { failureText } from './auth/copy';

/** The letter on the account's button. */
export const accountInitial = (me: Me): string => me.email.charAt(0).toUpperCase();

/** What a row does when it is picked: the menu closes, then `fn` runs. */
export type Choose = (fn: () => void | Promise<void>) => () => void;

export function AccountMenuFrame({
  me: initial,
  gallery,
  onFlash,
  flush,
  outTo,
  onOpen,
  rows,
  children,
}: {
  me: Me;
  /** There is a gallery, and files of this account may be in it. */
  gallery: boolean;
  onFlash: (msg: string) => void;
  /** Sends unsaved edits and appearance settings now. */
  flush: () => Promise<void>;
  /** Where signing out leads. */
  outTo: () => string;
  onOpen?: () => void;
  /** The menu's own rows, between the head and the account's. */
  rows: (choose: Choose) => ReactNode;
  /** The menu's own dialogs. */
  children?: ReactNode;
}) {
  // Local copy: disconnecting Google changes what the menu may offer, and the
  // page's `me` is only read once.
  const [me, setMe] = useState(initial);
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<'password' | 'delete' | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useClickAway(open, ref, () => setOpen(false));

  const choose: Choose = (fn) => () => {
    setOpen(false);
    void fn();
  };

  async function setPassword() {
    const r = await apiPost('/api/account/password-link', {});
    onFlash(r.ok ? 'We emailed you a link to set a password.' : failureText(r));
  }

  async function disconnectGoogle() {
    const r = await apiPost('/api/account/google/unlink', {});
    if (r.ok) {
      setMe((m) => ({ ...m, hasGoogle: false }));
      onFlash('Google is disconnected from your account.');
    } else {
      onFlash(failureText(r, r.error === 'needs_password' ? { 400: 'Set a password first, so you can still sign in.' } : {}));
    }
  }

  async function signOut() {
    // After logout an unsaved edit would go out and be refused.
    await saveBeforeLeaving(flush);
    await apiPost('/api/auth/logout', {}); // a failed logout still leaves: the next load re-checks the session
    // The old site's plans and the look are this student's, not the next person's on a shared browser.
    clearPendingMigration();
    forgetLocalAppearance();
    nav.assign(outTo());
  }

  return (
    <>
      <div className="menu-wrap" ref={ref}>
        <button
          type="button"
          className="btn btn--sm acctbtn"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="Account"
          onClick={() => {
            if (!open) onOpen?.();
            setOpen((v) => !v);
          }}
        >
          <span className="acctbtn__initial" aria-hidden="true">
            {accountInitial(me)}
          </span>
          <ChevronDown size={12} />
        </button>
        {open && (
          <div className="menu menu--right acctmenu" role="menu">
            <div className="menu__head">
              <span className="acctbtn__initial" aria-hidden="true">
                {accountInitial(me)}
              </span>
              <span className="menu__headtext">
                <span className="eyebrow">Signed in as</span>
                <span className="menu__email">{me.email}</span>
              </span>
            </div>
            <div className="menu__div" role="separator" />
            {rows(choose)}
            <div className="menu__div" role="separator" />
            {me.hasPassword ? (
              <MenuRow icon={<Key size={13} />} onClick={choose(() => setDialog('password'))}>
                Change password
              </MenuRow>
            ) : (
              <MenuRow icon={<Key size={13} />} onClick={choose(setPassword)}>
                Set a password
              </MenuRow>
            )}
            {me.hasGoogle && me.hasPassword && (
              <MenuRow icon={<Unlink size={13} />} onClick={choose(disconnectGoogle)}>
                Disconnect Google
              </MenuRow>
            )}
            <MenuRow icon={<SignOut size={13} />} onClick={choose(signOut)}>
              Sign out
            </MenuRow>
            <MenuRow icon={<Trash size={13} />} danger onClick={choose(() => setDialog('delete'))}>
              Delete account…
            </MenuRow>
          </div>
        )}
      </div>
      {dialog === 'password' && (
        <ChangePasswordDialog onClose={() => setDialog(null)} onFlash={onFlash} />
      )}
      {children}
      {dialog === 'delete' && <DeleteAccountDialog me={me} gallery={gallery} onClose={() => setDialog(null)} />}
    </>
  );
}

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
  /** A real link, so middle-click and "copy link" work; the click handler then only closes the menu. */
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
