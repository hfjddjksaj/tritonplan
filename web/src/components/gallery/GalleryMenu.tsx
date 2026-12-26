import { useContext } from 'react';
import { BUG_REPORT_URL } from '../../lib/brand';
import type { Me } from '../../lib/cloud/api';
import { isPlainClick, OpenRoute } from '../../lib/gallery/nav';
import { signOut } from '../../lib/leave';
import { nav } from '../../lib/nav';
import { parseRoute, routePath, type GalleryRoute } from '../../lib/gallery/routes';
import { AccountMenuFrame } from '../AccountMenuFrame';
import { Bug, Palette } from '../icons';
import { MenuRow } from '../MenuRow';
import { AppearanceDialog } from '../skins/AppearanceDialog';
import { Upload } from './icons';
import { SceneryContext } from './Scene';
import { useSession } from './session';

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
  return (
    <AccountMenuFrame<'appearance'>
      me={me}
      gallery
      onFlash={(text) => say(text, true)}
      onSignOut={() => void signOut(flush).then(() => nav.assign(pageForAll()))}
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
      {(dialog, close) => dialog === 'appearance' && <AppearanceDialog place="gallery" meta={APPEARANCE} season={season} onClose={close} />}
    </AccountMenuFrame>
  );
}
