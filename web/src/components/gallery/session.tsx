/**
 * Who is at the gallery and what they may do. Pages ask `useSession`. `useAccount`, below it, is for GalleryApp: it
 * reads the account when the page opens, and again when something says that it may have changed.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { UserPrefs } from '@triton/shared';
import { fetchMe, NO_ANSWER, type Account, type Me } from '../../lib/cloud/api';
import { fetchPrefs } from '../../lib/cloud/get';
import { accountLook, guestLook, type Look } from '../../lib/cloud/look';
import { ask, forgetAccount, type Failed } from '../../lib/gallery/answers';
import { nav } from '../../lib/nav';

interface Rights {
  /** May open files, and add some. */
  access: boolean;
  /** Runs the gallery. */
  owner: boolean;
  /** How many of one's own uploads wait for an answer from oneself. */
  questions: number;
  /** For the owner: held files and open reports. */
  waiting: number;
}

export interface Session extends Rights {
  /** null: signed out. */
  me: Me | null;
  /** Reads the rights and the two counts again: after a change of ours that may have moved them. */
  refresh(): Promise<void>;
  /** The server has answered 401 or 403: reads again who this is and what they may do. */
  expired(): Promise<void>;
  /** A line at the foot of the page for a moment. `tick`: something has worked. */
  say(text: string, tick?: boolean): void;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession: not inside the gallery');
  return session;
}

export type Visit =
  | { kind: 'loading' }
  | { kind: 'away'; failed: Failed }
  | { kind: 'open'; me: Me | null; rights: Rights; look: Look };

const NO_RIGHTS: Rights = { access: false, owner: false, questions: 0, waiting: 0 };

/** undefined: they could not be had. */
type Settings = UserPrefs | undefined;
const readSettings = (): Promise<Settings> => fetchPrefs().then((prefs) => prefs ?? undefined, () => undefined);

interface Found { account: Account; rights: Rights; settings: Settings }

/** All at once; what comes back of the rest is of no use to somebody who is not signed in, or without a gallery. */
async function whoIsThis(look: boolean): Promise<Found | Failed> {
  const access = ask<Partial<Rights>>('/access');
  const settings = look ? readSettings() : undefined;
  let account: Account;
  try {
    account = await fetchMe();
  } catch {
    return NO_ANSWER;
  }
  const nobody: Found = { account: { ...account, me: null }, rights: NO_RIGHTS, settings: undefined };
  if (!account.gallery) return { ...nobody, account };
  if (!account.me) return nobody;
  const r = await access;
  if (r.ok) return { account, rights: { ...NO_RIGHTS, ...r.body }, settings: await settings };
  if (r.status === 401) return nobody; // the session ended between the two answers
  if (r.status === 404) return { ...nobody, account: { ...account, gallery: false } }; // and so did the gallery
  return r;
}

export function useAccount(onClosed: (account: Account) => void) {
  const [visit, setVisit] = useState<Visit>({ kind: 'loading' });
  // What comes back from the server meets the visit as it is then, not as it was when it was asked.
  const now = useRef(visit);
  const alive = useRef(true);
  const show = useCallback((next: Visit) => {
    now.current = next;
    setVisit(next);
  }, []);
  const closed = useRef(onClosed);
  closed.current = onClosed;

  // One read at a time, in the order asked for, so that no answer lands on top of a newer one.
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const inTurn = useCallback(<T,>(job: () => Promise<T>): Promise<T> => {
    const run = line.current.then(job);
    line.current = run.catch(() => {});
    return run;
  }, []);

  /** Rights that have changed change what the server answers, so what it has refused is asked for again. */
  const showRights = useCallback((was: Extract<Visit, { kind: 'open' }>, rights: Rights, me = was.me) => {
    if (rights.access !== was.rights.access || rights.owner !== was.rights.owner) forgetAccount();
    show({ ...was, me, rights });
  }, [show]);

  // The whole check: who, what they may do, and with `look` their settings. Whoever asks before it has begun shares it.
  const next = useRef<{ look: boolean; done: Promise<void> } | null>(null);
  const check = useCallback((look: boolean): Promise<void> => {
    if (next.current) {
      next.current.look ||= look;
      return next.current.done;
    }
    const mine = { look, done: Promise.resolve() };
    next.current = mine;
    mine.done = inTurn(async () => {
      next.current = null;
      const begun = now.current;
      // null: a change is still being saved, so what the server says now may be older than what it is about to have.
      const before = begun.kind === 'open' && !begun.look.prefs.hasPending() ? begun.look.prefs.get() : null;
      const found = await whoIsThis(mine.look);
      if (!alive.current) return;
      const was = now.current;
      if ('ok' in found) {
        if (was.kind !== 'open') show({ kind: 'away', failed: found });
        return; // what is on screen stays: this says nothing about the account
      }
      const { account: { me, gallery }, rights } = found;
      if (!gallery) {
        if (was.kind === 'open') nav.assign('/');
        else closed.current(found.account);
        return;
      }
      if (was.kind === 'open' && was.me?.email === me?.email) {
        // A setting changed here while the answer was on its way is newer than the answer.
        if (found.settings && was.look.prefs.get() === before) was.look.prefs.adopt(found.settings);
        showRights(was, rights, me);
        return;
      }
      if (was.kind === 'open' && was.me && me) {
        // Another tab signed in as someone else: what the pages hold, half-filled forms included, is not theirs.
        was.look.prefs.dispose();
        show({ kind: 'loading' });
        nav.reload();
        return;
      }
      const settings = me && !mine.look ? await readSettings() : found.settings;
      if (!alive.current) return;
      if (was.kind === 'open') {
        was.look.prefs.dispose();
        forgetAccount();
      }
      show({ kind: 'open', me, rights, look: me ? accountLook(me.email, settings) : guestLook() });
    });
    return mine.done;
  }, [inTurn, show, showRights]);

  const refresh = useCallback(async () => {
    const over = await inTurn(async () => {
      if (now.current.kind !== 'open' || !now.current.me) return false;
      const r = await ask<Partial<Rights>>('/access');
      const was = now.current;
      if (!alive.current || was.kind !== 'open') return false;
      if (r.ok) showRights(was, { ...NO_RIGHTS, ...r.body });
      return !r.ok && (r.status === 401 || r.status === 404);
    });
    if (over) await check(false);
  }, [check, inTurn, showRights]);

  const expired = useCallback(() => check(false), [check]);

  /** After a sign-in in this page. `address`: where to load the page again when the server does not say who it is. */
  const signedIn = useCallback(async (address: string) => {
    await check(true);
    if (alive.current && !(now.current.kind === 'open' && now.current.me)) nav.assign(address);
  }, [check]);

  const retry = useCallback(() => {
    show({ kind: 'loading' });
    void check(true);
  }, [check, show]);

  useEffect(() => {
    alive.current = true;
    void check(true);
    // Another tab may have signed in or out meanwhile, confirmed a UCSD account, or changed the look.
    const onVisible = () => {
      if (document.visibilityState === 'visible' && now.current.kind !== 'loading') void check(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [check]);

  return { visit, refresh, expired, signedIn, retry };
}
