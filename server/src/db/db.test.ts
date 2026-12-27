import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { sha256Hex } from '../auth/tokens';
import { openDb, tx, type Db } from './db';
import { MIGRATIONS } from './migrations';

test('migrations create every table and set user_version', () => {
  const db = openDb(':memory:');
  expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: MIGRATIONS.length });
  const names = (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((r) => r.name);
  for (const t of ['users', 'sessions', 'email_tokens', 'term_docs', 'plan_docs', 'pool_courses', 'user_docs',
    'ucsd_open', 'ucsd_known', 'gallery_files', 'gallery_instructors', 'gallery_prints', 'gallery_reports', 'gallery_banned']) {
    expect(names).toContain(t);
  }
  expect(db.prepare('PRAGMA foreign_keys').get()).toEqual({ foreign_keys: 1 });
});

test('reopening a file database does not re-run migrations', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tp-db-'));
  try {
    const path = join(dir, 'a.db');
    const first = openDb(path);
    first.close();
    const second = openDb(path);
    expect(second.prepare('PRAGMA user_version').get()).toEqual({ user_version: MIGRATIONS.length });
    expect(second.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'wal' });
    second.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('tx commits on success and rolls back on throw', () => {
  const db = openDb(':memory:');
  const insert = () => db.prepare("INSERT INTO users (id, email, created_at) VALUES ('u1', 'a@b.c', 'now')").run();
  expect(() => tx(db, () => { insert(); throw new Error('boom'); })).toThrow('boom');
  expect(db.prepare('SELECT count(*) AS n FROM users').get()).toEqual({ n: 0 });
  expect(tx(db, () => { insert(); return 7; })).toBe(7);
  expect(db.prepare('SELECT count(*) AS n FROM users').get()).toEqual({ n: 1 });
});

test('accounts and plans from before the gallery schema survive it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tp-db-'));
  let db: Db | undefined;
  try {
    const path = join(dir, 'a.db');
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');
    // Six steps is the schema from before the gallery, the one production accounts were made under.
    const before = new DatabaseSync(path);
    for (const sql of MIGRATIONS.slice(0, 6)) before.exec(sql);
    before.exec('PRAGMA user_version = 6');
    before.exec("INSERT INTO users (id, email, created_at) VALUES ('u1', 'a@ucsd.edu', 'now'), ('u2', 'b@gmail.com', 'now')");
    const doc = '{"plans":["Fall é"],"bookedAuto":[]}';
    before.prepare("INSERT INTO term_docs (user_id, term_key, version, data, updated_at) VALUES ('u1', '2026-FA', 3, ?, 'now')").run(doc);
    before.close();

    db = openDb(path);
    expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: MIGRATIONS.length });
    expect(db.prepare('SELECT id, email, created_at, ucsd_sub FROM users ORDER BY id').all()).toEqual([
      { id: 'u1', email: 'a@ucsd.edu', created_at: 'now', ucsd_sub: null },
      { id: 'u2', email: 'b@gmail.com', created_at: 'now', ucsd_sub: null },
    ]);
    expect(db.prepare('SELECT * FROM term_docs').all()).toEqual([{ user_id: 'u1', term_key: '2026-FA', version: 3, data: doc, updated_at: 'now' }]);
  } finally {
    db?.close(); // Windows does not delete a database that is open
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a gallery file from before page sizes comes through, with none, never shown, and in its state since it last changed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tp-db-'));
  let db: Db | undefined;
  try {
    const path = join(dir, 'a.db');
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');
    const before = new DatabaseSync(path);
    for (const sql of MIGRATIONS.slice(0, 7)) before.exec(sql);
    before.exec('PRAGMA user_version = 7');
    before.exec(`INSERT INTO gallery_files (id, kind, course, quarter, state, ext, bytes, pages, created_at, updated_at)
      VALUES ('f1', 'syllabus', 'CSE 100', 'WI27', 'shown', 'pdf', 1, 3, 'then', 'now')`);
    const row = { ...before.prepare('SELECT * FROM gallery_files').get() };
    before.close();

    db = openDb(path);
    expect(db.prepare('SELECT * FROM gallery_files').all()).toEqual([{ ...row, sizes: null, shown_at: null, state_at: 'now' }]);
  } finally {
    db?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test.each([8, 9])('from step %i on everybody with a confirmed UCSD address can open the gallery, each in one account', (step) => {
  const dir = mkdtempSync(join(tmpdir(), 'tp-db-'));
  let db: Db | undefined;
  try {
    const path = join(dir, 'a.db');
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');
    const before = new DatabaseSync(path);
    for (const sql of MIGRATIONS.slice(0, 8)) before.exec(sql);
    const add = before.prepare('INSERT INTO users (id, email, email_verified, google_sub, ucsd_sub, created_at) VALUES (?, ?, ?, ?, ?, ?)');
    const rows: [email: string, verified: 0 | 1, google: string | null, ucsd: string | null, open: string[], known: string[]][] = [
      ['google@ucsd.edu', 1, 'g1', null, ['google:g1', 'email:google@ucsd.edu'], ['google:g1', 'email:google@ucsd.edu']],
      ['google@eng.ucsd.edu', 1, 'g2', null, ['google:g2', 'email:google@eng.ucsd.edu'], ['google:g2', 'email:google@eng.ucsd.edu']],
      // By a Google account that nothing else is known of.
      ['checked@gmail.com', 1, 'g3', 'g9', ['google:g9'], ['google:g9']],
      // By the Google account of the next one, which therefore has it no more.
      ['checked2@gmail.com', 1, null, 'g4', ['google:g4', 'email:another@ucsd.edu'], ['google:g4', 'email:another@ucsd.edu']],
      ['another@ucsd.edu', 1, 'g4', null, [], ['google:g4', 'email:another@ucsd.edu']],
      ['another+1@ucsd.edu', 1, null, null, [], ['email:another@ucsd.edu']],
      // The plain address, although it came later; else the first.
      ['password+1@ucsd.edu', 1, null, null, [], ['email:password@ucsd.edu']],
      ['password@ucsd.edu', 1, null, null, ['email:password@ucsd.edu'], ['email:password@ucsd.edu']],
      ['two+1@ucsd.edu', 1, null, null, ['email:two@ucsd.edu'], ['email:two@ucsd.edu']],
      ['two+2@ucsd.edu', 1, null, null, [], ['email:two@ucsd.edu']],
      ['unverified@ucsd.edu', 0, 'g5', null, [], []],
      ['someone@gmail.com', 1, 'g6', null, [], []],
      ['someone@notucsd.edu', 1, 'g7', null, [], []],
    ];
    rows.forEach(([email, verified, google, ucsd], i) => add.run(email, email, verified, google, ucsd, `2026-01-${10 + i}`));
    if (step === 9) before.exec(MIGRATIONS[8]!);
    before.exec(`PRAGMA user_version = ${step}`);
    before.close();

    db = openDb(path);
    const codes = (table: string, email: string) =>
      db!.prepare(`SELECT who_sha256 AS who FROM ${table} WHERE user_id = ? ORDER BY who`).all(email).map((row) => row.who);
    for (const [email, , , , open, known] of rows) {
      expect([email, codes('ucsd_open', email)]).toEqual([email, open.map(sha256Hex).sort()]);
      expect([email, codes('ucsd_known', email)]).toEqual([email, known.map(sha256Hex).sort()]);
    }
    // What was kept before is gone.
    expect(db.prepare('SELECT COUNT(ucsd_sub) + (SELECT COUNT(*) FROM ucsd_checks) AS n FROM users').get()).toEqual({ n: 0 });
    // Whatever the code does, nobody has it in two.
    const insert = db.prepare('INSERT INTO ucsd_open (who_sha256, user_id) VALUES (?, ?)');
    expect(() => insert.run(sha256Hex('google:g1'), 'someone@gmail.com')).toThrow('UNIQUE');
  } finally {
    db?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('deleting an account keeps its gallery files, with no uploader', () => {
  const db = openDb(':memory:');
  db.exec("INSERT INTO users (id, email, created_at) VALUES ('u1', 'a@ucsd.edu', 'now')");
  db.exec(`INSERT INTO gallery_files (id, kind, course, quarter, state, ext, bytes, uploader_id, created_at, updated_at)
    VALUES ('f1', 'syllabus', 'CSE 100', 'WI27', 'shown', 'pdf', 1, 'u1', 'now', 'now')`);
  db.exec("DELETE FROM users WHERE id = 'u1'");
  expect(db.prepare('SELECT id, uploader_id FROM gallery_files').all()).toEqual([{ id: 'f1', uploader_id: null }]);
});

describe('what is deleted is gone from the file as well', () => {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');
  const ID = '5b1f0c9e-6a3d-4f0e-9a53-0d1c6f3a7e21';
  const EMAIL = 'gone.for.good@ucsd.edu';
  const open: Db[] = [];
  let dir: string;
  afterEach(() => {
    vi.restoreAllMocks();
    for (const db of open.splice(0)) db.close(); // Windows does not delete a database that is open
    rmSync(dir, { recursive: true, force: true });
  });
  const keep = (db: Db) => {
    open.push(db);
    return db;
  };
  const file = () => join((dir = mkdtempSync(join(tmpdir(), 'tp-db-'))), 'a.db');
  /** What can still be read of the account in the file itself, and in the log beside it. */
  const left = (path: string) =>
    [path, `${path}-wal`].filter((p) => existsSync(p)).flatMap((p) => {
      const raw = readFileSync(p, 'latin1');
      return [ID, EMAIL].filter((what) => raw.includes(what));
    });
  /** An account with nine files among those of others, and with what an account has besides. */
  function fill(db: Db) {
    const at = '2026-12-26T00:00:00.000Z';
    for (const [id, email] of [['u-before', 'before@ucsd.edu'], [ID, EMAIL], ['u-after', 'after@ucsd.edu']] as const) {
      db.prepare('INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)').run(id, email, at);
      db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(`t ${id}`, id, at, at);
      db.prepare('INSERT INTO pool_courses (user_id, course_id, data, updated_at) VALUES (?, ?, ?, ?)').run(id, 'c1', '{}', at);
      for (let n = 0; n < 9; n++) {
        db.prepare(`INSERT INTO gallery_files (id, kind, course, quarter, title, state, ext, bytes, uploader_id, created_at, updated_at)
          VALUES (?, 'slides', 'MARI 118', 'WI27', ?, 'shown', 'pdf', 1, ?, ?, ?)`).run(`${email} ${n}`.replace(EMAIL, 'theirs'), `Lecture ${n}`, id, at, at);
      }
    }
  }
  const forgetThem = (db: Db) => db.prepare('DELETE FROM users WHERE id = ?').run(ID);
  const checkpoint = (db: Db) => db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  /** A database as the server before this one left it: a schema that is one step behind, and an account deleted from it. */
  function fromBefore(path: string) {
    const db = new DatabaseSync(path);
    db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = OFF');
    for (const sql of MIGRATIONS.slice(0, -1)) db.exec(sql);
    db.exec(`PRAGMA user_version = ${MIGRATIONS.length - 1}`);
    fill(db);
    forgetThem(db);
    db.close();
    expect(left(path)).toEqual([ID, EMAIL]);
  }

  test('an account, once it is deleted and the log is written back', () => {
    const path = file();
    const db = keep(openDb(path));
    fill(db);
    checkpoint(db);
    expect(left(path)).toEqual([ID, EMAIL]);
    forgetThem(db);
    checkpoint(db);
    expect(left(path)).toEqual([]);
    expect(db.prepare('SELECT count(*) AS n FROM gallery_files WHERE uploader_id IS NULL').get()).toEqual({ n: 9 });
  });

  test('one that was deleted by the server before this one, when the schema goes on', () => {
    const path = file();
    fromBefore(path);
    const db = keep(openDb(path));
    expect(left(path)).toEqual([]);
    expect(db.prepare('SELECT count(*) AS n FROM users').get()).toEqual({ n: 2 });
    expect(db.prepare('SELECT count(*) AS n FROM gallery_files').get()).toEqual({ n: 27 });
  });

  test('the whole file is written anew only then, not at every start', () => {
    const exec = vi.spyOn(DatabaseSync.prototype, 'exec');
    const vacuums = () => exec.mock.calls.filter(([sql]) => sql.includes('VACUUM')).length;
    const path = file();
    openDb(path).close(); // a new one has nothing from before
    openDb(path).close();
    expect(vacuums()).toBe(0);
    rmSync(path);
    fromBefore(path);
    openDb(path).close();
    openDb(path).close();
    expect(vacuums()).toBe(1);
  });

  test('where there is no room for that, the server starts all the same and says so', () => {
    const path = file();
    fromBefore(path);
    const { exec } = DatabaseSync.prototype;
    vi.spyOn(DatabaseSync.prototype, 'exec').mockImplementation(function (this: Db, sql) {
      if (sql.includes('VACUUM')) throw new Error('database or disk is full');
      return exec.call(this, sql);
    });
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const db = keep(openDb(path));
    expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: MIGRATIONS.length });
    expect(said.mock.calls).toEqual([[expect.stringMatching(/^Database: .*database or disk is full/)]]);
  });
});
