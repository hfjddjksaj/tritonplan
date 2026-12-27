/**
 * What stands in front of files and uploads for whoever has not shown that they are at UCSD: why, and the way to the check at
 * Google. It decides nothing. The server does, and says so in `/access`.
 */
import { useEffect, useState } from 'react';
import type { GalleryRoute } from '../../lib/gallery/routes';
import { leaveForCheck } from '../../lib/gallery/tab';
import { GoogleMark, LoginScreen } from '../auth/LoginScreen';
import { Dialog } from '../Dialog';
import { Message } from '../Field';
import { useSession } from './session';

const TITLE = 'UCSD account needed';
const NOT_PASSED = {
  'not-ucsd': "That Google account isn't from UCSD. Choose the one that ends in @ucsd.edu.",
  failed: "Google didn't finish. Please try again.",
};
/** Whoever comes back to another one of theirs has to show it again, and is not to wonder why. */
const ONE_ACCOUNT = 'Each UCSD account opens the gallery for one TritonPlan account, the last one you signed in to or confirmed with it.';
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
  const { me, signedIn } = useSession();
  // To another account, by its own password or Google: 'open' while the dialog for it is, 'done' once somebody has.
  const [signIn, setSignIn] = useState<'open' | 'done' | null>(null);
  useEffect(() => {
    if (me) setSignIn((s) => s && 'done');
  }, [me]);

  if (signIn === 'open') {
    return <LoginScreen returnTo={returnTo} onSignedIn={() => void signedIn(returnTo)} dialog={{ onClose, delayed: false }} />;
  }

  const why = signIn ? null : failed; // somebody else's by now
  const file = route.page === 'file';
  const google = `/api/auth/google?for=ucsd&returnTo=${encodeURIComponent(returnTo)}`;

  return (
    <Dialog
      label={TITLE}
      title={TITLE}
      meta={`Anyone can look through the list. ${file ? 'The files are' : 'Adding files is'} only for people at UCSD.`}
      onClose={onClose}
    >
      {why && <Message tone="error">{NOT_PASSED[why]}</Message>}
      <div className="mappop__actions">
        <a className="btn auth__wide auth__google" href={google} onClick={() => leaveForCheck(returnTo)}>
          <GoogleMark />
          Continue with UCSD Google
        </a>
      </div>
      <p className="mappop__hint gal-hint">
        {`You'll come straight back to ${file ? 'this file' : 'the upload page'}. ${ONE_ACCOUNT}`}
      </p>
      {(!me || onReport) && (
        <div className="mappop__foot">
          {!me && (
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
