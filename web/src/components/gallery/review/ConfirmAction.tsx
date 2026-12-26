/** Before a file is deleted: what that means. Of one that may show somebody under 18, that it must not be. */
import type { OwnerAction } from '../../../lib/gallery/owner';
import { useLock } from '../../../hooks/useLock';
import { Dialog } from '../../Dialog';
import { Message } from '../../Field';
import { WarnTriangle } from '../../icons';

export const UNDER_18 = "If anyone in it could be under 18, don't delete it. Hide it and report it.";
/** So long the buttons of a dialog do nothing: a double click on what opened it is not an answer. */
export const DIALOG_LOCK_MS = 500;

const WORDS: Partial<Record<OwnerAction, { title: string; text: string; button: string }>> = {
  block: {
    title: 'Take down for good?',
    text: 'Its pages are deleted, and the same document is turned away from now on.',
    button: 'Take down for good',
  },
  remove: { title: 'Remove this file?', text: "It's deleted, but it may be uploaded again.", button: 'Remove' },
  refuse_ban: {
    title: "Refuse, and stop this person's uploads?",
    text: "The file is deleted, and whoever sent it can't add files any more, from a new account either. You aren't told who it is.",
    button: 'Refuse and stop uploads',
  },
  // Asked only of a file that may be explicit.
  refuse: { title: 'Refuse and delete it?', text: "It's deleted right away.", button: 'Refuse and delete' },
};

/** Under a sentence of a dialog, in red. */
export const Under18 = () => (
  <p className="callout callout--danger callout--note">
    <WarnTriangle size={14} />
    <span>{UNDER_18}</span>
  </p>
);

export function ConfirmAction({ action, explicit, out, error, onAct, onClose }: {
  action: OwnerAction;
  /** The file may have explicit images. */
  explicit: boolean;
  /** The action whose request is out. */
  out: OwnerAction | null;
  error: string | null;
  onAct: (action: OwnerAction) => void;
  onClose: () => void;
}): JSX.Element {
  const { title, text, button } = WORDS[action]!;
  const locked = useLock(DIALOG_LOCK_MS, `${action} ${explicit}`); // that it may be explicit can come up later
  /** A button that does something to the file. */
  const act = (does: OwnerAction, label: string, look = '') => (
    <button
      type="button"
      className={`btn${look}`}
      aria-busy={out === does || undefined}
      disabled={locked || (out !== null && out !== does)}
      onClick={(e) => {
        e.currentTarget.focus(); // before the others go off
        onAct(does);
      }}
    >
      {label}
    </button>
  );
  return (
    <Dialog label={title} className="gal-wide gal-decide" title={title} meta={text} busy={out !== null} onClose={onClose}>
      {explicit && <Under18 />}
      {error && <Message tone="error">{error}</Message>}
      <div className="mappop__actions">
        {action === 'refuse' && act('hide', 'Hide it instead')}
        {act(action, button, ' btn--danger')}
        {action !== 'refuse' && <button type="button" className="btn" disabled={out !== null} onClick={onClose}>Cancel</button>}
      </div>
    </Dialog>
  );
}
