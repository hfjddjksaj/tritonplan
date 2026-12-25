import { describe, expect, test } from 'vitest';
import { sha256Hex } from '../auth/tokens';
import { createUser } from '../auth/users';
import type { Db } from '../db/db';
import { testDeps } from '../test-helpers';
import { hasUcsdAccess, identityHashes, isBanned, isOwner } from './access';

const now = new Date('2026-01-15T12:00:00.000Z');

function account(email = 'someone@gmail.com', verified = true) {
  const { db, config } = testDeps();
  const { id } = createUser(db, { email, verified }, now);
  return { db, config, id };
}

describe('hasUcsdAccess', () => {
  test.each([
    ['a@ucsd.edu', true, true],
    ['b@eng.ucsd.edu', true, true],
    ['c@ucsd.edu', false, false],
    ['d@notucsd.edu', true, false],
    ['e@ucsd.edu.evil.com', true, false],
  ])('%s, verified %s, is %s', (email, verified, expected) => {
    const { db, id } = account(email, verified);
    expect(hasUcsdAccess(db, id)).toBe(expected);
  });

  test('a personal account has it once a UCSD Google account has checked it', () => {
    const { db, id } = account();
    expect(hasUcsdAccess(db, id)).toBe(false);
    db.prepare("UPDATE users SET ucsd_sub = 'x' WHERE id = ?").run(id);
    expect(hasUcsdAccess(db, id)).toBe(true);
  });

  test('what the browser stores in the account is no evidence, whatever it says', () => {
    const { db, id } = account();
    const at = now.toISOString();
    const pass = { termKey: '2026|3', passes: [{ start: at }] };
    db.prepare("INSERT INTO user_docs (user_id, kind, data, updated_at) VALUES (?, 'appt', ?, ?)").run(id, JSON.stringify([pass]), at);
    const marks = { bookedAuto: ['CSE-012'], waitlistedAuto: ['MATH-020C'], bookedOn: ['PHYS-002A'] };
    db.prepare('INSERT INTO term_docs (user_id, term_key, version, data, updated_at) VALUES (?, ?, 1, ?, ?)').run(id, '2026|3', JSON.stringify(marks), at);
    expect(hasUcsdAccess(db, id)).toBe(false);
  });

  test('no such account is no', () => {
    const { db } = account();
    expect(hasUcsdAccess(db, 'nobody')).toBe(false);
  });
});

describe('isOwner', () => {
  test('only the verified account with the owner address, ignoring case', () => {
    const { db, config, id } = account('owner@ucsd.edu');
    const other = createUser(db, { email: 'other@ucsd.edu', verified: true }, now);
    const cfg = { ...config, gallery: { ...config.gallery, ownerEmail: ' Owner@UCSD.edu ' } };
    expect(isOwner(db, id, cfg)).toBe(true);
    expect(isOwner(db, other.id, cfg)).toBe(false);
    expect(isOwner(db, 'nobody', cfg)).toBe(false);
  });

  test('an unverified account with that address is not the owner', () => {
    const { db, config, id } = account('owner@ucsd.edu', false);
    expect(isOwner(db, id, config)).toBe(false);
  });

  test('nobody is the owner when no address is configured', () => {
    const { db, config, id } = account('owner@ucsd.edu');
    expect(isOwner(db, id, { ...config, gallery: { ...config.gallery, ownerEmail: '' } })).toBe(false);
  });
});

describe('identityHashes', () => {
  test('one hash for the address and one for each Google identity the account has', () => {
    const { db, id } = account('Someone@Gmail.com');
    const address = sha256Hex('email:someone@gmail.com');
    expect(identityHashes(db, id)).toEqual([address]);
    db.prepare("UPDATE users SET google_sub = '11', ucsd_sub = '22' WHERE id = ?").run(id);
    expect(identityHashes(db, id)).toEqual([address, sha256Hex('google:11'), sha256Hex('google:22')]);
    expect(identityHashes(db, 'nobody')).toEqual([]);
  });

  test('an account is banned when any one of them is on the list', () => {
    const { db, id } = account();
    db.prepare("UPDATE users SET google_sub = '11', ucsd_sub = '22' WHERE id = ?").run(id);
    expect(isBanned(db, identityHashes(db, id))).toBe(false);
    for (const who of ['email:someone@gmail.com', 'google:11', 'google:22']) {
      db.prepare('DELETE FROM gallery_banned').run();
      db.prepare('INSERT INTO gallery_banned (who_sha256, created_at) VALUES (?, ?)').run(sha256Hex(who), now.toISOString());
      expect(isBanned(db, identityHashes(db, id)), who).toBe(true);
    }
    expect(isBanned(db, [])).toBe(false);
  });
});
