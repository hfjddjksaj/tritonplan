import { GALLERY_LIMITS } from '@triton/shared';
import type { Deps } from '../app';
import type { Db } from '../db/db';
import { galleryDigestMail } from '../mail/templates';
import { countToday, timesToday } from './daily';
import { logFailure } from './import';

const HOUR = 3_600_000;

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

/** How many files have waited for more than an hour to be converted: the converter does not run, or has no room. */
function countUnconverted({ db, now }: Deps): number {
  const ago = (hours: number) => new Date(now().getTime() - hours * HOUR).toISOString();
  // A file that is queued again and again looks as if it had just arrived. It arrives within three hours of its
  // announcement, so four are enough to tell.
  const { n } = db
    .prepare("SELECT COUNT(*) AS n FROM gallery_files WHERE state = 'converting' AND (updated_at < ? OR created_at < ?)")
    .get(ago(1), ago(4)) as { n: number };
  return n;
}

/** Whether uploads are refused for want of room. A disk that cannot be asked is in the log. */
function isDiskFull({ freeBytes }: Deps): boolean {
  try {
    return freeBytes() < GALLERY_LIMITS.minFreeBytes;
  } catch {
    return false;
  }
}

/**
 * Reminds the owner once a day of what waits for them. Held files are deleted after a month, and an open report may be
 * one that got no mail of its own. Nobody else would tell them either that the converter or the uploads stand still.
 */
export async function sendDigest(deps: Deps): Promise<void> {
  const waiting = { ...countWaiting(deps.db), unconverted: countUnconverted(deps), diskFull: isDiskFull(deps) };
  if (!Object.values(waiting).some(Boolean)) return;
  await mailOwner(deps, 'gallery_digest', 1, galleryDigestMail(waiting, `${deps.config.origin}/gallery/review`));
}
