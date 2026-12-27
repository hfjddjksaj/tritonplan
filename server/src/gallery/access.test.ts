import { describe, expect, test } from 'vitest';
import { sha256Hex } from '../auth/tokens';
import { createUser } from '../auth/users';
import type { Db } from '../db/db';
import { testDeps } from '../test-helpers';
import { isUcsdDomain, whoByEmail, whoByGoogle } from '../auth/who';
import { hasUcsdAccess, identityHashes, isBanned, isOwner, openGallery, openGalleryByAddress } from './access';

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
  ["o'neil_x-1+tag.2@health.ucsd.edu", true],
  // One address to us could be two to a mail server.
  ['x@evil.com,y.ucsd.edu', false],
  ['x@evil.com#.ucsd.edu', false],
  ['a,me@ucsd.edu', false],
  ['a<me@ucsd.edu', false],
  ['', false],
])('%s is of UCSD: %s', (value, expected) => {
  expect(isUcsdDomain(value)).toBe(expected);
});

test('a UCSD address is the same person with anything after a plus sign, and no other address is', () => {
  const me = whoByEmail('me@ucsd.edu');
  for (const same of ['me+1@ucsd.edu', 'me+a+b@ucsd.edu', 'me+@ucsd.edu']) expect(whoByEmail(same), same).toBe(me);
  for (const other of ['you@ucsd.edu', 'me@eng.ucsd.edu', 'm.e@ucsd.edu', 'me@gmail.com']) expect(whoByEmail(other), other).not.toBe(me);
  // Elsewhere nobody has said that it is.
  expect(whoByEmail('me+1@gmail.com')).not.toBe(whoByEmail('me@gmail.com'));
  expect(whoByEmail('+1@ucsd.edu')).not.toBe(whoByEmail('+2@ucsd.edu'));
});

describe('hasUcsdAccess', () => {
  test.each([
    ['me@ucsd.edu', true, true],
    ['me+1@eng.ucsd.edu', true, true],
    ['me@ucsd.edu', false, false],
    ['me@gmail.com', true, false],
    ['me@notucsd.edu', true, false],
  ])('%s, confirmed: %s, has it by its address: %s', (email, verified, expected) => {
    const { db, id } = account(email, verified);
    openGalleryByAddress(db, id);
    expect(hasUcsdAccess(db, id)).toBe(expected);
    openGallery(db, id, [whoByGoogle('x')]);
    expect(hasUcsdAccess(db, id)).toBe(true);
  });

  test('a person has the gallery in one account at a time: the last one, by whatever has shown who they are', () => {
    const { db, id: first } = account('me@ucsd.edu');
    const [plus, gmail, stranger] = ['me+1@ucsd.edu', 'me@gmail.com', 'you@ucsd.edu']
      .map((email) => createUser(db, { email, verified: true }, now).id) as [string, string, string];
    const open = () => [first, plus, gmail, stranger].map((id) => hasUcsdAccess(db, id));
    const google = [whoByGoogle('mine'), whoByEmail('me@ucsd.edu')];
    openGalleryByAddress(db, stranger);
    for (const [move, expected] of [
      [() => openGalleryByAddress(db, first), [true, false, false, true]],
      [() => openGalleryByAddress(db, plus), [false, true, false, true]],
      [() => openGallery(db, gmail, google), [false, false, true, true]],
      [() => openGallery(db, gmail, google), [false, false, true, true]],
      [() => openGalleryByAddress(db, first), [true, false, false, true]],
      [() => openGallery(db, first, google), [true, false, false, true]],
      // By the password this time. That it is their Google account's as well is not forgotten: its address has changed.
      [() => openGalleryByAddress(db, first), [true, false, false, true]],
      [() => openGallery(db, gmail, [whoByGoogle('mine'), whoByEmail('married@ucsd.edu')]), [false, false, true, true]],
    ] as const) {
      move();
      expect(open()).toEqual(expected);
    }
  });

  test('somebody else who has confirmed an account takes it along once, and not again after its own sign-in', () => {
    const { db, id } = account('me@ucsd.edu');
    const theirs = createUser(db, { email: 'you@ucsd.edu', verified: true }, now).id;
    openGallery(db, id, [whoByGoogle('yours'), whoByEmail('you@ucsd.edu')]);
    openGalleryByAddress(db, id);
    const open = () => [id, theirs].map((who) => hasUcsdAccess(db, who));
    openGalleryByAddress(db, theirs);
    expect(open()).toEqual([false, true]);
    openGalleryByAddress(db, id);
    expect(open()).toEqual([true, true]);
    openGallery(db, theirs, [whoByGoogle('yours'), whoByEmail('you@ucsd.edu')]);
    expect(open()).toEqual([true, true]);
  });

  test('once the account that has it is deleted, one with their address has it without a new sign-in, and only one', () => {
    const { db, id: first } = account('me@ucsd.edu');
    const [plus, gmail] = ['me+1@ucsd.edu', 'me@gmail.com'].map((email) => createUser(db, { email, verified: true }, now).id) as [string, string];
    openGallery(db, gmail, [whoByGoogle('mine'), whoByEmail('me@ucsd.edu')]);
    const open = () => [first, plus].map((id) => hasUcsdAccess(db, id));
    expect(open()).toEqual([false, false]);
    db.prepare('DELETE FROM users WHERE id = ?').run(gmail);
    expect(open()).toEqual([true, false]);
    expect(open().reverse()).toEqual([false, true]);
  });

  test('a Google account whose address has changed is still the same person after a sign-in with the password', () => {
    const { db, id } = account('me@ucsd.edu');
    const gmail = createUser(db, { email: 'me@gmail.com', verified: true }, now).id;
    const google = [whoByGoogle('mine'), whoByEmail('married@ucsd.edu')];
    openGallery(db, id, google);
    openGalleryByAddress(db, id);
    openGallery(db, gmail, google);
    expect([id, gmail].map((who) => hasUcsdAccess(db, who))).toEqual([false, true]);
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
    for (const sub of ['22', '33']) openGallery(db, id, [whoByGoogle(sub)]); // the earlier one stays theirs
    expect(identityHashes(db, id).sort()).toEqual([address, ...['11', '22', '33'].map((sub) => sha256Hex(`google:${sub}`))].sort());
    expect(identityHashes(db, 'nobody')).toEqual([]);
  });

  test('an account is banned when any one of them is on the list', () => {
    const { db, id } = account();
    db.prepare("UPDATE users SET google_sub = '11' WHERE id = ?").run(id);
    openGallery(db, id, [whoByGoogle('22')]);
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
    openGallery(db, first, [whoByGoogle('mine')]);
    openGallery(db, first, [whoByGoogle('a friend')]); // nor does another check hide who they are
    openGallery(db, second, [whoByGoogle('mine')]);
    const ban = db.prepare('INSERT INTO gallery_banned (who_sha256, created_at) VALUES (?, ?)');
    for (const hash of identityHashes(db, first)) ban.run(hash, now.toISOString());
    expect(isBanned(db, identityHashes(db, second))).toBe(true);
  });

  test('a ban reaches every account of one UCSD mailbox', () => {
    const { db, id } = account('me+1@ucsd.edu');
    const ban = db.prepare('INSERT INTO gallery_banned (who_sha256, created_at) VALUES (?, ?)');
    for (const hash of identityHashes(db, id)) ban.run(hash, now.toISOString());
    const other = (email: string) => isBanned(db, identityHashes(db, createUser(db, { email, verified: true }, now).id));
    expect(['me@ucsd.edu', 'me+2@ucsd.edu', 'you@ucsd.edu'].map(other)).toEqual([true, true, false]);
  });

  test('one Google account that both signs in and confirms is one identity', () => {
    const { db, id } = account('me@ucsd.edu');
    db.prepare("UPDATE users SET google_sub = '11' WHERE id = ?").run(id);
    openGallery(db, id, [whoByGoogle('11'), whoByEmail('me@ucsd.edu')]);
    expect(identityHashes(db, id)).toEqual([sha256Hex('email:me@ucsd.edu'), sha256Hex('google:11')]);
  });
});
