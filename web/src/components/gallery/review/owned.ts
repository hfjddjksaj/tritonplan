import { useEffect, useMemo, useState } from 'react';
import { useLock } from '../../../hooks/useLock';
import { forget, useAnswer } from '../../../lib/gallery/answers';
import type { FileState, FileView, useFile } from '../../../lib/gallery/file';
import { gist, QUEUE, type HeldFile, type OwnerQueue } from '../../../lib/gallery/owner';
import { useSession } from '../session';

/** So long after a file, or news of it, has come up its buttons do nothing: a second click was meant for what was there before. */
const FILE_LOCK_MS = 1_000;
const DELETED: (FileState | undefined)[] = ['refused', 'blocked', 'failed'];

/**
 * An open file as its owner has it on screen. `WhyHeld` says it and `OwnerActions` goes by it, so that what is approved is
 * what was there to be read. Only `useOwned` makes one.
 */
export interface Owned {
  /** It may have explicit images as soon as either the file or the list says so. */
  file: FileView;
  /** What the list says of it, while it is held. */
  held?: HeldFile;
  /** It is held, and the list has no room for it: what it is like is not known, so it cannot be approved yet. */
  unlisted: boolean;
  /** It may have explicit images, and still has its pages. */
  explicit: boolean;
  /** They are not explicit, or the owner has chosen to see them. */
  seen: boolean;
  /** None of its pages may be asked for. */
  withheld: boolean;
  /** Nothing can be pressed yet. */
  locked: boolean;
  /** The owner chooses to see its pages. For as long as it stays open. */
  show(): void;
}

/**
 * null: nothing is known of the file yet, or there is none. `opened`: what `useFile` says of it. `ended`: what is known
 * of one that has been taken down or refused, of which the server says nothing there.
 */
export function useOwned(id: string, { file: fetched, gone, sure }: ReturnType<typeof useFile>, ended?: FileView | null): Owned | null {
  const answer = fetched ?? ended ?? null;
  const { owner } = useSession();
  const { value: queue } = useAnswer<OwnerQueue>(owner ? QUEUE : null);
  const of = answer?.id ?? id;
  const row = queue?.held.find((f) => f.id === of);
  // What was said of it stays with it once it is out of the list, but not once it is no longer held: it may come to be
  // held again, for something else.
  const over = answer?.state !== undefined && answer.state !== 'held';
  const [last, setLast] = useState(row);
  if (over ? last : row ? row !== last : last && last.id !== of) setLast(over ? undefined : row);
  const known = row ?? last;

  const file = useMemo((): FileView | null => {
    // The list knows enough of it to begin with.
    const view = answer ?? (known ? { ...known, pages: known.pages ?? 0, sizes: [], state: 'held' as const } : null);
    return view?.state === 'held' && known?.reason === 'explicit' && view.reason !== 'explicit' ? { ...view, reason: 'explicit' } : view;
  }, [answer, known]);
  const isHeld = file?.state === 'held';
  const held = useMemo(
    () => (isHeld && known ? { ...known, reason: file.reason === 'explicit' ? 'explicit' : known.reason } : undefined),
    [isHeld, known, file?.reason],
  );
  const unlisted = isHeld && !known && queue !== null && queue.heldTotal > queue.held.length;

  // One of the two is from before.
  const apart = queue !== null && (row
    ? gone || (answer !== null && (answer.state !== 'held' || answer.reason !== row.reason))
    : answer?.state === 'held' && !known && !unlisted);
  useEffect(() => {
    if (!apart) return;
    forget(QUEUE);
    if (!gone) forget(`/files/${of}`);
  }, [apart, gone, of]);

  const [shown, setShown] = useState<string | null>(null);
  if (shown !== null && shown !== of) setShown(null);
  const deleted = DELETED.includes(file?.state);
  const explicit = file?.reason === 'explicit' && !deleted;
  const seen = !explicit || shown === of;
  const locked = useLock(FILE_LOCK_MS, answer && file && `${of} ${file.state} ${gist(file, held)}`);
  return file && {
    file, held, unlisted, explicit, seen, locked, withheld: !sure || !seen || deleted, show: () => setShown(of),
  };
}
