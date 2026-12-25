import type { Config } from '../config';
import type { Db } from '../db/db';

interface Account {
  email: string;
  email_verified: 0 | 1;
  ucsd_ok_at: string | null;
  ucsd_sub: string | null;
}

const account = (db: Db, userId: string) =>
  db.prepare('SELECT email, email_verified, ucsd_ok_at, ucsd_sub FROM users WHERE id = ?').get(userId) as Account | undefined;

const nonEmptyArray = (v: unknown) => Array.isArray(v) && v.length > 0;

/**
 * What only TSS could have given this account: an enrollment appointment, or a booked or waitlisted section.
 * Not `bookedOn`, which can arrive with a plan someone else shared. Clients write these documents, so any JSON can be in them.
 */
function hasTssEvidence(db: Db, userId: string): boolean {
  const appt = db.prepare("SELECT data FROM user_docs WHERE user_id = ? AND kind = 'appt'").get(userId) as { data: string } | undefined;
  if (appt && nonEmptyArray(JSON.parse(appt.data))) return true;
  const terms = db.prepare('SELECT data FROM term_docs WHERE user_id = ?').all(userId) as { data: string }[];
  return terms.some(({ data }) => {
    const doc = JSON.parse(data) as { bookedAuto?: unknown; waitlistedAuto?: unknown } | null;
    return nonEmptyArray(doc?.bookedAuto) || nonEmptyArray(doc?.waitlistedAuto);
  });
}

/** Whether this account may open gallery files. */
export function hasUcsdAccess(db: Db, userId: string, now: Date): boolean {
  const user = account(db, userId);
  if (!user) return false;
  if (user.ucsd_ok_at || user.ucsd_sub) return true;
  const domain = user.email.slice(user.email.lastIndexOf('@') + 1).toLowerCase();
  if (user.email_verified && (domain === 'ucsd.edu' || domain.endsWith('.ucsd.edu'))) return true;
  if (!hasTssEvidence(db, userId)) return false;
  // Recorded so that clearing a term or an appointment later does not take the access away.
  db.prepare('UPDATE users SET ucsd_ok_at = ? WHERE id = ?').run(now.toISOString(), userId);
  return true;
}

export function isOwner(db: Db, userId: string, cfg: Config): boolean {
  const owner = cfg.gallery.ownerEmail.trim().toLowerCase();
  const user = account(db, userId);
  // Verified only: anyone can sign up with the owner's address before confirming it.
  return !!owner && !!user?.email_verified && user.email.toLowerCase() === owner;
}
