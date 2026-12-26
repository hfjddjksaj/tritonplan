// Tells a student, once, that the calendar has skins, and where to change or turn them off. App decides when.
import { useIsMobile } from '../../hooks/useIsMobile';
import { Dialog } from '../Dialog';
import { Palette } from '../icons';
import { SkinPreview } from './SkinPreview';
import { useSkin } from './SkinProvider';

export function SkinsNews({ initial, onClose, onOpenAppearance }: {
  /** The letter on the student's account button, so that the text can point at it. */
  initial: string;
  onClose: () => void;
  onOpenAppearance: () => void;
}) {
  const skin = useSkin()?.skin ?? null;
  const isMobile = useIsMobile();
  return (
    <Dialog
      label="Skins are here"
      className="skindlg"
      onClose={onClose}
      eyebrow="New"
      title="Skins are here"
      meta="Your calendar now has a light backdrop that changes with the seasons and holidays."
    >
      {skin && <SkinPreview desktop={!isMobile} />}
      <p className="skinnews__how">
        To pick another skin or turn it off, click your account{' '}
        <span className="acctbtn__initial" aria-hidden="true">{initial}</span> at the top right, then{' '}
        <Palette size={13} /> <strong>Appearance</strong>.
      </p>
      <div className="mappop__actions">
        <button type="button" className="btn btn--sm btn--primary" onClick={onClose}>
          Got it
        </button>
        <button type="button" className="btn btn--sm" onClick={onOpenAppearance}>
          Open Appearance
        </button>
      </div>
    </Dialog>
  );
}
