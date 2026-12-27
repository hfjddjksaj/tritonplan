import { sha256Hex } from '../auth/tokens';
import { normalizeEmail } from '../auth/users';
import type { Config } from '../config';
import type { Db } from '../db/db';

interface Account {
  email: string;
  email_verified: 0 | 1;
  google_sub: string | null;
  ucsd_sub: string | null;
}

const account = (db: Db, userId: string) =>
  db.prepare('SELECT email, email_verified, google_sub, ucsd_sub FROM users WHERE id = ?').get(userId) as Account | undefined;

/** Whether an address, or a bare domain, is UCSD's. */
export function isUcsdDomain(value: string): boolean {
  const domain = value.slice(value.lastIndexOf('@') + 1).toLowerCase();
  return domain === 'ucsd.edu' || domain.endsWith('.ucsd.edu');
}

/**
 * Whether this account may open gallery files: a UCSD Google account has confirmed it, and no other one since. A UCSD
 * address does not count: `me+1@ucsd.edu` and `me+2@ucsd.edu` reach the same person. Nothing in the account's documents
 * does either, not even an enrollment appointment or a booked section: the browser sends those, so anyone can make them up.
 */
export function hasUcsdAccess(db: Db, userId: string): boolean {
  return (account(db, userId)?.ucsd_sub ?? null) !== null;
}

/** Keeps in mind that this UCSD Google account is one of the person's. It outlasts their access. */
const remember = (db: Db, userId: string, ucsdSub: string) =>
  db.prepare('INSERT OR IGNORE INTO ucsd_checks (user_id, sub) VALUES (?, ?)').run(userId, ucsdSub);

/**
 * Makes this the one account that the gallery is open to for a UCSD Google account, and closes it to the one before. For
 * use inside `tx`.
 */
export function openGallery(db: Db, userId: string, ucsdSub: string): void {
  remember(db, userId, ucsdSub);
  db.prepare('UPDATE users SET ucsd_sub = NULL WHERE ucsd_sub = ?').run(ucsdSub);
  db.prepare('UPDATE users SET ucsd_sub = ? WHERE id = ?').run(ucsdSub, userId);
}

/** The same for an ordinary sign-in with that Google account, which takes the gallery from no other account. */
export function openGalleryIfFree(db: Db, userId: string, ucsdSub: string): void {
  remember(db, userId, ucsdSub);
  const taken = db.prepare('SELECT 1 FROM users WHERE ucsd_sub = ?').get(ucsdSub);
  if (!taken && !hasUcsdAccess(db, userId)) openGallery(db, userId, ucsdSub);
}

/** For an account whose address has passed to somebody else: what the one before confirmed is not theirs. */
export function forgetUcsd(db: Db, userId: string): void {
  db.prepare('UPDATE users SET ucsd_sub = NULL WHERE id = ?').run(userId);
  db.prepare('DELETE FROM ucsd_checks WHERE user_id = ?').run(userId);
}

/** SQL: the account `?1` and every other one that a UCSD Google account of theirs has confirmed. */
export const SAME_PERSON = `SELECT ?1 UNION
  SELECT b.user_id FROM ucsd_checks a JOIN ucsd_checks b ON b.sub = a.sub WHERE a.user_id = ?1`;

export function isOwner(db: Db, userId: string, cfg: Config): boolean {
  const owner = cfg.gallery.ownerEmail.trim().toLowerCase();
  const user = account(db, userId);
  // Verified only: anyone can sign up with the owner's address before confirming it.
  return !!owner && !!user?.email_verified && user.email.toLowerCase() === owner;
}

/** What a ban is kept under. Hashes of who the person is, not of the account, so a new account does not lift it. */
export function identityHashes(db: Db, userId: string): string[] {
  const user = account(db, userId);
  if (!user) return [];
  const email = normalizeEmail(user.email);
  const checks = db.prepare('SELECT sub FROM ucsd_checks WHERE user_id = ? ORDER BY sub').all(userId) as { sub: string }[];
  const subs = new Set([...(user.google_sub === null ? [] : [user.google_sub]), ...checks.map(({ sub }) => sub)]);
  return [...(email ? [`email:${email}`] : []), ...[...subs].map((sub) => `google:${sub}`)].map(sha256Hex);
}

/** Takes identityHashes and not an account, so whoever took them earlier can still ask once the account is gone. */
export function isBanned(db: Db, hashes: string[]): boolean {
  const banned = db.prepare('SELECT 1 FROM gallery_banned WHERE who_sha256 = ?');
  return hashes.some((hash) => banned.get(hash) !== undefined);
}
