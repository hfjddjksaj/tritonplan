/**
 * The account's button and menu, in the planner and in the gallery: whose account it is, and the rows about the account
 * itself (password, Google, signing out, deleting it) with their dialogs. What else its menu offers, each app brings.
 */
import { useRef, useState, type ReactNode } from 'react';
import { apiPost, type Me } from '../lib/cloud/api';
import { saveBeforeLeaving } from '../lib/leave';
import { nav } from '../lib/nav';
import { clearPendingMigration } from '../lib/migration';
import { forgetLocalAppearance } from '../lib/skins/local';
import { useClickAway } from '../hooks/useClickAway';
import { ChevronDown, Key, SignOut, Trash, Unlink } from './icons';
import { ChangePasswordDialog } from './ChangePasswordDialog';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import { MenuRow } from './MenuRow';
import { failureText } from './auth/copy';

/** The letter on the account's button. */
export const accountInitial = (me: Me): string => me.email.charAt(0).toUpperCase();

/** What a row does when it is picked: the menu closes, then `fn` runs. */
export type Choose = (fn: () => void | Promise<void>) => () => void;

/** `D` names the dialogs of the menu's own rows. */
export function AccountMenuFrame<D extends string = never>({
  me: given,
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
  /** The menu's own rows, between the head and the account's. `show(d)` is the click that opens the dialog `d`. */
  rows: (choose: Choose, show: (d: D) => () => void) => ReactNode;
  /** The menu's own dialog that is open, if one is. */
  children?: (dialog: D | undefined, close: () => void) => ReactNode;
}) {
  // Whose Google was disconnected here: the menu stops offering it, though `given` was read before.
  const [googleOff, setGoogleOff] = useState<string | null>(null);
  const me = googleOff === given.email ? { ...given, hasGoogle: false } : given;
  const [open, setOpen] = useState(false);
  // The account's dialogs and the menu's own in one state, so that opening any of them closes the one before.
  const [dialog, setDialog] = useState<{ account?: 'password' | 'delete'; own?: D }>({});
  const close = () => setDialog({});
  const ref = useRef<HTMLDivElement>(null);
  useClickAway(open, ref, () => setOpen(false));

  const choose: Choose = (fn) => () => {
    setOpen(false);
    // The row goes with the menu. A dialog it opens gives the focus back to the button.
    ref.current!.querySelector('button')!.focus();
    void fn();
  };

  async function setPassword() {
    const r = await apiPost('/api/account/password-link', {});
    onFlash(r.ok ? 'We emailed you a link to set a password.' : failureText(r));
  }

  async function disconnectGoogle() {
    const r = await apiPost('/api/account/google/unlink', {});
    if (r.ok) {
      setGoogleOff(me.email);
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
            {rows(choose, (own) => choose(() => setDialog({ own })))}
            <div className="menu__div" role="separator" />
            {me.hasPassword ? (
              <MenuRow icon={<Key size={13} />} onClick={choose(() => setDialog({ account: 'password' }))}>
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
            <MenuRow icon={<Trash size={13} />} danger onClick={choose(() => setDialog({ account: 'delete' }))}>
              Delete account…
            </MenuRow>
          </div>
        )}
      </div>
      {dialog.account === 'password' && <ChangePasswordDialog onClose={close} onFlash={onFlash} />}
      {children?.(dialog.own, close)}
      {dialog.account === 'delete' && <DeleteAccountDialog me={me} gallery={gallery} onClose={close} />}
    </>
  );
}
