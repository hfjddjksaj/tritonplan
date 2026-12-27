import nodeModule from 'node:module';
import type { DatabaseSync } from 'node:sqlite';
import { isUcsdDomain, whoByEmail, whoByGoogle } from '../auth/who';
import { MIGRATIONS } from './migrations';

// Not a static import: Vite 5 / vitest 2 resolve 'node:sqlite' to an npm package
// named "sqlite" and fail. createRequire sidesteps their resolver. (Default import,
// not `{ createRequire }`: the bundle banner already declares that name.)
const { DatabaseSync: Database } = nodeModule.createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

export type Db = DatabaseSync;

export function openDb(path: string): Db {
  const db = new Database(path);
  // secure_delete: what is deleted is overwritten too. Else it can be read in the file, and in its backups, until other data
  // happens to take its place, and an account is to be gone once it is deleted.
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL; PRAGMA secure_delete = ON;`);
  migrate(db);
  return db;
}

function migrate(db: Db): void {
  const { user_version: from } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  // For the steps that need to know who somebody is.
  db.function('is_ucsd', (email) => (isUcsdDomain(String(email)) ? 1 : 0));
  db.function('who_by_email', (email) => whoByEmail(String(email)));
  db.function('who_by_google', (sub) => whoByGoogle(String(sub)));
  for (let i = from; i < MIGRATIONS.length; i++) {
    // Each step and its version bump commit together, so a crash never leaves a half-applied schema.
    tx(db, () => {
      db.exec(MIGRATIONS[i]!);
      db.exec(`PRAGMA user_version = ${i + 1}`);
    });
  }
  if (from > 0 && from < MIGRATIONS.length) writeAnew(db);
}

/**
 * Writes the whole file anew, without what was deleted from it before `secure_delete` was on. It takes a moment and room on
 * the disk, so it goes with a migration and not with every start. VACUUM puts all of the file into the log, where an account
 * deleted later could still be read: hence the checkpoint, which empties that. Nobody waits for any of this, so without it
 * the server starts as well.
 */
function writeAnew(db: Db): void {
  try {
    db.exec('VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
  } catch (e) {
    console.error(`Database: it could not be written anew, so what was deleted earlier may still be in its file (README.md, "Deploy"): ${(e as Error).message}`);
  }
}

/** Run fn in an IMMEDIATE transaction (takes the write lock up front, so no mid-transaction SQLITE_BUSY upgrade). */
export function tx<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
