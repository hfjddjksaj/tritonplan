import type { Deps } from '../app';
import type { Db } from '../db/db';
import { galleryDigestMail } from '../mail/templates';
import { countToday, timesToday } from './daily';
import { logFailure } from './import';

/**
 * Writes to the owner, at most `perDay` times a day for each `what`. Sign-up and password mails share the sender's
 * daily limit, so it counts before it sends: one that fails is not tried again.
 */
export async function mailOwner(
  { db, config, mailer, now }: Deps,
  what: string,
  perDay: number,
  mail: { subject: string; text: string },
): Promise<void> {
  const to = config.gallery.ownerEmail.trim();
  const at = now();
  if (!to || timesToday(db, what, at) >= perDay) return;
  countToday(db, what, at);
  try {
    await mailer.send({ to, ...mail });
  } catch (e) {
    logFailure(what, e);
  }
}

/** How much waits for the owner. */
export const countWaiting = (db: Db) =>
  db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM gallery_files WHERE state = 'held') AS held,
              (SELECT COUNT(*) FROM gallery_reports WHERE closed_at IS NULL) AS reports`,
    )
    .get() as { held: number; reports: number };

/**
 * Reminds the owner once a day of what waits for them. Held files are deleted after a month, and an open report may be
 * one that got no mail of its own.
 */
export async function sendDigest(deps: Deps): Promise<void> {
  const { held, reports } = countWaiting(deps.db);
  if (held || reports) await mailOwner(deps, 'gallery_digest', 1, galleryDigestMail(held, reports, `${deps.config.origin}/gallery/review`));
}
