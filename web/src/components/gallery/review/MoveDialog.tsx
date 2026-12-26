/** Puts a file under another course, quarter or name: the fields it was uploaded with, filled in. */
import { useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import type { GalleryPlacement } from '@triton/shared';
import { fileName } from '../../../lib/gallery/copy';
import type { FileView } from '../../../lib/gallery/file';
import { readTitle } from '../../../lib/gallery/file-check';
import { readDraft, type PlacementDraft, type PlacementProblems } from '../../../lib/gallery/placement';
import { Dialog } from '../../Dialog';
import { Field, Message } from '../../Field';
import { PlacementFields } from '../PlacementFields';

const TITLE = 'Change where it belongs';

export function MoveDialog({ file, busy, error, onSave, onClose }: {
  file: FileView;
  busy: boolean;
  error: string | null;
  onSave: (placement: GalleryPlacement) => void;
  onClose: () => void;
}): JSX.Element {
  const [draft, setDraft] = useState<PlacementDraft>({
    course: file.course, quarter: file.quarter, instructors: file.instructors, typing: '',
  });
  const [title, setTitle] = useState(file.title ?? '');
  /** Saved with something wrong. From then on that is said, until nothing is. */
  const [tried, setTried] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const saving = useRef<HTMLButtonElement>(null);
  const slides = file.kind === 'slides';

  function read(): GalleryPlacement | { problems: PlacementProblems & { title?: string } } {
    const place = readDraft(draft, new Date());
    const named = slides ? readTitle(title) : { title: null };
    if (!('problems' in place || 'problem' in named)) return { ...place, kind: file.kind, title: named.title };
    return { problems: { ...('problems' in place && place.problems), ...('problem' in named && { title: named.problem }) } };
  }
  const now = tried ? read() : null;
  const problems = now && 'problems' in now ? now.problems : {};

  function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const placement = read();
    if ('problems' in placement) {
      flushSync(() => setTried(true));
      return form.current!.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
    saving.current!.focus(); // before the fields go off
    onSave(placement);
  }

  return (
    <Dialog label={TITLE} className="gal-wide gal-question" title={TITLE} meta={fileName(file)} busy={busy} onClose={onClose}>
      <form ref={form} noValidate onSubmit={save}>
        <fieldset disabled={busy}>
          <div className="fields">
            <PlacementFields draft={draft} problems={problems} now={new Date()} onChange={setDraft} />
            {slides && <Field label="Title" error={problems.title} value={title} onChange={(e) => setTitle(e.target.value)} />}
          </div>
        </fieldset>
        {error && <Message tone="error">{error}</Message>}
        <div className="mappop__actions">
          <button ref={saving} type="submit" className="btn btn--primary" aria-busy={busy || undefined}>Save</button>
        </div>
      </form>
    </Dialog>
  );
}
