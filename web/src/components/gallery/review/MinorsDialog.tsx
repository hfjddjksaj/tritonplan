/** What to do about a file that may show somebody under 18, in the words of the site's own instructions for it. */
import { useEffect, useRef } from 'react';
import { useLock } from '../../../hooks/useLock';
import { Dialog } from '../../Dialog';
import { Message } from '../../Field';
import { DIALOG_LOCK_MS } from './ConfirmAction';

const TITLE = 'If anyone in it could be under 18';
const STEPS = [
  "Don't open the pages again. Don't copy, download or send them.",
  "Don't delete the file. Hide it: then only you can open it, and nothing of it is deleted.",
  'Report it at report.cybertip.org, the CyberTipline of the National Center for Missing & Exploited Children. US law requires this.',
  'After the report, leave the file hidden. The law says how long it has to be kept: at present one year.',
];

export function MinorsDialog({ hidden, busy, error, onHide, onClose }: {
  /** It is hidden by now. The dialog stays, because the report is still to be made. */
  hidden: boolean;
  busy: boolean;
  error: string | null;
  /** null: there is nothing of it to hide. */
  onHide: (() => void) | null;
  onClose: () => void;
}): JSX.Element {
  const locked = useLock(DIALOG_LOCK_MS, 'open');
  const link = useRef<HTMLAnchorElement>(null);
  const was = useRef(hidden);
  useEffect(() => {
    if (hidden && !was.current) link.current!.focus(); // the button that hid it has gone
    was.current = hidden;
  }, [hidden]);
  return (
    <Dialog label={TITLE} className="gal-wide gal-decide" title={TITLE} busy={busy} onClose={onClose}>
      <ol className="gal-steps">
        {STEPS.map((step) => <li key={step}>{step}</li>)}
      </ol>
      {hidden && <Message tone="notice">It's hidden. Only you can open it.</Message>}
      {error && <Message tone="error">{error}</Message>}
      <div className="mappop__actions">
        {!hidden && onHide && (
          <button
            type="button"
            className="btn btn--primary"
            aria-busy={busy || undefined}
            disabled={locked}
            onClick={(e) => {
              e.currentTarget.focus();
              onHide();
            }}
          >
            Hide this file
          </button>
        )}
        <a ref={link} className="btn" href="https://report.cybertip.org" target="_blank" rel="noopener noreferrer">
          Open report.cybertip.org
        </a>
      </div>
    </Dialog>
  );
}
