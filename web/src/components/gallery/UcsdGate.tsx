/**
 * What stands in front of files and uploads for whoever has no confirmed UCSD account: why, and the way to the check at
 * Google. It decides nothing. The server does, and says so in `/access`.
 */
import { useEffect, useState } from 'react';
import type { GalleryRoute } from '../../lib/gallery/routes';
import { leaveForCheck } from '../../lib/gallery/tab';
import { nav } from '../../lib/nav';
import { GoogleMark, LoginScreen } from '../auth/LoginScreen';
import { Dialog } from '../Dialog';
import { Message } from '../Field';
import { useSession } from './session';

const TITLE = 'UCSD account needed';
const NOT_PASSED = {
  'not-ucsd': "That Google account isn't from UCSD. Choose the one that ends in @ucsd.edu.",
  taken: 'That UCSD account has already confirmed another TritonPlan account.',
  failed: "Google didn't finish. Please try again.",
};
export type NotPassed = keyof typeof NOT_PASSED;

export interface Wanted {
  route: GalleryRoute;
  /** The address the check comes back to. */
  returnTo: string;
}

export function UcsdGate({ wanted: { route, returnTo }, failed, onReport, onClose }: {
  wanted: Wanted;
  /** How the last check went, if one has led here. */
  failed: NotPassed | null;
  /** To report the file instead, which takes no account. */
  onReport?: () => void;
  onClose: () => void;
}): JSX.Element {
  const { me, expired, signedIn, signOut } = useSession();
  // To another account, by its own password or Google: 'open' while the dialog for it is, 'done' once somebody has.
  const [signIn, setSignIn] = useState<'open' | 'done' | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (me) setSignIn((s) => s && 'done');
  }, [me]);

  if (signIn === 'open') {
    return <LoginScreen returnTo={returnTo} onSignedIn={() => void signedIn(returnTo)} dialog={{ onClose, delayed: false }} />;
  }

  // Somebody else's now, or nobody's: only an account that is signed in can have been refused for being another one.
  const why = signIn || (failed === 'taken' && !me) ? null : failed;
  const refused = why === 'taken' ? me : null;
  const file = route.page === 'file';
  const google = `/api/auth/google?for=ucsd&returnTo=${encodeURIComponent(returnTo)}`;
  const look = 'btn auth__wide auth__google';
  const text = (
    <>
      <GoogleMark />
      Continue with UCSD Google
    </>
  );

  // The UCSD account can only be signed in with: to this one it cannot be added any more.
  async function leaveThisAccount(then: () => void) {
    if (busy) return;
    setBusy(true);
    await signOut();
    then();
  }
  function toGoogle() {
    leaveForCheck(returnTo);
    nav.assign(google);
  }

  return (
    <Dialog
      label={TITLE}
      title={TITLE}
      meta={`Anyone can look through the list. ${file ? 'The files are' : 'Adding files is'} only for people at UCSD.`}
      onClose={onClose}
    >
      {why && <Message tone="error">{NOT_PASSED[why]}</Message>}
      <div className="mappop__actions">
        {refused ? (
          <button type="button" className={look} disabled={busy} onClick={() => void leaveThisAccount(toGoogle)}>{text}</button>
        ) : (
          <a className={look} href={google} onClick={() => leaveForCheck(returnTo)}>{text}</a>
        )}
      </div>
      <p className="mappop__hint gal-hint">
        {refused
          ? `Continuing signs you out of ${refused.email} and in with your UCSD account.`
          : `You'll come straight back to ${file ? 'this file' : 'the upload page'}.`}
      </p>
      {(!me || refused || onReport) && (
        <div className="mappop__foot">
          {refused ? (
            <p className="mappop__hint gal-hint">
              Rather use that other account?{' '}
              <button
                type="button"
                className="tlink"
                disabled={busy}
                onClick={() => void leaveThisAccount(() => {
                  setBusy(false);
                  setSignIn('open');
                  void expired();
                })}
              >
                Sign in
              </button>
            </p>
          ) : !me && (
            <p className="mappop__hint gal-hint">
              Already use TritonPlan with another email?{' '}
              <button type="button" className="tlink" onClick={() => setSignIn('open')}>Sign in</button>
            </p>
          )}
          {onReport && (
            <p className="mappop__hint gal-hint">
              Something wrong with this file? <button type="button" className="tlink" onClick={onReport}>Report it</button>. No account needed.
            </p>
          )}
        </div>
      )}
    </Dialog>
  );
}
