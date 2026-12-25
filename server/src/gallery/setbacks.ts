// What fails here through no fault of a file is tried again, with a tick every two seconds. Not at once, as it can be
// 200 MB of pages to copy, and without a line in the log each time.

import type { Deps } from '../app';
import type { Db } from '../db/db';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** When something may be tried again, and when the log last had it. In memory: after a restart it is simply tried. */
const setbacks = new WeakMap<Db, Map<string, { again: number; logged: number }>>();

/** Whether `what` has not failed within the last minute. */
export function mayTry({ db, now }: Deps, what: string): boolean {
  return (setbacks.get(db)?.get(what)?.again ?? 0) <= now().getTime();
}

/** Puts `what` off for a minute, and calls `log` unless that was done within the hour. */
export function putOff({ db, now }: Deps, what: string, log: () => void): void {
  const at = now().getTime();
  const known = setbacks.get(db) ?? new Map<string, { again: number; logged: number }>();
  setbacks.set(db, known);
  for (const [other, { again }] of known) if (again <= at - HOUR) known.delete(other); // long over
  const before = known.get(what)?.logged;
  const due = before === undefined || at - before >= HOUR;
  if (due) log();
  known.set(what, { again: at + MINUTE, logged: due ? at : before });
}
