import { GalleryLink } from '../../lib/gallery/nav';
import type { GalleryRoute } from '../../lib/gallery/routes';
import { pluralize } from '../../lib/format';
import { saveBeforeLeaving } from '../../lib/leave';
import { BrandSwitch } from '../BrandSwitch';
import { GalleryMenu } from './GalleryMenu';
import { Upload } from './icons';
import { useQuestions, useSession } from './session';

/** The planner's bar with what the gallery needs in it: Review for its owner, Upload, and whose account this is. */
export function GalleryTopbar({
  route,
  course,
  flush,
  onSignIn,
}: {
  /** The page on screen. */
  route: GalleryRoute;
  /** The course it is about, which an upload is then for. */
  course: string | null;
  /** Sends a look that is not saved yet. */
  flush: () => Promise<void>;
  onSignIn: () => void;
}) {
  const { me, owner, waiting } = useSession();
  const questions = useQuestions();
  // Gold is for what one may want to do next, which is no longer that where one has come to do something.
  const reading = route.page === 'home' || route.page === 'course' || route.page === 'file';
  return (
    <header className="topbar">
      <BrandSwitch at="gallery" gallery beforeLeaving={() => saveBeforeLeaving(flush)} />

      <div className="topbar__spacer" />

      <div className="topbar__actions">
        {owner && (
          <GalleryLink
            to={{ page: 'review', tab: 'held', id: null }}
            className="btn btn--sm"
            aria-current={route.page === 'review' ? 'page' : undefined}
            aria-label={waiting ? `Review, ${waiting} waiting` : undefined}
          >
            Review {waiting > 0 && <span className="tab__badge">{waiting}</span>}
          </GalleryLink>
        )}
        <GalleryLink
          to={{ page: 'upload', course }}
          className={`btn btn--sm${reading ? ' btn--primary' : ''}`}
          aria-current={route.page === 'upload' ? 'page' : undefined}
          aria-label={questions ? `Upload, ${questions} ${pluralize(questions, 'question')} for you` : undefined}
        >
          <Upload size={15} /> Upload {questions > 0 && <span className="tab__badge">{questions}</span>}
        </GalleryLink>
      </div>

      {me ? (
        // Another account is another menu: nothing that was open in the first one's goes over.
        <GalleryMenu key={me.email} me={me} flush={flush} />
      ) : (
        <button type="button" className="btn btn--sm" onClick={onSignIn}>
          Sign in
        </button>
      )}
    </header>
  );
}
