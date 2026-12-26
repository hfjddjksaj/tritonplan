/** Over the pages of a file: why it is held, and, where it may have explicit images, how one comes to see them. */
import { whyHeld, type HeldFile } from '../../../lib/gallery/owner';
import type { FileView } from '../../../lib/gallery/file';
import { Eye } from '../../icons';
import '../../../styles/review.css';

export function WhyHeld({ file, held, seen, locked, onShow, onWhatToDo }: {
  file: FileView;
  /** What the list says of it. Without that only its reason is known. */
  held?: HeldFile;
  /** Its pages are on screen. */
  seen: boolean;
  /** They cannot be asked for yet. */
  locked: boolean;
  onShow: () => void;
  onWhatToDo: () => void;
}): JSX.Element {
  const { lead, long } = whyHeld(held ?? { ...file, reason: file.reason ?? null, fromSame: 0, like: null }, seen);
  const explicit = (held ?? file).reason === 'explicit';
  return (
    <div className="callout gal-why">
      {/* A hidden one keeps its reason. */}
      <p className="callout__text"><strong>{file.state === 'held' ? lead : 'May have explicit images.'}</strong> {long}</p>
      {explicit && (
        <>
          {!seen && (
            <div className="callout__actions">
              <button type="button" className="btn btn--sm" disabled={locked} onClick={onShow}>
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
