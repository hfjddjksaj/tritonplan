import { normalizeEmail } from '../auth/users';
import { isUcsdDomain, whoByEmail, whoByGoogle } from '../auth/who';
import type { Config } from '../config';
import type { Db } from '../db/db';

interface Account {
  email: string;
  email_verified: 0 | 1;
  google_sub: string | null;
}

const account = (db: Db, userId: string) =>
  db.prepare('SELECT email, email_verified, google_sub FROM users WHERE id = ?').get(userId) as Account | undefined;

/**
 * Whether this account may open gallery files: somebody at UCSD has shown who they are in it, by a confirmed UCSD address or
 * with a UCSD Google account, and in no other account since. Nothing in the account's documents counts, not even an
 * enrollment appointment or a booked section: the browser sends those, so anyone can make them up.
 */
export function hasUcsdAccess(db: Db, userId: string): boolean {
  if (openCodes(db, userId).length) return true;
  // Its own address is enough while the person has it in no other account, such as once that one has been deleted.
  const own = ownCode(db, userId);
  if (own === null) return false;
  if (db.prepare(`SELECT 1 FROM ucsd_open WHERE who_sha256 = ?2 OR user_id IN (${SAME_PERSON})`).get(userId, own)) return false;
  openGallery(db, userId, [own]);
  return true;
}

/** By whom the gallery is open in this account. */
const openCodes = (db: Db, userId: string): string[] =>
  (db.prepare('SELECT who_sha256 FROM ucsd_open WHERE user_id = ?').all(userId) as { who_sha256: string }[]).map((row) => row.who_sha256);

/** Who a confirmed UCSD address says that this is. */
function ownCode(db: Db, userId: string): string | null {
  const user = account(db, userId);
  return user?.email_verified && isUcsdDomain(user.email) ? whoByEmail(user.email) : null;
}

/**
 * Makes this the one account that the gallery is open to for a person at UCSD, and closes it to the one before. `who` is
 * all that is known of them now, as codes of auth/who.ts. For use inside `tx`.
 */
export function openGallery(db: Db, userId: string, who: string[]): void {
  const know = db.prepare('INSERT OR IGNORE INTO ucsd_known (user_id, who_sha256) VALUES (?, ?)');
  for (const code of who) know.run(userId, code);
  const holder = db.prepare('SELECT user_id FROM ucsd_open WHERE who_sha256 = ?');
  const holders = who.map((code) => (holder.get(code) as { user_id: string } | undefined)?.user_id);
  if (holders.every((id) => id === userId)) return;
  const close = db.prepare('DELETE FROM ucsd_open WHERE user_id = ?');
  for (const id of [userId, ...holders]) if (id !== undefined) close.run(id);
  const open = db.prepare('INSERT OR IGNORE INTO ucsd_open (who_sha256, user_id) VALUES (?, ?)');
  for (const code of who) open.run(code, userId);
}

/**
 * The same by the account's own address, for whoever has just got in by a mail sent there or by the password. By whom it is
 * open in this account already stays: their Google account may have another address by now.
 */
export function openGalleryByAddress(db: Db, userId: string): void {
  const own = ownCode(db, userId);
  if (own !== null) openGallery(db, userId, [...new Set([own, ...openCodes(db, userId)])]);
}

/** For an account whose address has passed to somebody else: who the one before was is not who they are. */
export function forgetUcsd(db: Db, userId: string): void {
  db.prepare('DELETE FROM ucsd_open WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM ucsd_known WHERE user_id = ?').run(userId);
}

/** SQL: the account `?1` and every other one that has been the same person's. */
export const SAME_PERSON = `SELECT ?1 UNION
  SELECT b.user_id FROM ucsd_known a JOIN ucsd_known b ON b.who_sha256 = a.who_sha256 WHERE a.user_id = ?1`;

export function isOwner(db: Db, userId: string, cfg: Config): boolean {
  const owner = cfg.gallery.ownerEmail.trim().toLowerCase();
  const user = account(db, userId);
  // Verified only: anyone can sign up with the owner's address before confirming it.
  return !!owner && !!user?.email_verified && user.email.toLowerCase() === owner;
}

/** What a ban is kept under. Codes of who the person is, not of the account, so a new account does not lift it. */
export function identityHashes(db: Db, userId: string): string[] {
  const user = account(db, userId);
  if (!user) return [];
  const email = normalizeEmail(user.email);
  const known = db.prepare('SELECT who_sha256 FROM ucsd_known WHERE user_id = ?').all(userId) as { who_sha256: string }[];
  return [...new Set([
    ...(email ? [whoByEmail(email)] : []),
    ...(user.google_sub === null ? [] : [whoByGoogle(user.google_sub)]),
    ...known.map((row) => row.who_sha256),
  ])];
}

/** Takes identityHashes and not an account, so whoever took them earlier can still ask once the account is gone. */
export function isBanned(db: Db, hashes: string[]): boolean {
  const banned = db.prepare('SELECT 1 FROM gallery_banned WHERE who_sha256 = ?');
  return hashes.some((hash) => banned.get(hash) !== undefined);
}
