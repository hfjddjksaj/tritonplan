/**
 * The Syllabus Gallery: the second app of the site, beside the planner and in code of its own, so that the planner's first
 * load does not carry it. Here is what every page of it stands in: the account, the look, the scenery, the top bar, the
 * sign-in card, the UCSD check in front of what is not for everybody, and the toast.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { courseSlug } from '@triton/shared';
import { useIsMobile } from '../../hooks/useIsMobile';
import { usePrefsSaved } from '../../hooks/usePrefsSaved';
import { PRODUCT_NAME } from '../../lib/brand';
import { undeferPlanAdds } from '../../lib/bridge';
import type { Account } from '../../lib/cloud/api';
import { renew, useAnswer } from '../../lib/gallery/answers';
import { failedText } from '../../lib/gallery/copy';
import { placeOf, type CourseListing } from '../../lib/gallery/listing';
import { go, OpenRoute, stepNow, takeReturned, useRoute, type Returned } from '../../lib/gallery/nav';
import { isForUcsd, routePath, type GalleryRoute } from '../../lib/gallery/routes';
import { sceneryOf, seasonShown } from '../../lib/gallery/scenery';
import { forgetTab } from '../../lib/gallery/tab';
import { signOut } from '../../lib/leave';
import { AuthCard } from '../auth/AuthCard';
import { LoginScreen } from '../auth/LoginScreen';
import { SkinProvider } from '../skins/SkinProvider';
import { Toast } from '../Toast';
import { CourseRail } from './CourseList';
import { CoursePage } from './CoursePage';
import { FilePage, type Filed } from './FilePage';
import { GalleryTopbar } from './GalleryTopbar';
import { Home } from './Home';
import { ReportDialog, type Reported } from './ReportDialog';
import { Scene, SceneryContext } from './Scene';
import { createDesk, DeskContext, SessionContext, useAccount, type Session, type Visit } from './session';
import { UcsdGate, type NotPassed, type Wanted } from './UcsdGate';
import { UploadPage } from './UploadPage';
import { useWaitingAdds, WaitingAdds } from './WaitingAdds';
import '../../styles/gallery.css';

/** One person sees it, so nobody else loads it. */
const ReviewPage = lazy(() => import('./review/ReviewPage'));

/**
 * `onClosed`: the planner is to open in the place of the gallery, on this page, for the account that was read here. Told
 * once: before anything has shown, as there is no gallery, or because a course for the planner is in this page alone.
 */
export default function GalleryApp({ onClosed }: { onClosed: (account: Account) => void }): JSX.Element {
  const [desk] = useState(createDesk);
  const { strip, unlessGoing } = useWaitingAdds(desk);
  const toPlanner = (account: Account) => {
    undeferPlanAdds();
    document.title = PRODUCT_NAME;
    onClosed(account);
  };
  const { visit, retry, ...account } = useAccount((account) => unlessGoing(() => toPlanner(account)), desk.clear);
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
      return (
        <DeskContext.Provider value={desk}>
          <Gallery visit={visit} returned={returned.current!} fill={desk.fill} {...account}>
            <WaitingAdds {...strip} onHere={() => toPlanner({ me: visit.me, gallery: true })} />
          </Gallery>
        </DeskContext.Provider>
      );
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
  fill,
  refresh,
  expired,
  settled,
  signedIn,
  children,
}: {
  visit: Extract<Visit, { kind: 'open' }>;
  returned: Returned;
  /** Puts the course of an address into the upload form. */
  fill: (course: string) => void;
  /** Between the top bar and the page. */
  children: ReactNode;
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
  /** Where the open file belongs, from its page (`FilePage`). */
  const [filed, setFiled] = useState<Filed>(undefined);
  // Where one is once the check is closed. Nobody goes on reading a file without the right to it: its course is for all.
  const behind: GalleryRoute = at.page !== 'file' ? route : filed && !instead ? { page: 'course', ...filed } : HOME;
  const close = () => {
    setSigningIn(false);
    setAsked(null);
    setWaved(at);
    if (behind !== at) go(behind, 'replace');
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

  useEffect(() => {
    if (route.page === 'upload' && route.course) fill(route.course);
  }, [route, fill]);

  /** `over`: the step of the history it was begun on, with which it goes. A file that is replaced meanwhile takes nothing from it. */
  const [report, setReport] = useState<{ file: Reported; course: string | null; over: string } | null>(null);
  useEffect(() => setReport((r) => (r?.over === stepNow() ? r : null)), [at]);
  // What stays on screen from page to page, like the list of courses, is not left to grow old there.
  useEffect(renew, [at]);

  const session = useMemo<Session>(() => ({
    me, ...rights, refresh, signedIn, say,
    expired: () => {
      setWaved(null); // something has been refused again
      return expired();
    },
    signOut: () => {
      forgetTab();
      return signOut(look.prefs.flush);
    },
  }), [me, rights, look, refresh, expired, signedIn, say]);

  const [said, tell] = useState<string | null | undefined>(undefined); // the quarter, where only the page itself knows it
  const isMobile = useIsMobile();
  const scenery = sceneryOf(route, said, isMobile);
  const season = seasonShown(scenery);
  const place = useMemo(() => ({ season, tell }), [season]);
  const reading = route.page === 'file';
  const browsing = route.page === 'home' || route.page === 'course' || reading;
  // A file has its course beside it. The list waits behind that, and is as it was when one comes back.
  const list = isMobile ? (route.page === 'home' ? 'page' : 'behind') : reading && filed !== null ? 'behind' : 'beside';
  /** The course one has looked at last. */
  const [from, setFrom] = useState<string | null>(null);
  if (route.page === 'course' && route.course !== from) setFrom(route.course);

  /** One at a time. */
  function dialog() {
    if (report?.over === stepNow()) return <Report {...report} onClose={() => setReport(null)} />;
    if (gate) {
      const { route: to } = gate;
      const reportIt = to.page !== 'file' ? undefined : () => {
        close();
        setReport({ file: { id: to.id }, course: 'course' in behind ? behind.course : null, over: stepNow() });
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
              {/* On a phone a file's own bar takes its place, from the start. */}
              {!(isMobile && (reading ? filed !== false && filed !== null : route.page === 'review' && route.id)) && (
                <GalleryTopbar
                  route={route}
                  course={'course' in route ? route.course : filed ? filed.course : null}
                  flush={look.prefs.flush}
                  onSignIn={() => setSigningIn(true)}
                />
              )}
              {children}
              <div className="gal-body">
                {browsing && <CourseRail current={route.page === 'course' ? route.course : null} place={list} />}
                {scenery && scenery !== 'strip' && <Scene quarter={scenery.quarter} />}
                {route.page === 'file' ? (
                  <FilePage
                    id={route.id}
                    phone={isMobile}
                    from={from}
                    onPlace={setFiled}
                    onReport={(file) => setReport({ file, course: null, over: stepNow() })}
                  />
                ) : route.page === 'upload' || route.page === 'uploads' ? (
                  <UploadPage at={route.page} phone={isMobile} />
                ) : route.page === 'review' ? (
                  <Suspense fallback={<main className="gal-main" aria-busy="true" />}>
                    <ReviewPage tab={route.tab} id={route.id} phone={isMobile} />
                  </Suspense>
                ) : list !== 'page' && <main className="gal-main"><Page route={route} phone={isMobile} /></main>}
              </div>
              {/* Always there: what comes together with its words, as the toast does, is not read out. */}
              <div className="sr-only gal-said" role="status">{toast.text && <p key={toast.n}>{toast.text}</p>}</div>
              <div aria-hidden="true">
                <Toast
                  key={toast.n}
                  text={toast.text}
                  ticked={toast.ticked}
                  ms={toast.text && toast.text.length > 40 ? toast.text.length * 65 : undefined}
                  onDone={() => setToast((t) => ({ ...t, text: null }))}
                />
              </div>
            </div>
          </SceneryContext.Provider>
          {dialog()}
        </OpenRoute.Provider>
      </SkinProvider>
    </SessionContext.Provider>
  );
}

/** `course`: under which the file was found, where only its id is known. The course's list says the rest. */
function Report({ file, course, onClose }: { file: Reported; course: string | null; onClose: () => void }) {
  const { value } = useAnswer<CourseListing>(course && `/courses/${courseSlug(course)}`);
  return <ReportDialog file={{ ...file, ...(value && placeOf(value, file.id)) }} onClose={onClose} />;
}

/** The page beside the list of courses. */
function Page({ route, phone }: { route: Extract<GalleryRoute, { page: 'home' | 'course' }>; phone: boolean }) {
  return route.page === 'home' ? <Home /> : <CoursePage route={route} phone={phone} />;
}
