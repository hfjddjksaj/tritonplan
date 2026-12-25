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

function appointments(db: Db, userId: string, data: unknown) {
  db.prepare("INSERT INTO user_docs (user_id, kind, data, updated_at) VALUES (?, 'appt', ?, ?)").run(userId, JSON.stringify(data), now.toISOString());
}

function term(db: Db, userId: string, data: unknown, key = '2026-FA') {
  db.prepare('INSERT INTO term_docs (user_id, term_key, version, data, updated_at) VALUES (?, ?, 1, ?, ?)').run(userId, key, JSON.stringify(data), now.toISOString());
}

const okAt = (db: Db, id: string) => (db.prepare('SELECT ucsd_ok_at FROM users WHERE id = ?').get(id) as { ucsd_ok_at: string | null }).ucsd_ok_at;

describe('hasUcsdAccess', () => {
  test.each([
    ['a@ucsd.edu', true, true],
    ['b@eng.ucsd.edu', true, true],
    ['c@ucsd.edu', false, false],
    ['d@notucsd.edu', true, false],
    ['e@ucsd.edu.evil.com', true, false],
  ])('%s, verified %s, is %s', (email, verified, expected) => {
    const { db, id } = account(email, verified);
    expect(hasUcsdAccess(db, id, now)).toBe(expected);
    // The address answers by itself every time, so nothing is recorded.
    expect(okAt(db, id)).toBeNull();
  });

  test('a linked UCSD sign-in or an earlier yes is enough', () => {
    for (const column of ['ucsd_sub', 'ucsd_ok_at']) {
      const { db, id } = account();
      expect(hasUcsdAccess(db, id, now)).toBe(false);
      db.prepare(`UPDATE users SET ${column} = 'x' WHERE id = ?`).run(id);
      expect(hasUcsdAccess(db, id, now)).toBe(true);
    }
  });

  test('an appointment is evidence, an empty list is not', () => {
    const some = account();
    appointments(some.db, some.id, [{ pass: 1 }]);
    expect(hasUcsdAccess(some.db, some.id, now)).toBe(true);
    const none = account();
    appointments(none.db, none.id, []);
    expect(hasUcsdAccess(none.db, none.id, now)).toBe(false);
  });

  test.each([
    [{ bookedAuto: ['X'] }, true],
    [{ waitlistedAuto: ['X'] }, true],
    [{ bookedOn: ['X'] }, false],
    [{ bookedAuto: [], waitlistedAuto: [] }, false],
    [{ bookedAuto: 'x' }, false],
    ['text', false],
    [null, false],
  ])('a term document %j is evidence: %s', (data, expected) => {
    const { db, id } = account();
    term(db, id, data);
    expect(hasUcsdAccess(db, id, now)).toBe(expected);
  });

  test('any term counts, not only the first', () => {
    const { db, id } = account();
    term(db, id, {}, '2026-FA');
    term(db, id, { bookedAuto: ['X'] }, '2027-WI');
    expect(hasUcsdAccess(db, id, now)).toBe(true);
  });

  test("another account's documents are not evidence", () => {
    const { db, id } = account();
    const other = createUser(db, { email: 'other@gmail.com', verified: true }, now);
    appointments(db, other.id, [{}]);
    term(db, other.id, { bookedAuto: ['X'] });
    expect(hasUcsdAccess(db, id, now)).toBe(false);
  });

  test('a yes from evidence is recorded and outlives the document', () => {
    const { db, id } = account();
    appointments(db, id, [{}]);
    expect(hasUcsdAccess(db, id, now)).toBe(true);
    expect(okAt(db, id)).toBe(now.toISOString());
    db.prepare('DELETE FROM user_docs WHERE user_id = ?').run(id);
    expect(hasUcsdAccess(db, id, now)).toBe(true);
  });

  test('no such account is no', () => {
    const { db } = account();
    expect(hasUcsdAccess(db, 'nobody', now)).toBe(false);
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
