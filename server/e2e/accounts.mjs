/**
 * Puts the four accounts that gallery.mjs needs, each with a session, straight into the database of a test server that
 * runs on this machine, and prints them for a shell. It refuses a database that anybody else has an account in.
 *
 *   eval "$(node accounts.mjs <database>)"
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const ACCOUNTS = {
  TP_E2E_UCSD: 'ada.e2e@ucsd.edu',
  TP_E2E_UCSD_2: 'ben.e2e@ucsd.edu',
  TP_E2E_GMAIL: 'cat.e2e@gmail.com',
  TP_E2E_OWNER: process.env.TP_GALLERY_ADMIN_EMAIL || 'owner.e2e@example.com',
};
const emails = Object.values(ACCOUNTS);

const fail = (why) => {
  console.error(why);
  process.exit(1);
};
const path = process.argv[2];
if (!path || !existsSync(path)) fail('usage: node accounts.mjs <database of a test server that has been started once>');
const db = new DatabaseSync(path);
db.exec('PRAGMA busy_timeout = 5000');
const others = db.prepare(`SELECT COUNT(*) AS n FROM users WHERE email NOT IN (${emails.map(() => '?').join(', ')})`).get(...emails).n;
if (others) fail(`${path} holds ${others} other accounts, so it is no test server's`);

const now = new Date();
const ids = [];
for (const [name, email] of Object.entries(ACCOUNTS)) {
  db.prepare('INSERT OR IGNORE INTO users (id, email, email_verified, created_at) VALUES (?, ?, 1, ?)').run(randomUUID(), email, now.toISOString());
  const { id } = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  // As in src/auth/sessions.ts: the cookie holds the token, the database only its hash.
  const token = randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    createHash('sha256').update(token).digest('hex'),
    id,
    now.toISOString(),
    new Date(now.getTime() + 86_400_000).toISOString(),
  );
  // As openGallery in src/gallery/access.ts, which a sign-in with such an address calls.
  if (email.endsWith('@ucsd.edu')) {
    const who = createHash('sha256').update(`email:${email}`).digest('hex');
    db.prepare('INSERT OR IGNORE INTO ucsd_known (user_id, who_sha256) VALUES (?, ?)').run(id, who);
    db.prepare('INSERT OR IGNORE INTO ucsd_open (who_sha256, user_id) VALUES (?, ?)').run(who, id);
  }
  ids.push(id);
  console.log(`export ${name}=${token}`);
}
console.log(`export TP_E2E_NEVER=${ids.join(',')}`);
