/**
 * The Syllabus Gallery: the second app of the site, beside the planner and in code of its own, so that the planner's first
 * load does not carry it. Here is what every page of it stands in: the account, the look, the scenery, the top bar, the
 * sign-in card, the UCSD check in front of what is not for everybody, and the toast.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { courseSlug } from '@triton/shared';
import { useIsMobile } from '../../hooks/useIsMobile';
import { usePrefsSaved } from '../../hooks/usePrefsSaved';
import type { Account } from '../../lib/cloud/api';
import { useAnswer } from '../../lib/gallery/answers';
import { failedText, pageTitle } from '../../lib/gallery/copy';
import { placeOf, type CourseListing } from '../../lib/gallery/listing';
import { go, OpenRoute, PageHeading, takeReturned, useRoute, useTitle, type Returned } from '../../lib/gallery/nav';
import { isForUcsd, routePath, type GalleryRoute } from '../../lib/gallery/routes';
import { sceneryOf, seasonShown } from '../../lib/gallery/scenery';
import { signOut } from '../../lib/leave';
import { AuthCard } from '../auth/AuthCard';
import { LoginScreen } from '../auth/LoginScreen';
import { SkinProvider } from '../skins/SkinProvider';
import { Toast } from '../Toast';
import { CourseRail } from './CourseList';
import { CoursePage } from './CoursePage';
import { GalleryTopbar } from './GalleryTopbar';
import { Home } from './Home';
import { ReportDialog } from './ReportDialog';
import { Scene, SceneryContext } from './Scene';
import { SessionContext, useAccount, type Session, type Visit } from './session';
import { UcsdGate, type NotPassed, type Wanted } from './UcsdGate';
import '../../styles/gallery.css';

/** `onClosed`: there is no gallery. Told once, with the account that was read to find out, before anything has shown. */
export default function GalleryApp({ onClosed }: { onClosed: (account: Account) => void }): JSX.Element {
  const { visit, retry, ...account } = useAccount(onClosed);
  // Read before anything is on screen, so that no page is shown at an address with it, nor any link made of one.
  const returned = useRef<Returned | null>(null);
  useEffect(() => { returned.current ??= takeReturned(); }, []);
  switch (visit.kind) {
    case 'loading':
      return <main className="auth" aria-busy="true" />;
    case 'away':
      return (
        <AuthCard heading={failedText(visit.failed)}>
          <button type="button" className="btn btn--primary auth__wide" onClick={retry}>
            Try again
          </button>
        </AuthCard>
      );
    case 'open':
      return <Gallery visit={visit} returned={returned.current!} {...account} />;
  }
}

const HOME: GalleryRoute = { page: 'home' };

/** What somebody wants to open and may not, and the page they asked for it on. */
interface Asked extends Wanted { on: GalleryRoute; failed: NotPassed | null }

/** From a course's page the check leads back to that page, which then opens the file: so Back is the course again. */
const ask = (on: GalleryRoute, route: GalleryRoute, failed: NotPassed | null = null): Asked => ({
  on, route, failed,
  returnTo: on.page === 'course' && route.page === 'file' ? `${routePath(on)}?open=${route.id}` : routePath(route),
});

/** The check has led here, or somebody has written this address: nothing in it says that they may go on. */
function cameBack(on: GalleryRoute, { open, ucsd }: Returned): Asked | null {
  const failed = ucsd === 'ok' ? null : ucsd;
  if (open && on.page === 'course') return ask(on, { page: 'file', id: open }, failed);
  return isForUcsd(on) ? ask(on, on, failed) : null;
}

function Gallery({
  visit: { me, rights, look },
  returned,
  refresh,
  expired,
  settled,
  signedIn,
}: {
  visit: Extract<Visit, { kind: 'open' }>;
  returned: Returned;
} & Omit<ReturnType<typeof useAccount>, 'visit' | 'retry'>) {
  const at = useRoute();
  const address = routePath(at);
  const { access, owner } = rights;

  // An address that is not for this one shows the front page. But a page that was open when the right to it ended stays,
  // with all that has been typed into it.
  const barred = at.page === 'review' ? !owner : isForUcsd(at) && !access;
  const opened = useRef<GalleryRoute | null>(null);
  useEffect(() => {
    if (!barred) opened.current = at;
  }, [barred, at]);
  const instead = barred && opened.current !== at;
  const route = instead ? HOME : at;

  // Counted, so that the same line said twice is on screen for its full time again.
  const [toast, setToast] = useState({ text: null as string | null, ticked: false, n: 0 });
  const say = useCallback((text: string, tick = false) => setToast(({ n }) => ({ text, ticked: tick, n: n + 1 })), []);
  usePrefsSaved(look.prefs, say);

  const [signingIn, setSigningIn] = useState(false);
  // Signed in, here or in another tab: the card has nothing left to ask, and does not come back by itself later.
  useEffect(() => {
    if (me) setSigningIn(false);
  }, [me]);

  const [asked, setAsked] = useState(() => cameBack(at, returned));
  /** The page whose question has been closed, where the page stays. */
  const [waved, setWaved] = useState<GalleryRoute | null>(null);
  const gate = access ? null : asked?.on === at ? asked : isForUcsd(at) && waved !== at ? ask(at, at) : null;
  const close = () => {
    setSigningIn(false);
    setAsked(null);
    setWaved(at);
    if (instead) go(HOME, 'replace');
  };
  const open = useCallback((to: GalleryRoute) => {
    if (access || !isForUcsd(to)) go(to);
    // Another dialog opened meanwhile is what they are at now.
    else void settled().then(() => { if (!document.querySelector('[aria-modal]')) setAsked(ask(at, to)); });
  }, [access, at, settled]);
  // They may after all, or by now: on to what was asked for, unless they have gone elsewhere.
  useEffect(() => {
    if (!access || asked?.on !== at) return;
    setAsked(null);
    go(asked.route);
  }, [access, asked, at]);
  useEffect(() => {
    if (me && !owner && at.page === 'review') go(HOME, 'replace');
  }, [me, owner, at]);

  /** `over`: the address of the page behind it, with which it goes. */
  const [report, setReport] = useState<{ id: string; course: string | null; over: string } | null>(null);
  useEffect(() => setReport((r) => (r?.over === address ? r : null)), [address]);

  const session = useMemo<Session>(() => ({
    me, ...rights, refresh, signedIn, say,
    expired: () => {
      setWaved(null); // something has been refused again
      return expired();
    },
    signOut: () => signOut(look.prefs.flush),
  }), [me, rights, look, refresh, expired, signedIn, say]);

  const [said, tell] = useState<string | null | undefined>(undefined); // the quarter, where only the page itself knows it
  const isMobile = useIsMobile();
  const scenery = sceneryOf(route, said, isMobile);
  const season = seasonShown(scenery);
  const place = useMemo(() => ({ season, tell }), [season]);
  const browsing = route.page === 'home' || route.page === 'course' || route.page === 'file';
  const list = !isMobile ? 'beside' : route.page === 'home' ? 'page' : 'behind';

  /** One at a time. */
  function dialog() {
    if (report?.over === address) return <ReportById {...report} onClose={() => setReport(null)} />;
    if (gate) {
      const { route: to } = gate;
      const reportIt = to.page !== 'file' ? undefined : () => {
        close();
        setReport({ id: to.id, course: at.page === 'course' ? at.course : null, over: routePath(route) });
      };
      return <UcsdGate wanted={gate} failed={gate.failed} onReport={reportIt} onClose={close} />;
    }
    if (me || !(signingIn || (at.page === 'review' && waved !== at))) return null;
    return <LoginScreen returnTo={address} onSignedIn={() => void signedIn(address)} dialog={{ onClose: close, delayed: false }} />;
  }
  return (
    <SessionContext.Provider value={session}>
      <SkinProvider store={look.prefs} seed={look.seed}>
        <OpenRoute.Provider value={open}>
          <SceneryContext.Provider value={place}>
            <div className="app gal-top">
              <GalleryTopbar route={route} flush={look.prefs.flush} onSignIn={() => setSigningIn(true)} />
              <div className="gal-body">
                {browsing && <CourseRail current={route.page === 'course' ? route.course : null} place={list} />}
                {scenery && scenery !== 'strip' && <Scene quarter={scenery.quarter} />}
                {list !== 'page' && <main className="gal-main"><Page route={route} phone={isMobile} /></main>}
              </div>
              <Toast key={toast.n} text={toast.text} ticked={toast.ticked} onDone={() => setToast((t) => ({ ...t, text: null }))} />
            </div>
          </SceneryContext.Provider>
          {dialog()}
        </OpenRoute.Provider>
      </SkinProvider>
    </SessionContext.Provider>
  );
}

/** A report of a file of which only the id is known, and the course it was found under, whose list says the rest. */
function ReportById({ id, course, onClose }: { id: string; course: string | null; onClose: () => void }) {
  const { value } = useAnswer<CourseListing>(course && `/courses/${courseSlug(course)}`);
  return <ReportDialog file={{ id, ...(value && placeOf(value, id)) }} onClose={onClose} />;
}

/** The page at an address, beside the list of courses or without it. */
function Page({ route, phone }: { route: GalleryRoute; phone: boolean }) {
  switch (route.page) {
    case 'home':
      return <Home />;
    case 'course':
      return <CoursePage route={route} phone={phone} />;
    default:
      return <Bare route={route} />;
  }
}

/** So far only a heading; what stands under it comes with the page. */
function Bare({ route }: { route: GalleryRoute }) {
  const title = pageTitle(route);
  useTitle(title);
  return <PageHeading className="gal-title">{title ?? 'File'}</PageHeading>;
}
