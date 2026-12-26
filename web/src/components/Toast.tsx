import { useEffect, useRef } from 'react';
import { Check } from './icons';

const TOAST_MS = 2600;

/** The line that comes up at the foot of a page and goes by itself. It says one thing at a time: `text`, or nothing. */
export function Toast({
  text,
  ticked,
  onDone,
  ms = TOAST_MS,
}: {
  text: string | null;
  /** Good news: a tick beside it. */
  ticked: boolean;
  /** Its time is up. */
  onDone: () => void;
  /** That is how long it has. */
  ms?: number;
}) {
  // The latest one, so that a page that renders again does not start the time over.
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!text) return;
    const t = setTimeout(() => done.current(), ms);
    return () => clearTimeout(t);
  }, [text]);
  if (!text) return null;
  return (
    <div className="toast" role="status">
      {ticked && <Check size={16} className="toast__check" />} {text}
    </div>
  );
}
