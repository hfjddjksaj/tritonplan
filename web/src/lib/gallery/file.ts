/** A file that is open: what the server says of it, and how it stays on screen while that is asked for again. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GalleryKind } from '@triton/shared';
import { useSession } from '../../components/gallery/session';
import { forget, useAnswer, type Failed } from './answers';
import type { Stopped } from './page-loader';

export type FileState = 'checking' | 'held' | 'asking' | 'shown' | 'hidden' | 'blocked' | 'refused' | 'failed';
/** The answer to /files/<id>. */
export interface FileView {
  /** Another than was asked for when that one has been replaced by a better copy. */
  id: string;
  course: string;
  quarter: string;
  kind: GalleryKind;
  title: string | null;
  instructors: string[];
  pages: number;
  /** Width and height of each page's image. Empty for a file from before they were kept. */
  sizes: [number, number][];
  addedOn: string;
  /** This and `reason` are for the gallery's owner alone. */
  state?: FileState;
  reason?: string | null;
}

/** How often it is asked whether Claude is done with a file that is open. */
const CHECKING_MS = 5_000;
/** The longest between two times of asking, while no answer comes. */
const SLOWEST_MS = 60_000;

/**
 * The file at an address. What is there stays on screen while it is asked for again, also when the session has ended
 * meanwhile: the check stands over it then, and for another account the page is loaded anew.
 * `gone`: it is not in the gallery, or no longer. `onStopped` is for `Pages`: it finds out why no more pages come.
 * `sure`: its pages may be asked for, as far as its state goes. For everybody but the owner that is so once there is a file.
 * The owner can also open one that Claude has looked at again since it was here last, and may have found explicit: what was
 * known of it then is not enough, nor is it while Claude looks.
 */
export function useFile(id: string): {
  file: FileView | null;
  sure: boolean;
  gone: boolean;
  /** Why it cannot be shown, while there is nothing to show, or nothing but what the owner had of it before. */
  failed: Failed | null;
  again(): void;
  onStopped(why: Stopped, goOn: () => void): void;
} {
  const session = useSession();
  const { access } = session;
  const path = `/files/${id}`;
  const { value, anew, failed, again } = useAnswer<FileView>(access ? path : null);
  const [last, setLast] = useState(value);
  const gone = failed?.status === 404;
  if (value ? value !== last : gone && last) setLast(value);
  const file = value ?? (last?.id === id && !gone ? last : null);

  /** The file that has been answered since it was opened. */
  const [told, setTold] = useState<string | null>(null);
  if (anew ? told !== id : told !== null && told !== id) setTold(anew ? id : null);
  const old = file?.state !== undefined && told !== id;
  useEffect(() => {
    if (old) forget(path);
  }, [old, path]);
  const checking = file?.state === 'checking';
  const lastFailure = useRef(failed);
  lastFailure.current = failed;
  useEffect(() => {
    if (!checking) return;
    let timer: ReturnType<typeof setTimeout>;
    let apart = CHECKING_MS;
    const wait = () => {
      const failure = lastFailure.current;
      apart = failure ? Math.min(apart * 2, SLOWEST_MS) : CHECKING_MS;
      // A refusal for too many requests says for how long.
      const ms = failure?.status === 429 ? Math.max(apart, (failure.retryAfter ?? 0) * 1000) : apart;
      timer = setTimeout(() => {
        if (document.visibilityState !== 'hidden') again();
        wait();
      }, ms);
    };
    wait();
    return () => clearTimeout(timer);
  }, [checking, failed, again]);

  const expired = useRef(session.expired);
  expired.current = session.expired;
  const refused = failed?.status === 401 || failed?.status === 403;
  /** A refusal that is none of the account: it may, as far as anybody can tell. */
  const [odd, setOdd] = useState<Failed | null>(null);
  useEffect(() => {
    if (refused) void expired.current().then(() => setOdd(failed));
  }, [refused, failed]);

  const goOn = useRef<(() => void) | null>(null);
  const failing = useRef(false);
  failing.current = failed !== null;
  const onStopped = useCallback(({ why }: Stopped, go: () => void) => {
    if (why === 'too-many') return; // they are told, and try again themselves
    const askAnew = () => {
      goOn.current = go;
      forget(path);
      // It has failed before: the same failure again would be no news, and nobody would hear of it.
      if (failing.current) go();
    };
    if (why === 'gone') askAnew();
    else void expired.current().then(askAnew);
  }, [path]);
  // Once the file has been answered anew, whatever the answer: pages that still do not come say so themselves.
  useEffect(() => {
    if (!value && !failed) return;
    goOn.current?.();
    goOn.current = null;
  }, [value, failed]);

  return {
    file,
    sure: file !== null && !old && !checking,
    gone,
    failed: (file && !old) || gone || (refused && odd !== failed) ? null : failed,
    again,
    onStopped,
  };
}
