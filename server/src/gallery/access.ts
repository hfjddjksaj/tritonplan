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
 * Whether this account may open gallery files: its verified address is UCSD's, or its holder has signed in to a UCSD
 * Google account once (`ucsd_sub`). Nothing in the account's documents counts, not even an enrollment appointment or a
 * booked section: the browser sends those, so anyone can make them up.
 */
export function hasUcsdAccess(db: Db, userId: string): boolean {
  const user = account(db, userId);
  return !!user && (user.ucsd_sub !== null || (!!user.email_verified && isUcsdDomain(user.email)));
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
  const subs = [user.google_sub, user.ucsd_sub].filter((sub) => sub !== null);
  return [...(email ? [`email:${email}`] : []), ...subs.map((sub) => `google:${sub}`)].map(sha256Hex);
}

/** Takes identityHashes and not an account, so whoever took them earlier can still ask once the account is gone. */
export function isBanned(db: Db, hashes: string[]): boolean {
  const banned = db.prepare('SELECT 1 FROM gallery_banned WHERE who_sha256 = ?');
  return hashes.some((hash) => banned.get(hash) !== undefined);
}
