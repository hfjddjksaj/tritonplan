/**
 * The Syllabus Gallery: the second app of the site, beside the planner and in code of its own, so that the planner's first
 * load does not carry it. Here is what every page of it stands in: the account, the look, the scenery, the top bar, the
 * sign-in card and the toast.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useIsMobile } from '../../hooks/useIsMobile';
import { usePrefsSaved } from '../../hooks/usePrefsSaved';
import type { Account } from '../../lib/cloud/api';
import { failedText, pageTitle } from '../../lib/gallery/copy';
import { useCourses } from '../../lib/gallery/course-search';
import { PageHeading, useRoute, useTitle } from '../../lib/gallery/nav';
import { routePath, type GalleryRoute } from '../../lib/gallery/routes';
import { sceneryOf, seasonShown } from '../../lib/gallery/scenery';
import { AuthCard } from '../auth/AuthCard';
import { LoginScreen } from '../auth/LoginScreen';
import { SkinProvider } from '../skins/SkinProvider';
import { Toast } from '../Toast';
import { CourseRail } from './CourseList';
import { GalleryTopbar } from './GalleryTopbar';
import { AllCourses, Home, NothingYet } from './Home';
import { Scene, SceneryContext, useSceneryOf } from './Scene';
import { SessionContext, useAccount, type Session, type Visit } from './session';
import '../../styles/gallery.css';

/** `onClosed`: there is no gallery. Told once, with the account that was read to find out, before anything has shown. */
export default function GalleryApp({ onClosed }: { onClosed: (account: Account) => void }): JSX.Element {
  const { visit, retry, ...account } = useAccount(onClosed);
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
      return <Gallery visit={visit} {...account} />;
  }
}

function Gallery({
  visit: { me, rights, look },
  refresh,
  expired,
  signedIn,
}: { visit: Extract<Visit, { kind: 'open' }> } & Pick<ReturnType<typeof useAccount>, 'refresh' | 'expired' | 'signedIn'>) {
  const route = useRoute();

  // Counted, so that the same line said twice is on screen for its full time again.
  const [toast, setToast] = useState({ text: null as string | null, ticked: false, n: 0 });
  const say = useCallback((text: string, tick = false) => setToast(({ n }) => ({ text, ticked: tick, n: n + 1 })), []);
  usePrefsSaved(look.prefs, say);

  const [signingIn, setSigningIn] = useState(false);
  // Signed in, here or in another tab: the card has nothing left to ask, and does not come back by itself later.
  useEffect(() => {
    if (me) setSigningIn(false);
  }, [me]);

  const session = useMemo<Session>(() => ({ me, ...rights, refresh, expired, say }), [me, rights, refresh, expired, say]);
  const address = routePath(route);

  const [said, tell] = useState<string | null | undefined>(undefined); // the quarter, where only the page itself knows it
  const isMobile = useIsMobile();
  const scenery = sceneryOf(route, said, isMobile);
  const season = seasonShown(scenery);
  const place = useMemo(() => ({ season, tell }), [season]);
  const browsing = route.page === 'home' || route.page === 'course' || route.page === 'file';
  const list = !isMobile ? 'beside' : route.page === 'home' ? 'page' : 'behind';
  return (
    <SessionContext.Provider value={session}>
      <SkinProvider store={look.prefs} seed={look.seed}>
        <SceneryContext.Provider value={place}>
          <div className="app gal-top">
            <GalleryTopbar flush={look.prefs.flush} onSignIn={() => setSigningIn(true)} />
            <div className="gal-body">
              {browsing && <CourseRail current={route.page === 'course' ? route.course : null} place={list} />}
              {scenery && scenery !== 'strip' && <Scene quarter={scenery.quarter} />}
              {list !== 'page' && <main className="gal-main"><Page route={route} phone={isMobile} /></main>}
            </div>
            <Toast key={toast.n} text={toast.text} ticked={toast.ticked} onDone={() => setToast((t) => ({ ...t, text: null }))} />
          </div>
        </SceneryContext.Provider>
        {signingIn && !me && (
          <LoginScreen
            returnTo={address}
            onSignedIn={() => void signedIn(address)}
            dialog={{ onClose: () => setSigningIn(false), delayed: false }}
          />
        )}
      </SkinProvider>
    </SessionContext.Provider>
  );
}

/** The page at an address, beside the list of courses or without it. */
function Page({ route, phone }: { route: GalleryRoute; phone: boolean }) {
  switch (route.page) {
    case 'home':
      return <Home />;
    case 'course':
      return <Course route={route} phone={phone} />;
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

function Course({ route, phone }: { route: Extract<GalleryRoute, { page: 'course' }>; phone: boolean }) {
  const { value, waiting } = useCourses();
  const nothing = value !== null && !value.courses.some((c) => c.course === route.course);
  useSceneryOf(nothing ? null : undefined);
  const title = pageTitle(route);
  useTitle(title);
  if (waiting) return null; // nobody knows yet whether there is anything
  return (
    <>
      {phone && <AllCourses />}
      {nothing ? <NothingYet course={route.course} /> : <PageHeading className="gal-title">{title}</PageHeading>}
    </>
  );
}
