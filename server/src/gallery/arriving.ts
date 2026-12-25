import type { Readable } from 'node:stream';
import type { Db } from '../db/db';

interface Arriving {
  body: Readable;
  bytes: number;
  userId: string;
}

const byDb = new WeakMap<Db, Map<string, Arriving>>();

/** The files arriving or being queued now, by id. In memory is enough: a restart ends their connections too. */
export function arrivalsOf(db: Db): Map<string, Arriving> {
  const arrivals = byDb.get(db) ?? new Map<string, Arriving>();
  byDb.set(db, arrivals);
  return arrivals;
}
