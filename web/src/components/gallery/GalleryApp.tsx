/**
 * The Syllabus Gallery: the second app of the site, beside the planner and in code of its own, so that the planner's first
 * load does not carry it. Here is what every page of it stands in: the account, the look, the top bar, the sign-in card
 * and the toast.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePrefsSaved } from '../../hooks/usePrefsSaved';
import { GALLERY_NAME } from '../../lib/brand';
import type { Account } from '../../lib/cloud/api';
import { failedText, pageTitle } from '../../lib/gallery/copy';
import { PageHeading, useRoute, useTitle } from '../../lib/gallery/nav';
import { routePath, type GalleryRoute } from '../../lib/gallery/routes';
import { AuthCard } from '../auth/AuthCard';
import { LoginScreen } from '../auth/LoginScreen';
import { SkinProvider } from '../skins/SkinProvider';
import { Toast } from '../Toast';
import { GalleryTopbar } from './GalleryTopbar';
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
  return (
    <SessionContext.Provider value={session}>
      <SkinProvider store={look.prefs} seed={look.seed}>
        <div className="app gal-top">
          <GalleryTopbar flush={look.prefs.flush} onSignIn={() => setSigningIn(true)} />
          <Page route={route} />
          <Toast key={toast.n} text={toast.text} ticked={toast.ticked} onDone={() => setToast((t) => ({ ...t, text: null }))} />
        </div>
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

/** The page at an address. So far each is its heading; what stands on it comes with the page. */
function Page({ route }: { route: GalleryRoute }) {
  const title = pageTitle(route);
  useTitle(title);
  return (
    <main className="gal-main">
      <PageHeading className="gal-title">{title ?? (route.page === 'file' ? 'File' : GALLERY_NAME)}</PageHeading>
    </main>
  );
}
