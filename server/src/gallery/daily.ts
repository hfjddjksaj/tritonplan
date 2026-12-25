import type { Db } from '../db/db';

const dayOf = (now: Date) => now.toISOString().slice(0, 10);

/** How often `what` has happened on this day, by UTC. Kept in the database, so that a restart does not begin anew. */
export function timesToday(db: Db, what: string, now: Date): number {
  const row = db.prepare('SELECT value FROM app_meta WHERE key = ?').get(what) as { value: string } | undefined;
  const [day, times] = row?.value.split(' ') ?? [];
  return day === dayOf(now) ? Number(times) : 0;
}

/** Counts one more. Only the last day with one is kept. */
export function countToday(db: Db, what: string, now: Date): void {
  db.prepare('INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').run(
    what,
    `${dayOf(now)} ${timesToday(db, what, now) + 1}`,
  );
}
