/**
 * The sign-in gate. Nothing of the planner mounts until the account and its
 * state have loaded, so a signed-out visitor never sees it and an extension
 * push waits in the bridge hub until usePlan subscribes. Emailed links
 * (/reset, /verify) are handled first: they work signed out. So does a shared
 * plan (/s/<code>), which is nobody's account and never loads one to show. The
 * gallery (/gallery…) is an app of its own and asks for its account itself.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import App from './App';
import { AuthCard } from './components/auth/AuthCard';
import { AUTH_NOTICES } from './components/auth/copy';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/auth/LoginScreen';
import { ImportConfirm, type ImportOutcome } from './components/migrate/ImportConfirm';
import { MigrateReceiver } from './components/migrate/MigrateReceiver';
import { ResetPasswordScreen } from './components/auth/ResetPasswordScreen';
import { VerifyScreen } from './components/auth/VerifyScreen';
import { SharedPlanPage } from './components/share/SharedPlanPage';
import { NoSkin } from './components/skins/SkinProvider';
import { fetchMe, fetchState, UnauthorizedError, type Account, type Me } from './lib/cloud/api';
import { nav } from './lib/nav';
import {
  clearPendingShare,
  makeBoot,
  makeGuestBoot,
  peekPendingShare,
  restorePendingHash,
  stashPendingHash,
  type CloudBoot,
} from './lib/cloud/boot';
import { pluralize } from './lib/format';
import type { WebSnapshot } from './lib/cloud/records';
import { loadPendingMigration, type MigrationPayload } from './lib/migration';
import { ACCOUNT_CHANGED_KEY } from './lib/shared-save';
import { dropRetiredState } from './lib/storage';

/** Nothing yet: who this is, or the code for the page, is on its way. */
const LOADING = <main className="auth" aria-busy="true" />;

const GalleryApp = lazy(() => import('./components/gallery/GalleryApp'));

type Entry =
  | { kind: 'reset'; token: string }
  | { kind: 'verify'; token: string }
  | { kind: 'migrate' }
  | { kind: 'shared'; code: string }
  /** `gallery`: at an address of the gallery's, which is the planner's when there is no gallery. */
  | { kind: 'planner'; notice?: string; hasAuthParam: boolean; gallery: boolean };

/** A shared plan's path. Its code is not checked here: a mistyped one gets the server's 404, and with it the expired page. */
const SHARE_PATH = /^\/s\/([^/]+)\/?$/;
/** The gallery's addresses. Which page each one is, it knows itself. */
const GALLERY_PATH = /^\/gallery(\/|$)/;

/** What this page load is for. Pure — StrictMode calls it twice — so the address bar is cleaned in an effect. */
function readEntry(): Entry {
  const { pathname, search, hash } = window.location;
  const token = new URLSearchParams(hash.slice(1)).get('token');
  if (token && pathname === '/reset') return { kind: 'reset', token };
  if (token && pathname === '/verify') return { kind: 'verify', token };
  const shared = SHARE_PATH.exec(pathname)?.[1];
  if (shared) return { kind: 'shared', code: shared };
  // With a payload already stored the handshake is over, unless the old site opened this tab again
  // (?handoff=1 plus an opener): then the stale payload must not block a fresh move.
  if (pathname === '/migrate') {
    const handoff = new URLSearchParams(search).get('handoff') === '1' && !!window.opener;
    if (handoff || !loadPendingMigration()) return { kind: 'migrate' };
  }
  const auth = new URLSearchParams(search).get('auth');
  return {
    kind: 'planner',
    notice: auth === null ? undefined : AUTH_NOTICES.get(auth),
    hasAuthParam: auth !== null,
    gallery: GALLERY_PATH.test(pathname),
  };
}

export default function Root() {
  const [entry] = useState(readEntry);
  const [received, setReceived] = useState(false);
  const onReceived = useCallback(() => setReceived(true), []);
  // Who this is, as the gallery has read it: there is none, or it has left this page to the planner.
  const [closed, setClosed] = useState<Account>();

  useEffect(() => dropRetiredState(), []);

  useEffect(() => {
    if (entry.kind === 'shared') return; // its address is the link itself, to reload or pass on
    const { pathname, search, hash } = window.location;
    const handoff = pathname === '/migrate' && new URLSearchParams(search).has('handoff');
    if (entry.kind !== 'planner') {
      // A token left in the address bar would stay in history and in any copy of the URL;
      // handoff is a one-time flag and must not ride along into a sign-in redirect.
      const params = new URLSearchParams(search);
      params.delete('handoff');
      const rest = params.toString();
      window.history.replaceState(null, '', pathname + (rest ? `?${rest}` : ''));
    } else if (entry.hasAuthParam || handoff) {
      // The notice is shown once; a reload or a bookmark must not repeat it.
      const params = new URLSearchParams(search);
      params.delete('auth');
      params.delete('handoff');
      const rest = params.toString();
      window.history.replaceState(null, '', pathname + (rest ? `?${rest}` : '') + hash);
    }
  }, [entry]);

  if (entry.kind === 'reset') return <ResetPasswordScreen token={entry.token} />;
  if (entry.kind === 'verify') return <VerifyScreen token={entry.token} />;
  if (entry.kind === 'migrate' && !received) return <MigrateReceiver onReceived={onReceived} />;
  if (entry.kind === 'shared') {
    // Anyone's plan, checked by the server only as far as ids go: a malformed one must not leave a blank page.
    return (
      <NoSkin>
        <ErrorBoundary>
          <SharedPlanPage code={entry.code} />
        </ErrorBoundary>
      </NoSkin>
    );
  }
  if (entry.kind === 'planner' && entry.gallery && !closed) {
    return (
      <ErrorBoundary>
        <Suspense fallback={LOADING}>
          <GalleryApp
            onClosed={(account) => {
              window.history.replaceState(null, '', '/');
              setClosed(account);
            }}
          />
        </Suspense>
      </ErrorBoundary>
    );
  }
  return <SignInGate notice={entry.kind === 'planner' ? entry.notice : undefined} account={closed} />;
}

type Screen =
  | { kind: 'loading' }
  | { kind: 'offline' }
  | { kind: 'signed-out' }
  | { kind: 'import'; me: Me; snapshot: WebSnapshot; payload: MigrationPayload }
  | { kind: 'planner'; boot: CloudBoot; nonce: number; flash?: string };
type PlannerScreen = Extract<Screen, { kind: 'planner' }>;

type Loaded = { kind: 'offline' } | { kind: 'signed-out' } | { kind: 'ready'; me: Me; snapshot: WebSnapshot };

/** A refocus refresh downloads the whole account; the TSS ↔ planner back-and-forth must not do that every few seconds. */
const REFRESH_MIN_GAP_MS = 30_000;

/**
 * Drop the address bar's hash before another App mounts. A planner from before
 * the upgrade mirrored its active plan there as #m=; a fresh mount reads the
 * hash on load, and that mirror would then switch this tab back to the plan it
 * showed before, or (edited since) be taken for an old link that no longer opens.
 */
function dropAddressHash(): void {
  if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search);
}

async function loadAccount(whoIsThis: () => Promise<Me | null>): Promise<Loaded> {
  let me: Me | null;
  try {
    me = await whoIsThis();
  } catch {
    return { kind: 'offline' };
  }
  if (!me) return { kind: 'signed-out' };
  try {
    return { kind: 'ready', me, snapshot: await fetchState() };
  } catch (err) {
    return { kind: err instanceof UnauthorizedError ? 'signed-out' : 'offline' };
  }
}

/** `account`: read just now, so the first load does not ask for it again. */
function SignInGate({ notice, account }: { notice?: string; account?: Account }) {
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' });
  // The ?auth= notice explains this page load only; a later sign-out must not repeat it.
  const [pageNotice, setPageNotice] = useState(notice);
  // As the server said last. Apart from the screen: it changes the top bar, and the planner stays mounted.
  const [gallery, setGallery] = useState(false);
  // Listeners and async continuations read the live screen, not the one they closed over.
  const current = useRef<Screen>(screen);
  const nonce = useRef(0);
  // One load or refresh in flight at a time; StrictMode's second effect run joins the first.
  const busy = useRef(false);
  const alive = useRef(true);
  // When the planner last got the server's state (boot or refresh), for REFRESH_MIN_GAP_MS.
  const lastFresh = useRef(0);

  const known = useRef(account);
  const whoIsThis = useCallback(async () => {
    const { me, gallery } = known.current ?? (await fetchMe());
    known.current = undefined;
    setGallery(gallery);
    return me;
  }, []);

  const show = useCallback((next: Screen) => {
    current.current = next;
    setScreen(next);
  }, []);

  const mountPlanner = useCallback(
    (me: Me, snapshot: WebSnapshot, flash?: string) => {
      // On the page's first entry the hash is the link the student opened. After a planner has
      // been mounted here (signed out mid-session, back in), it can only be that planner's mirror.
      if (nonce.current > 0) dropAddressHash();
      restorePendingHash();
      setPageNotice(undefined);
      lastFresh.current = Date.now();
      show({ kind: 'planner', boot: makeBoot(me, snapshot), nonce: nonce.current++, flash });
    },
    [show],
  );

  /** Signed in: plans waiting from the old site are confirmed before the planner (and its engine) exists. */
  const enter = useCallback(
    (me: Me, snapshot: WebSnapshot) => {
      const payload = loadPendingMigration();
      if (payload) show({ kind: 'import', me, snapshot, payload });
      else mountPlanner(me, snapshot);
    },
    [mountPlanner, show],
  );

  const importDone = useCallback(
    async (s: Extract<Screen, { kind: 'import' }>, outcome: ImportOutcome) => {
      if (outcome.kind === 'signed-out') {
        show({ kind: 'signed-out' });
        return;
      }
      // Leave the confirm screen first: its buttons must not be clickable while the GET is out.
      show({ kind: 'loading' });
      // Whatever happened there (even a half-applied attempt), the planner boots from what the server holds now.
      const flash = outcome.kind !== 'imported' ? undefined
        : outcome.coursesOnly ? 'Moved your saved courses to your account.'
        : `Moved ${outcome.plans} ${pluralize(outcome.plans, 'plan')} to your account.`;
      try {
        const fresh = await fetchState();
        if (alive.current) mountPlanner(s.me, fresh, flash);
      } catch (err) {
        if (alive.current) show({ kind: err instanceof UnauthorizedError ? 'signed-out' : 'offline' });
      }
    },
    [mountPlanner, show],
  );

  /** Ask the server who this is. `recheck` = the tab came back while signed out: an unreachable server keeps the form. */
  const load = useCallback(
    async (why: 'start' | 'retry' | 'recheck') => {
      if (busy.current) return;
      busy.current = true;
      const unreachable = () => {
        if (why !== 'recheck' || current.current.kind === 'offline') show({ kind: 'offline' });
      };
      try {
        const r = await loadAccount(whoIsThis);
        if (!alive.current) return;
        if (r.kind === 'ready') {
          // A shared plan's Save clicked before signing in (the confirm mail's tab lands here): that plan's
          // page asks which courses to keep, so this load goes there instead. Once: the stash goes first.
          const code = peekPendingShare();
          if (code !== null) {
            clearPendingShare();
            nav.assign(`/s/${code}?save=1`);
            return;
          }
          enter(r.me, r.snapshot);
        } else if (r.kind === 'signed-out') {
          stashPendingHash(window.location.hash);
          if (current.current.kind !== 'signed-out') show({ kind: 'signed-out' });
        } else {
          unreachable();
        }
      } finally {
        busy.current = false;
      }
    },
    [enter, show, whoIsThis],
  );

  /**
   * The tab came back: if another device changed the account, remount on the server's state.
   * `force`: a shared plan's page in another tab has just saved into the account; show it now.
   */
  const refresh = useCallback(
    async (s: PlannerScreen, opts?: { force?: boolean }) => {
      const { engine, prefs } = s.boot;
      // Unsaved edits would be lost by a remount; they save first and the next visit compares. An unsaved setting
      // survives one, but its save could finish while the GET is out, and the older answer would then be adopted.
      if (busy.current || engine.hasPending() || prefs.hasPending()) return;
      if (!opts?.force && Date.now() - lastFresh.current < REFRESH_MIN_GAP_MS) return;
      busy.current = true;
      // A save that starts and finishes while the GET is out can make the answer older than our acks.
      let saved = false;
      const off = engine.subscribe(() => {
        saved = true;
      });
      const prefsBefore = prefs.get();
      const leaveAccount = () => {
        engine.dispose();
        prefs.dispose();
      };
      try {
        let fresh: WebSnapshot;
        let me: Me | null;
        try {
          [fresh, me] = await Promise.all([fetchState(), whoIsThis()]);
          if (me === null) throw new UnauthorizedError();
        } catch (err) {
          if (err instanceof UnauthorizedError && alive.current && current.current === s) {
            leaveAccount();
            dropAddressHash();
            show({ kind: 'signed-out' });
          }
          return; // unreachable, timed out or a server hiccup: keep the planner as it is
        }
        lastFresh.current = Date.now();
        if (!alive.current || current.current !== s) return;
        if (me.email !== s.boot.me?.email) {
          // Another tab signed in as someone else: this page's state, unsaved edits included, is not theirs to keep.
          leaveAccount();
          nav.reload();
          return;
        }
        // Appearance needs no remount. One changed here while the GET was out is newer than the answer.
        if (prefs.get() === prefsBefore) prefs.adopt(fresh.prefs ?? null);
        if (saved || engine.hasPending() || engine.matchesServer(fresh)) return;
        engine.dispose();
        dropAddressHash();
        show({ kind: 'planner', boot: makeBoot(me, fresh, undefined, undefined, prefs), nonce: nonce.current++ });
      } finally {
        off();
        busy.current = false;
      }
    },
    [show, whoIsThis],
  );

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    void load('start');
  }, [load]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const s = current.current;
      if (s.kind === 'planner') void refresh(s);
      // Signed out here, but maybe signed in since in another tab (the emailed confirm link).
      else if (s.kind === 'signed-out' || s.kind === 'offline') void load('recheck');
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load, refresh]);

  // Fired in every other tab of this site when a shared plan's page saves into the account.
  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      const s = current.current;
      if (ev.key === ACCOUNT_CHANGED_KEY && s.kind === 'planner') void refresh(s, { force: true });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refresh]);

  switch (screen.kind) {
    case 'loading':
      return LOADING;
    case 'offline':
      return (
        <AuthCard heading="Can't reach TritonPlan right now.">
          <button
            type="button"
            className="btn btn--primary auth__wide"
            onClick={() => {
              if (busy.current) return;
              show({ kind: 'loading' });
              void load('retry');
            }}
          >
            Try again
          </button>
        </AuthCard>
      );
    case 'signed-out':
      // Back to "/", not "/migrate": enter() picks a pending payload up on any path, while /migrate without one
      // (imported meanwhile in another tab) would wait for the old site forever.
      // Anyone else gets the planner with the sign-in card over it, not a bare sign-in page.
      return loadPendingMigration() ? (
        <LoginScreen notice={pageNotice} heading="Sign in to finish moving your plans" returnTo="/" />
      ) : (
        <GuestPlanner gallery={gallery} notice={pageNotice} returnTo={window.location.pathname} />
      );
    case 'import':
      return <ImportConfirm snapshot={screen.snapshot} payload={screen.payload} onDone={(o) => void importDone(screen, o)} />;
    case 'planner':
      return (
        <ErrorBoundary key={screen.nonce}>
          <App boot={screen.boot} gallery={gallery} initialFlash={screen.flash} />
        </ErrorBoundary>
      );
  }
}

/**
 * The planner for a visitor who is not signed in, with what the extension just brought from TSS on it
 * and the sign-in card over it a moment later. A new student sent here by "+ TritonPlan" sees their
 * course on the week first, so they know they are in the right place. Nothing is saved and every edit
 * opens the card; the clicks stay queued and land in the plan once they sign in.
 */
function GuestPlanner({ gallery, notice, returnTo }: { gallery: boolean; notice?: string; returnTo: string }) {
  const [boot] = useState(makeGuestBoot);
  // A notice (a failed Google sign-in, an expired link) is news about signing in: no waiting for it.
  const [dialog, setDialog] = useState<'first' | 'open' | 'closed'>(notice ? 'open' : 'first');
  const open = useCallback(() => setDialog('open'), []);
  return (
    <>
      <ErrorBoundary>
        <App boot={boot} gallery={gallery} onSignIn={open} />
      </ErrorBoundary>
      {dialog !== 'closed' && (
        <LoginScreen
          notice={notice}
          returnTo={returnTo}
          dialog={{ onClose: () => setDialog('closed'), delayed: dialog === 'first' }}
        />
      )}
    </>
  );
}
