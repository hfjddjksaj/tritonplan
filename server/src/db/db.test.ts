import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { openDb, tx, type Db } from './db';
import { MIGRATIONS } from './migrations';

test('migrations create every table and set user_version', () => {
  const db = openDb(':memory:');
  expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: MIGRATIONS.length });
  const names = (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((r) => r.name);
  for (const t of ['users', 'sessions', 'email_tokens', 'term_docs', 'plan_docs', 'pool_courses', 'user_docs',
    'gallery_files', 'gallery_instructors', 'gallery_prints', 'gallery_reports', 'gallery_banned']) {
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

test('deleting an account keeps its gallery files, with no uploader', () => {
  const db = openDb(':memory:');
  db.exec("INSERT INTO users (id, email, created_at) VALUES ('u1', 'a@ucsd.edu', 'now')");
  db.exec(`INSERT INTO gallery_files (id, kind, course, quarter, state, ext, bytes, uploader_id, created_at, updated_at)
    VALUES ('f1', 'syllabus', 'CSE 100', 'WI27', 'shown', 'pdf', 1, 'u1', 'now', 'now')`);
  db.exec("DELETE FROM users WHERE id = 'u1'");
  expect(db.prepare('SELECT id, uploader_id FROM gallery_files').all()).toEqual([{ id: 'f1', uploader_id: null }]);
});
