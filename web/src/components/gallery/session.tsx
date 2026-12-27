/**
 * Who is at the gallery and what they may do. Pages ask `useSession`. `useAccount`, below it, is for GalleryApp: it
 * reads the account when the page opens, and again when something says that it may have changed. At the end, what somebody
 * adds to the gallery and is not done with: `useDesk`.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { GalleryKind, UserPrefs } from '@triton/shared';
import { fetchMe, NO_ANSWER, type Account, type Me } from '../../lib/cloud/api';
import { fetchPrefs } from '../../lib/cloud/get';
import { accountLook, guestLook, type Look } from '../../lib/cloud/look';
import { ask, forgetAccount, renew, turn, type Failed } from '../../lib/gallery/answers';
import { createOwnUploads, type OwnUploads } from '../../lib/gallery/own-uploads';
import { BLANK, sameDraft, type PlacementDraft } from '../../lib/gallery/placement';
import { forgetTab } from '../../lib/gallery/tab';
import { createUploadQueue, type UploadQueue } from '../../lib/gallery/upload-queue';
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
  /** When all this was asked for (`turn`). */
  asked: number;
}

export interface Session extends Rights {
  /**
   * null: signed out. An open page stays as it is while its reader signs out and in again. For anybody else it is loaded
   * again, so it need not clear what has been typed into it.
   */
  me: Me | null;
  /** Reads the rights and the two counts again: after a change of ours that may have moved them. */
  refresh(): Promise<void>;
  /** The server has answered 401 or 403: reads again who this is and what they may do. */
  expired(): Promise<void>;
  /**
   * After a sign-in with a password in a dialog of the page: the page follows. `address` is loaded instead when the server
   * does not say who it is, or when it is somebody else than was signed in here before.
   */
  signedIn(address: string): Promise<void>;
  /** Signs out as the account menu does. Whoever calls it leaves the page or lets it know (`expired`). */
  signOut(): Promise<void>;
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

const NO_RIGHTS: Rights = { access: false, owner: false, questions: 0, waiting: 0, asked: 0 };

/** undefined: they could not be had. */
type Settings = UserPrefs | undefined;
const readSettings = (): Promise<Settings> => fetchPrefs().then((prefs) => prefs ?? undefined, () => undefined);

interface Found { account: Account; rights: Rights; settings: Settings }

const isAnother = (me: Me | null, last: string | null) => me !== null && last !== null && me.email !== last;

/**
 * All at once; what comes back of the rest is of no use to somebody who is not signed in, or without a gallery. Nor is it
 * waited for when this is not `last`, who was signed in here before: that is news enough, whatever this one may do.
 */
async function whoIsThis(look: boolean, last: string | null): Promise<Found | Failed> {
  const asked = turn();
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
  if (isAnother(account.me, last)) return { ...nobody, account };
  const r = await access;
  if (r.ok) return { account, rights: { ...NO_RIGHTS, ...r.body, asked }, settings: await settings };
  if (r.status === 401) return nobody; // the session ended between the two answers
  if (r.status === 404) return { ...nobody, account: { ...account, gallery: false } }; // and so did the gallery
  return r;
}

/** A check of the account that has been asked for. */
interface Check { look: boolean; address?: string; done: Promise<boolean> }

/** `onOver`: what has been begun here cannot be gone on with, and the page is about to be left for that. */
export function useAccount(onClosed: (account: Account) => void, onOver: () => void) {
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
  // Who was the last to be signed in here. Stays when their session ends: so does what they have left open.
  const last = useRef<string | null>(null);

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
  // `address`: where the page is loaded again for somebody else, if that is not where it is.
  // True: it has been answered, and the pages are open for whom it found.
  const next = useRef<Check | null>(null);
  const check = useCallback((look: boolean, address?: string): Promise<boolean> => {
    if (next.current) {
      next.current.look ||= look;
      next.current.address ??= address;
      return next.current.done;
    }
    const mine: Check = { look, address, done: Promise.resolve(false) };
    next.current = mine;
    mine.done = inTurn(async () => {
      next.current = null;
      const begun = now.current;
      // null: a change is still being saved, so what the server says now may be older than what it is about to have.
      const before = begun.kind === 'open' && !begun.look.prefs.hasPending() ? begun.look.prefs.get() : null;
      const found = await whoIsThis(mine.look, last.current);
      if (!alive.current) return false;
      const was = now.current;
      if ('ok' in found) {
        if (was.kind !== 'open') show({ kind: 'away', failed: found });
        return false; // what is on screen stays: this is no news of another account
      }
      const { account: { me, gallery }, rights } = found;
      if (!gallery) {
        if (was.kind === 'open') {
          onOver();
          nav.assign('/');
        } else {
          closed.current(found.account);
        }
        return false;
      }
      // What the pages hold, half-filled forms included, is somebody else's, even if their session had ended before.
      if (isAnother(me, last.current)) {
        if (was.kind === 'open') was.look.prefs.dispose();
        onOver();
        show({ kind: 'loading' });
        if (mine.address && mine.address !== window.location.pathname + window.location.search) nav.assign(mine.address);
        else nav.reload();
        return false;
      }
      if (was.kind === 'open' && was.me?.email === me?.email) {
        // A setting changed here while the answer was on its way is newer than the answer.
        if (found.settings && was.look.prefs.get() === before) was.look.prefs.adopt(found.settings);
        showRights(was, rights, me);
        return true;
      }
      // The first look, or a sign-in or the end of a session under the open pages, which stay.
      const settings = me && !mine.look ? await readSettings() : found.settings;
      if (!alive.current) return false;
      if (was.kind === 'open') {
        was.look.prefs.dispose();
        forgetAccount();
      }
      if (me) last.current = me.email;
      show({ kind: 'open', me, rights, look: me ? accountLook(me.email, settings) : guestLook() });
      return true;
    });
    return mine.done;
  }, [inTurn, onOver, show, showRights]);

  const refresh = useCallback(async () => {
    const over = await inTurn(async () => {
      if (now.current.kind !== 'open' || !now.current.me) return false;
      const asked = turn();
      const r = await ask<Partial<Rights>>('/access');
      const was = now.current;
      if (!alive.current || was.kind !== 'open') return false;
      if (r.ok) showRights(was, { ...NO_RIGHTS, ...r.body, asked });
      return !r.ok && (r.status === 401 || r.status === 404);
    });
    if (over) await check(false);
  }, [check, inTurn, showRights]);

  const expired = useCallback(async () => { await check(false); }, [check]);

  /** What is being read about the account has been: what is known by then is the server's latest word. */
  const settled = useCallback(() => inTurn(async () => {}), [inTurn]);

  const signedIn = useCallback(async (address: string) => {
    await check(true, address);
    if (alive.current && now.current.kind === 'open' && !now.current.me) nav.assign(address);
  }, [check]);

  const retry = useCallback(() => {
    show({ kind: 'loading' });
    void check(true);
  }, [check, show]);

  useEffect(() => {
    alive.current = true;
    void check(true);
    // Another tab may have signed in or out meanwhile, confirmed a UCSD account, or changed the look.
    const look = () => {
      if (document.visibilityState !== 'visible' || now.current.kind === 'loading') return;
      // The account first: what is asked for after it is asked for whom it found.
      void check(true).then((open) => { if (open) renew(); });
    };
    /** Another window has the focus, and this one is in sight beside it. One that goes out of sight is looked at as it comes back into it. */
    let beside = false;
    const onSight = () => {
      beside = false;
      look();
    };
    const onBlur = () => { beside = document.visibilityState === 'visible'; };
    const onFocus = () => {
      if (beside) look();
      beside = false;
    };
    document.addEventListener('visibilitychange', onSight);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', onSight);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [check]);

  return { visit, refresh, expired, settled, signedIn, retry };
}

/** What is filled in on the upload page. A syllabus and slides each keep their own files. */
export interface UploadForm {
  kind: GalleryKind;
  placement: PlacementDraft;
  syllabus: File | null;
  slides: { file: File; title: string }[];
}

/** What outlives a change of page: the files on their way, what became of the others, and the form. */
export interface Desk {
  queue: UploadQueue;
  own: OwnUploads;
  form: UploadForm;
  /** `sent`: what something was just uploaded with, so none of that is new. */
  setForm: (form: UploadForm, sent?: PlacementDraft) => void;
  /** A file is chosen, or something was filled in since the last upload. */
  halfDone: boolean;
  /** The courses nobody has had that they have said are right. */
  sure: readonly string[];
  trust: (course: string) => void;
  /** The desk has been cleared: what was begun at it is not gone on with. */
  isOver: () => boolean;
}

const NO_FORM: UploadForm = { kind: 'syllabus', placement: BLANK, syllabus: null, slides: [] };

const isBegun = ({ syllabus, slides, placement }: UploadForm, old: PlacementDraft) =>
  syllabus !== null || slides.length > 0 || !sameDraft(placement, old);

/** For GalleryApp, which has one for as long as the page is open. */
export function createDesk() {
  const own = createOwnUploads();
  const queue = createUploadQueue({ onTaken: () => void own.refresh(true) });
  const listeners = new Set<() => void>();
  /** `old`: a placement that is not theirs to lose. */
  let now = { form: NO_FORM, old: BLANK };
  let over = false;
  let sure: string[] = [];
  const set = (form: UploadForm, old: PlacementDraft) => {
    now = { form, old };
    for (const fn of [...listeners]) fn();
  };
  return {
    queue,
    own,
    now: () => now,
    isOver: () => over,
    sure: () => sure,
    trust(course: string) { sure = [...sure, course]; },
    /** `Desk.halfDone`, for whoever asks while nothing is being shown. */
    isHalfDone: () => isBegun(now.form, now.old),
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    setForm: (form: UploadForm, sent = now.old) => set(form, sent),
    /** From the address of the page. What somebody has begun stays; what is only left from the last upload makes way. */
    fill(course: string) {
      const { form, old } = now;
      const { placement } = form;
      const none = !placement.course.trim();
      if (isBegun({ ...form, placement: none ? { ...placement, course: old.course } : placement }, old)) {
        if (none) set({ ...form, placement: { ...placement, course } }, { ...old, course });
      } else if (placement.course !== course) {
        const next = { ...BLANK, course, quarter: placement.quarter }; // others teach that one
        set({ ...form, placement: next }, next);
      }
    },
    /** Stops and forgets everything, for good: before the page is left with the account. What one searched for and saw as well. */
    clear() {
      over = true;
      sure = [];
      forgetTab();
      queue.close();
      own.close();
      set(NO_FORM, BLANK);
    },
  };
}

export const DeskContext = createContext<ReturnType<typeof createDesk> | null>(null);

function useWholeDesk() {
  const desk = useContext(DeskContext);
  if (!desk) throw new Error('useDesk: not inside the gallery');
  return desk;
}

export function useDesk(): Desk {
  const { queue, own, setForm, sure, trust, subscribe, now, isOver } = useWholeDesk();
  const { form, old } = useSyncExternalStore(subscribe, now);
  return { queue, own, form, setForm, halfDone: isBegun(form, old), sure: sure(), trust, isOver };
}

/** For whoever leaves the page with the account. */
export const useClearDesk = () => useWholeDesk().clear;

/** How many of one's own files wait for an answer: from the list of them, or from what the account says if that is newer. */
export function useQuestions(): number {
  const { access, questions, asked } = useSession();
  const { own } = useWholeDesk();
  const rows = useSyncExternalStore(own.subscribe, own.rows);
  return access && rows && own.asked() > asked ? rows.filter((r) => r.status === 'question').length : questions;
}
