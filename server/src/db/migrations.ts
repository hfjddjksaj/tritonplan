// Append-only: entry i takes PRAGMA user_version from i to i+1. Never edit a shipped entry.
export const MIGRATIONS: string[] = [
  `
CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email_verified INTEGER NOT NULL DEFAULT 0, password_hash TEXT, google_sub TEXT UNIQUE,
  created_at TEXT NOT NULL);
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL, expires_at TEXT NOT NULL);
CREATE TABLE email_tokens (token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('verify','reset')),
  pending_password_hash TEXT, expires_at TEXT NOT NULL);
CREATE TABLE term_docs (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  term_key TEXT NOT NULL, version INTEGER NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, term_key));
CREATE TABLE plan_docs (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL, term_key TEXT NOT NULL, version INTEGER NOT NULL, data TEXT NOT NULL,
  updated_at TEXT NOT NULL, PRIMARY KEY (user_id, plan_id));
CREATE TABLE pool_courses (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, course_id));
CREATE TABLE user_docs (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, kind));
`,
  // Per-user monotonic counter for term/plan versions, so a delete + recreate never reuses a version a stale device still holds.
  `ALTER TABLE users ADD COLUMN version_seq INTEGER NOT NULL DEFAULT 0;`,
  // Snapshots are copies, not links into plan_docs: later edits or deletes of the owner's plan never change what a code opens.
  `
CREATE TABLE shares (code TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX shares_by_user ON shares(user_id, created_at);
`,
  // The secret in the feed URL is the only credential of the public .ics; one per user, replaced on reset.
  `
CREATE TABLE calendar_feeds (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  secret TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL);
`,
  // A monthly whole-campus RateMyProfessors snapshot; name_key is precomputed so a lookup is one index hit.
  `
CREATE TABLE rmp_teachers (legacy_id INTEGER PRIMARY KEY, first_name TEXT NOT NULL,
  last_name TEXT NOT NULL, department TEXT, avg_rating REAL, num_ratings INTEGER NOT NULL,
  name_key TEXT NOT NULL);
CREATE INDEX rmp_by_name ON rmp_teachers(name_key);
CREATE TABLE app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`,
  // Shared plans are 7-day server-side copies that peers can switch sections in, which replaces the static snapshot shares.
  `
DROP INDEX IF EXISTS shares_by_user;
DROP TABLE IF EXISTS shares;
CREATE TABLE shared_plans (code TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, term_key TEXT NOT NULL, data TEXT NOT NULL, version INTEGER NOT NULL,
  created_at TEXT NOT NULL, expires_at TEXT NOT NULL);
CREATE INDEX shared_by_owner ON shared_plans(owner_id, expires_at);
CREATE INDEX shared_by_expiry ON shared_plans(expires_at);
`,
  // The syllabus gallery. A file outlives the account that uploaded it, so uploader_id is cleared, not cascaded.
  `
ALTER TABLE users ADD COLUMN ucsd_sub TEXT;
CREATE UNIQUE INDEX users_by_ucsd_sub ON users(ucsd_sub) WHERE ucsd_sub IS NOT NULL;
CREATE TABLE gallery_files (id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('syllabus','slides')),
  course TEXT NOT NULL, quarter TEXT NOT NULL, title TEXT,
  state TEXT NOT NULL CHECK (state IN ('uploading','converting','checking','held','asking','shown','merged','hidden','blocked','refused','failed')),
  reason TEXT, question TEXT, confirmed INTEGER NOT NULL DEFAULT 0, merged_into TEXT,
  ext TEXT NOT NULL, bytes INTEGER NOT NULL, pages INTEGER, doc_modified_at TEXT,
  uploader_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX gallery_by_place ON gallery_files(course, quarter, kind, state);
CREATE INDEX gallery_by_state ON gallery_files(state, updated_at);
CREATE INDEX gallery_by_uploader ON gallery_files(uploader_id, created_at);
CREATE TABLE gallery_instructors (file_id TEXT NOT NULL REFERENCES gallery_files(id) ON DELETE CASCADE,
  key TEXT NOT NULL, name TEXT NOT NULL, pos INTEGER NOT NULL, PRIMARY KEY (file_id, key));
CREATE INDEX gallery_by_instructor ON gallery_instructors(key);
CREATE TABLE gallery_prints (file_id TEXT PRIMARY KEY REFERENCES gallery_files(id) ON DELETE CASCADE,
  sha256 TEXT NOT NULL, words INTEGER NOT NULL DEFAULT 0, shingles BLOB);
CREATE INDEX gallery_by_sha ON gallery_prints(sha256);
CREATE TABLE gallery_reports (id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL REFERENCES gallery_files(id) ON DELETE CASCADE,
  reason TEXT NOT NULL, message TEXT NOT NULL, contact TEXT, created_at TEXT NOT NULL, closed_at TEXT);
CREATE TABLE gallery_banned (who_sha256 TEXT PRIMARY KEY, created_at TEXT NOT NULL); -- sha256 of 'email:<normalized>' or 'google:<sub>'
`,
  // [[width, height], …], one pair per page, so that the reader can leave room for a page before it has come.
  // shown_at: when a file first got into the gallery, so only a link somebody could have kept leads on after a merge.
  // state_at: when its state last changed, which updated_at does not say, as new labels move that one too.
  `ALTER TABLE gallery_files ADD COLUMN sizes TEXT;
ALTER TABLE gallery_files ADD COLUMN shown_at TEXT;
ALTER TABLE gallery_files ADD COLUMN state_at TEXT;
UPDATE gallery_files SET state_at = updated_at;`,
  // The gallery opens to one account at a time per UCSD Google account: the one that has it in `ucsd_sub`. Which ones have
  // ever confirmed an account is in ucsd_checks, for bans and the daily limit. Before this a UCSD address opened it as well,
  // so an account that signs in with UCSD Google starts out open, unless that Google account has confirmed another one.
  `CREATE TABLE ucsd_checks (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sub TEXT NOT NULL, PRIMARY KEY (user_id, sub));
INSERT INTO ucsd_checks (user_id, sub) SELECT id, ucsd_sub FROM users WHERE ucsd_sub IS NOT NULL;
INSERT OR IGNORE INTO ucsd_checks (user_id, sub) SELECT id, google_sub FROM users
  WHERE google_sub IS NOT NULL AND email_verified = 1 AND (email LIKE '%@ucsd.edu' OR email LIKE '%@%.ucsd.edu');
UPDATE users SET ucsd_sub = google_sub
  WHERE ucsd_sub IS NULL AND google_sub IS NOT NULL AND email_verified = 1
    AND (email LIKE '%@ucsd.edu' OR email LIKE '%@%.ucsd.edu')
    AND google_sub NOT IN (SELECT ucsd_sub FROM users WHERE ucsd_sub IS NOT NULL);`,
  // A confirmed UCSD address opens the gallery as well as a UCSD Google account does, so who somebody is goes by the codes of
  // auth/who.ts, whose functions these are. ucsd_open: for whom the gallery is open now, and in which account, one each.
  // ucsd_known: everybody that an account has ever been, for bans and the daily limit. Of several addresses of one person
  // the one that had the gallery keeps it, else the plain one gets it. What was there for this before stays, empty, so that
  // the release before this one still runs on the database; a later step can drop it.
  `CREATE TABLE ucsd_open (who_sha256 TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE);
CREATE INDEX ucsd_open_by_user ON ucsd_open(user_id);
CREATE TABLE ucsd_known (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  who_sha256 TEXT NOT NULL, PRIMARY KEY (user_id, who_sha256));
INSERT INTO ucsd_open SELECT who_by_google(ucsd_sub), id FROM users WHERE ucsd_sub IS NOT NULL;
INSERT OR IGNORE INTO ucsd_open SELECT who_by_email(own.email), u.id FROM users u JOIN users own ON own.google_sub = u.ucsd_sub
  WHERE own.email_verified = 1 AND is_ucsd(own.email);
INSERT OR IGNORE INTO ucsd_open SELECT who_by_email(email), id FROM users WHERE email_verified = 1 AND is_ucsd(email)
  ORDER BY ucsd_sub IS NULL, instr(email, '+') > 0, created_at;
INSERT INTO ucsd_known SELECT user_id, who_by_google(sub) FROM ucsd_checks;
INSERT OR IGNORE INTO ucsd_known SELECT c.user_id, who_by_email(own.email) FROM ucsd_checks c JOIN users own ON own.google_sub = c.sub
  WHERE own.email_verified = 1 AND is_ucsd(own.email);
INSERT OR IGNORE INTO ucsd_known SELECT id, who_by_email(email) FROM users WHERE email_verified = 1 AND is_ucsd(email);
UPDATE users SET ucsd_sub = NULL;
DELETE FROM ucsd_checks;`,
];
