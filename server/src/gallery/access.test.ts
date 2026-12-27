import { describe, expect, test } from 'vitest';
import { sha256Hex } from '../auth/tokens';
import { createUser } from '../auth/users';
import type { Db } from '../db/db';
import { testDeps } from '../test-helpers';
import { hasUcsdAccess, identityHashes, isBanned, isOwner, isUcsdDomain, openGallery, openGalleryIfFree } from './access';

const now = new Date('2026-01-15T12:00:00.000Z');

function account(email = 'someone@gmail.com', verified = true) {
  const { db, config } = testDeps();
  const { id } = createUser(db, { email, verified }, now);
  return { db, config, id };
}

test.each([
  ['a@ucsd.edu', true],
  ['b@eng.ucsd.edu', true],
  ['UCSD.edu', true],
  ['d@notucsd.edu', false],
  ['e@ucsd.edu.evil.com', false],
])('%s is of UCSD: %s', (value, expected) => {
  expect(isUcsdDomain(value)).toBe(expected);
});

describe('hasUcsdAccess', () => {
  test.each(['someone@gmail.com', 'me@ucsd.edu', 'me+1@ucsd.edu'])('%s has it once a UCSD Google account has confirmed it, and not before', (email) => {
    const { db, id } = account(email);
    expect(hasUcsdAccess(db, id)).toBe(false);
    openGallery(db, id, 'x');
    expect(hasUcsdAccess(db, id)).toBe(true);
  });

  test('a UCSD Google account opens the gallery for one account at a time: the last one it has confirmed', () => {
    const { db, id: first } = account('me@ucsd.edu');
    const [second, stranger] = ['me@gmail.com', 'you@gmail.com'].map((email) => createUser(db, { email, verified: true }, now).id) as [string, string];
    const open = () => [first, second, stranger].map((id) => hasUcsdAccess(db, id));
    openGallery(db, stranger, 'theirs');
    openGallery(db, first, 'mine');
    expect(open()).toEqual([true, false, true]);
    openGallery(db, second, 'mine');
    expect(open()).toEqual([false, true, true]);
    openGallery(db, second, 'mine');
    expect(open()).toEqual([false, true, true]);
    openGallery(db, first, 'mine');
    expect(open()).toEqual([true, false, true]);
  });

  test('an ordinary sign-in takes it from no other account, and gets it when that one is gone', () => {
    const { db, id: first } = account('me@ucsd.edu');
    const second = createUser(db, { email: 'me@gmail.com', verified: true }, now).id;
    openGalleryIfFree(db, first, 'mine');
    expect(hasUcsdAccess(db, first)).toBe(true);
    openGallery(db, second, 'mine');
    openGalleryIfFree(db, first, 'mine');
    expect([first, second].map((id) => hasUcsdAccess(db, id))).toEqual([false, true]);
    db.prepare('DELETE FROM users WHERE id = ?').run(second);
    openGalleryIfFree(db, first, 'mine');
    expect(hasUcsdAccess(db, first)).toBe(true);
  });

  test('nor does it change with which UCSD Google account an open one was confirmed', () => {
    const { db, id } = account('me@ucsd.edu');
    openGallery(db, id, 'one');
    openGalleryIfFree(db, id, 'two');
    expect(db.prepare('SELECT ucsd_sub FROM users').get()).toEqual({ ucsd_sub: 'one' });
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
    db.prepare("UPDATE users SET google_sub = '11' WHERE id = ?").run(id);
    for (const sub of ['22', '33']) openGallery(db, id, sub); // the earlier one stays theirs
    expect(identityHashes(db, id)).toEqual([address, ...['11', '22', '33'].map((sub) => sha256Hex(`google:${sub}`))]);
    expect(identityHashes(db, 'nobody')).toEqual([]);
  });

  test('an account is banned when any one of them is on the list', () => {
    const { db, id } = account();
    db.prepare("UPDATE users SET google_sub = '11' WHERE id = ?").run(id);
    openGallery(db, id, '22');
    expect(isBanned(db, identityHashes(db, id))).toBe(false);
    for (const who of ['email:someone@gmail.com', 'google:11', 'google:22']) {
      db.prepare('DELETE FROM gallery_banned').run();
      db.prepare('INSERT INTO gallery_banned (who_sha256, created_at) VALUES (?, ?)').run(sha256Hex(who), now.toISOString());
      expect(isBanned(db, identityHashes(db, id)), who).toBe(true);
    }
    expect(isBanned(db, [])).toBe(false);
  });

  test('a ban on an account that the gallery has moved away from since reaches the one it moved to', () => {
    const { db, id: first } = account('me@ucsd.edu');
    const second = createUser(db, { email: 'me@gmail.com', verified: true }, now).id;
    openGallery(db, first, 'mine');
    openGallery(db, first, 'a friend'); // nor does another check hide who they are
    openGallery(db, second, 'mine');
    const ban = db.prepare('INSERT INTO gallery_banned (who_sha256, created_at) VALUES (?, ?)');
    for (const hash of identityHashes(db, first)) ban.run(hash, now.toISOString());
    expect(isBanned(db, identityHashes(db, second))).toBe(true);
  });

  test('one Google account that both signs in and confirms is one identity', () => {
    const { db, id } = account('me@ucsd.edu');
    db.prepare("UPDATE users SET google_sub = '11' WHERE id = ?").run(id);
    openGallery(db, id, '11');
    expect(identityHashes(db, id)).toEqual([sha256Hex('email:me@ucsd.edu'), sha256Hex('google:11')]);
  });
});
