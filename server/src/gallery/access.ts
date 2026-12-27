import { sha256Hex } from '../auth/tokens';
import { normalizeEmail } from '../auth/users';
import type { Config } from '../config';
import type { Db } from '../db/db';

interface Account {
  email: string;
  email_verified: 0 | 1;
  google_sub: string | null;
  ucsd_sub: string | null;
  ucsd_open: 0 | 1;
}

const account = (db: Db, userId: string) =>
  db.prepare('SELECT email, email_verified, google_sub, ucsd_sub, ucsd_open FROM users WHERE id = ?').get(userId) as Account | undefined;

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
  return !!account(db, userId)?.ucsd_open;
}

/**
 * Makes this the one account that the gallery is open to for a UCSD Google account. It closes to the one it was open to
 * before, which keeps the ID: a ban on either of them is to reach the person behind both. For use inside `tx`.
 */
export function openGallery(db: Db, userId: string, ucsdSub: string): void {
  db.prepare('UPDATE users SET ucsd_open = 0 WHERE ucsd_sub = ? AND id <> ?').run(ucsdSub, userId);
  db.prepare('UPDATE users SET ucsd_sub = ?, ucsd_open = 1 WHERE id = ?').run(ucsdSub, userId);
}

/** The same for an ordinary sign-in with that Google account, which takes the gallery from no other account. */
export function openGalleryIfFree(db: Db, userId: string, ucsdSub: string): void {
  const taken = db.prepare('SELECT 1 FROM users WHERE ucsd_sub = ? AND ucsd_open = 1').get(ucsdSub);
  if (!taken && !hasUcsdAccess(db, userId)) openGallery(db, userId, ucsdSub);
}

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
  const subs = [...new Set([user.google_sub, user.ucsd_sub])].filter((sub) => sub !== null);
  return [...(email ? [`email:${email}`] : []), ...subs.map((sub) => `google:${sub}`)].map(sha256Hex);
}

/** Takes identityHashes and not an account, so whoever took them earlier can still ask once the account is gone. */
export function isBanned(db: Db, hashes: string[]): boolean {
  const banned = db.prepare('SELECT 1 FROM gallery_banned WHERE who_sha256 = ?');
  return hashes.some((hash) => banned.get(hash) !== undefined);
}
