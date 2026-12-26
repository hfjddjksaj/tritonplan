import { useContext, useSyncExternalStore } from 'react';
import { BUG_REPORT_URL } from '../../lib/brand';
import type { Me } from '../../lib/cloud/api';
import { isPlainClick, OpenRoute } from '../../lib/gallery/nav';
import { signOut } from '../../lib/leave';
import { parseRoute, routePath, type GalleryRoute } from '../../lib/gallery/routes';
import { isUnsent } from '../../lib/gallery/upload-queue';
import { nav } from '../../lib/nav';
import { pluralize } from '../../lib/format';
import { AccountMenuFrame } from '../AccountMenuFrame';
import { Dialog } from '../Dialog';
import { Bug, Palette } from '../icons';
import { MenuRow } from '../MenuRow';
import { AppearanceDialog } from '../skins/AppearanceDialog';
import { Upload } from './icons';
import { SceneryContext } from './Scene';
import { useClearDesk, useDesk, useSession } from './session';

const UPLOADS: GalleryRoute = { page: 'uploads' };

const APPEARANCE =
  "A light seasonal backdrop. Automatic follows the seasons and switches for holidays; on a course's page it follows the quarter you're looking at.";

/** Signing out stays in the gallery, and on the page if that is for everybody. */
function pageForAll(): string {
  const route = parseRoute(window.location.pathname, window.location.search);
  return routePath(route.page === 'course' ? route : { page: 'home' });
}

/** The gallery's account menu: without what is only of use in the planner, and with one's uploads. */
export function GalleryMenu({ me, flush }: { me: Me; flush: () => Promise<void> }) {
  const { access, say } = useSession();
  const open = useContext(OpenRoute);
  const { season } = useContext(SceneryContext);
  const { queue } = useDesk();
  const clear = useClearDesk();
  function leave() {
    clear(); // first: the browser would ask whether to leave with files on their way, and theirs is not for the next one
    void signOut(flush).then(() => nav.assign(pageForAll()));
  }
  return (
    <AccountMenuFrame<'appearance' | 'leaving'>
      me={me}
      gallery
      onFlash={(text) => say(text, true)}
      onSignOut={(show) => (queue.busy() ? show('leaving') : leave())}
      onDeleted={clear}
      rows={(choose, show) => (
        <>
          {access && (
            <MenuRow
              icon={<Upload size={13} />}
              href={routePath(UPLOADS)}
              onClick={(e) => choose(() => {
                if (!isPlainClick(e)) return;
                e.preventDefault();
                open(UPLOADS);
              })()}
            >
              Your uploads
            </MenuRow>
          )}
          <MenuRow icon={<Palette size={13} />} onClick={show('appearance')}>
            Appearance
          </MenuRow>
          <div className="menu__div" role="separator" />
          <MenuRow icon={<Bug size={13} />} href={BUG_REPORT_URL} onClick={choose(() => {})}>
            Report a bug
          </MenuRow>
        </>
      )}
    >
      {(dialog, close) => (
        <>
          {dialog === 'appearance' && <AppearanceDialog place="gallery" meta={APPEARANCE} season={season} onClose={close} />}
          {dialog === 'leaving' && <LeavingDialog onLeave={leave} onClose={close} />}
        </>
      )}
    </AccountMenuFrame>
  );
}

/** Signing out stops what has not been uploaded yet, and nobody can go on with it. */
function LeavingDialog({ onLeave, onClose }: { onLeave: () => void; onClose: () => void }) {
  const { queue } = useDesk();
  const n = useSyncExternalStore(queue.subscribe, queue.items).filter(isUnsent).length;
  return (
    <Dialog
      label="Sign out now?"
      title="Sign out now?"
      meta={n
        ? `${n} ${pluralize(n, 'file')} ${pluralize(n, "isn't", "aren't")} uploaded yet. If you sign out, ${pluralize(n, 'it', 'they')} won't be added.`
        : 'Everything is uploaded now.'}
      onClose={onClose}
    >
      <div className="mappop__actions">
        <button type="button" className="btn btn--primary" onClick={onLeave}>Sign out</button>
        <button type="button" className="btn" onClick={onClose}>{n ? 'Keep uploading' : 'Stay signed in'}</button>
      </div>
    </Dialog>
  );
}
