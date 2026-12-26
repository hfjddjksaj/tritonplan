/** Over the pages of a file: why it is held, and, where it may have explicit images, how one comes to see them. */
import { UNLISTED, whyHeld } from '../../../lib/gallery/owner';
import { Eye } from '../../icons';
import type { Owned } from './owned';
import '../../../styles/review.css';

/** Nothing, for a file that there is nothing of this to say about. */
export function WhyHeld({ owned: { file, held, unlisted, explicit, seen, locked, show }, onShow, onWhatToDo }: {
  owned: Owned;
  /** The owner has chosen to see its pages. */
  onShow: () => void;
  onWhatToDo: () => void;
}): JSX.Element | null {
  if (file.state === 'checking') {
    return <div className="callout gal-why"><p className="callout__text">Claude is checking it. Its pages come up once that's done.</p></div>;
  }
  const isHeld = file.state === 'held';
  if (!isHeld && !explicit) return null;
  // Without the list only its reason is known.
  const { lead, long } = whyHeld(held ?? { ...file, reason: file.reason ?? null, fromSame: 0, like: null }, seen);
  return (
    <div className="callout gal-why">
      {/* A hidden one keeps its reason. */}
      <p className="callout__text">
        <strong>{isHeld ? lead : 'May have explicit images.'}</strong> {long}{unlisted && ` ${UNLISTED}`}
      </p>
      {explicit && (
        <>
          {!seen && (
            <div className="callout__actions">
              <button
                type="button"
                className="btn btn--sm"
                disabled={locked}
                onClick={() => {
                  show();
                  onShow();
                }}
              >
                <Eye size={14} aria-hidden="true" /> Show pages
              </button>
            </div>
          )}
          <p className="callout__hint">
            If anyone in them could be under 18: don't open them and don't delete them. Hide the file and report it to
            NCMEC. <button type="button" className="tlink" onClick={onWhatToDo}>What to do</button>
          </p>
        </>
      )}
    </div>
  );
}
