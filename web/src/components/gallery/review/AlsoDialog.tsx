/** After a file was hidden, taken down or allowed again: the same document elsewhere, each one to be decided about by itself. */
import { useEffect, useRef, useState } from 'react';
import type { GalleryKind } from '@triton/shared';
import { useLock } from '../../../hooks/useLock';
import { isShut } from '../../../lib/gallery/answers';
import { fileFrom, fileName, failedText } from '../../../lib/gallery/copy';
import { CHANGED, ownerPost, pressable, stillElsewhere, whatHappened, type Did, type Elsewhere, type OwnerAction } from '../../../lib/gallery/owner';
import { Dialog } from '../../Dialog';
import { Message } from '../../Field';
import { useSession } from '../session';
import { DIALOG_LOCK_MS, Under18 } from './ConfirmAction';

/** As long as after another file has been opened: under the pointer is now the button of the next one. */
const ROW_LOCK_MS = 1_000;

const WORDS: Partial<Record<OwnerAction, { title: string; button: string; look?: string }>> = {
  hide: { title: 'Hidden', button: 'Hide' },
  block: { title: 'Taken down', button: 'Take down', look: ' btn--danger' },
  remove: { title: 'Still taken down', button: 'Allow' },
};

/** The answer says which. */
export const elsewhereOf = (did: Did): Elsewhere[] => did.alsoShown ?? did.alsoBlocked ?? [];

export function AlsoDialog({ action, kind, files, explicit, onChanged, onClose }: {
  /** What was done, and is to be done with these. */
  action: OwnerAction;
  kind: GalleryKind;
  files: Elsewhere[];
  explicit: boolean;
  /** One of them is no longer what it was. */
  onChanged: () => void;
  /** Left alone, or none left: those that have not been done. */
  onClose: (left?: Elsewhere[]) => void;
}): JSX.Element {
  const { say, expired } = useSession();
  const { title, button, look = '' } = WORDS[action]!;
  const [left, setLeft] = useState(files);
  const [out, setOut] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const these = left.map((f) => f.id).join();
  const locked = useLock(ROW_LOCK_MS, these);
  // Closed by the second half of a double click, it would not come again, and nobody would know of the copies.
  const tooSoon = useLock(DIALOG_LOCK_MS, these);
  const close = () => { if (!tooSoon) onClose(left); };
  const busy = useRef(false);
  const done = useRef<string[]>([]);
  const list = useRef<HTMLUListElement>(null);
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);

  async function act(file: Elsewhere): Promise<void> {
    if (busy.current) return;
    busy.current = true;
    setOut(file.id);
    setError(null);
    const r = await ownerPost(`/files/${file.id}`, { action });
    busy.current = false;
    setOut(null);
    if (!r.ok && isShut(r)) {
      if (open.current) onClose();
      return void expired();
    }
    const changed = !r.ok && (r.status === 404 || r.status === 409);
    if (!r.ok && !changed) return open.current ? setError(failedText(r)) : say(failedText(r));
    onChanged();
    const line = r.ok ? whatHappened(action, r.body as Did) : CHANGED;
    if (!open.current) return say(line, r.ok);
    done.current.push(file.id);
    const found = r.ok ? elsewhereOf(r.body as Did) : [];
    const all = [...left, ...found.filter((f) => !left.some((l) => l.id === f.id))].filter((f) => !done.current.includes(f.id));
    // While there are rows the dialog says how it stands, and a line at the foot would lie over its button.
    if (!all.length) {
      say(line, r.ok);
      return onClose([]);
    }
    if (!r.ok) setError(line);
    list.current!.focus(); // the button goes, and the next one is not to be pressed by the same key
    setLeft(all);
  }

  const { fact, question } = stillElsewhere(action, kind, left.length);
  return (
    <Dialog label={title} className="gal-wide" title={title} meta={`${fact} ${question}`} busy={out !== null} onClose={close}>
      {explicit && action === 'block' && <Under18 />}
      <ul ref={list} className="gal-list gal-also" tabIndex={-1}>
        {left.map((file) => (
          <li key={file.id} className="prow">
            <div>
              <p className="gal-up__title">{fileName(file)}</p>
              <p className="gal-up__meta">{fileFrom(file)}</p>
            </div>
            <button
              type="button"
              className={`btn btn--sm${look}`}
              aria-label={`${button}: ${fileName(file)}, ${fileFrom(file)}`}
              aria-busy={out === file.id || undefined}
              {...pressable(locked || (out !== null && out !== file.id), () => void act(file))}
            >
              {button}
            </button>
          </li>
        ))}
      </ul>
      {error && <Message tone="error">{error}</Message>}
      <div className="mappop__actions">
        <button type="button" className="btn" {...pressable(tooSoon || out !== null, close)}>Leave them</button>
      </div>
    </Dialog>
  );
}
