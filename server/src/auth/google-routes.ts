import { createHash, timingSafeEqual } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { getCookie } from 'hono/cookie';
import type { Deps } from '../app';
import { tx } from '../db/db';
import { isUcsdDomain } from '../gallery/access';
import { clientIp, type AppEnv } from '../http/guard';
import type { RateLimiter } from '../http/rate-limit';
import { exchangeGoogleCode, googleAuthUrl, safeReturnTo } from './google';
import { createSession, deleteUserSessions, readSession, SESSION_COOKIE, sessionCookie } from './sessions';
import { createUser, findUserByEmail, normalizeEmail, type UserRow } from './users';
import { randomToken } from './tokens';

const STATE = 'tp_g_state';
const VERIFIER = 'tp_g_verifier';
const RETURN = 'tp_g_return';
// Set to 'ucsd' for the one-time check that a signed-in account's holder is at UCSD.
const FOR = 'tp_g_for';

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Whether a parameter is `ucsd`, however its name is written: whoever reads the address decodes it. */
function isUcsdParam(param: string): boolean {
  try {
    return decodeURIComponent(param.split('=')[0]!) === 'ucsd';
  } catch {
    return false; // nobody can read it
  }
}

/**
 * `to` with its `ucsd` parameter set, or dropped for null. Edits the string: a URL object would turn
 * `/..//host`, which safeReturnTo lets through, into the off-site `//host`.
 */
function withUcsd(to: string, result: 'ok' | 'not-ucsd' | 'taken' | 'failed' | null): string {
  const [, path, query = '', hash = ''] = /^([^?#]*)(?:\?([^#]*))?(#[^]*)?$/.exec(to)!;
  const params = query.split('&').filter((p) => p && !isUcsdParam(p));
  if (result) params.push(`ucsd=${result}`);
  return `${path}${params.length ? `?${params.join('&')}` : ''}${hash}`;
}

export function googleRoutes(deps: Deps, limiter: RateLimiter): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  const { db, config } = deps;
  const redirectUri = `${config.origin}/api/auth/google/callback`;

  const flowCookie = (name: string, value: string, maxAge: number): string =>
    `${name}=${value}; HttpOnly; SameSite=Lax; Path=/api/auth/google; Max-Age=${maxAge}${config.cookieSecure ? '; Secure' : ''}`;

  // Both routes are GETs reached by top-level navigation, so the same-origin JSON guard does not apply;
  // state + PKCE bind the callback to the browser that started it.
  r.get('/', (c) => {
    const state = randomToken();
    const verifier = randomToken();
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const returnTo = safeReturnTo(c.req.query('returnTo'));
    c.header('Set-Cookie', flowCookie(STATE, state, 600), { append: true });
    c.header('Set-Cookie', flowCookie(VERIFIER, verifier, 600), { append: true });
    c.header('Set-Cookie', flowCookie(RETURN, encodeURIComponent(returnTo), 600), { append: true });
    const ucsd = config.gallery.enabled && c.req.query('for') === 'ucsd';
    if (ucsd) c.header('Set-Cookie', flowCookie(FOR, 'ucsd', 600), { append: true });
    // An abandoned check must not turn the next ordinary sign-in into one.
    else if (getCookie(c, FOR)) c.header('Set-Cookie', flowCookie(FOR, '', 0), { append: true });
    return c.redirect(
      googleAuthUrl({ clientId: config.googleClientId, redirectUri, state, codeChallenge: challenge, ...(ucsd ? { hd: 'ucsd.edu' } : {}) }),
      302,
    );
  });

  const done = (c: Context, to: string, session?: string): Response => {
    // Every outcome burns the flow cookies, so a state can't be replayed.
    for (const n of [STATE, VERIFIER, RETURN, FOR]) c.header('Set-Cookie', flowCookie(n, '', 0), { append: true });
    if (session) c.header('Set-Cookie', sessionCookie(session, config), { append: true });
    return c.redirect(to, 302);
  };

  r.get('/callback', async (c) => {
    const state = getCookie(c, STATE);
    const verifier = getCookie(c, VERIFIER);
    const given = c.req.query('state');
    const code = c.req.query('code');
    // getCookie already percent-decodes; the cookie is attacker-settable on a sibling path, so validate again.
    const returnTo = safeReturnTo(getCookie(c, RETURN));
    const ucsd = config.gallery.enabled && getCookie(c, FOR) === 'ucsd';
    const failed = () => done(c, ucsd ? withUcsd(returnTo, 'failed') : '/?auth=google-failed');
    // Bounds how fast one client can make us call Google; checked before any outbound request.
    if (!limiter.hit(`google:cb:ip:${clientIp(c)}`, 30, 900_000).ok) return failed();
    if (!state || !verifier || !given || !code || !same(state, given)) return failed();

    let g: { sub: string; email: string; emailVerified: boolean; hd?: string };
    try {
      g = await exchangeGoogleCode({
        code,
        codeVerifier: verifier,
        clientId: config.googleClientId,
        clientSecret: config.googleClientSecret,
        redirectUri,
        fetchFn: deps.fetch,
        now: deps.now(),
      });
    } catch (err) {
      // Message only: it is built without the code, tokens or secret.
      console.error('[google] sign-in failed:', err instanceof Error ? err.message : 'unknown');
      return failed();
    }
    if (!g.emailVerified) return done(c, ucsd ? withUcsd(returnTo, 'not-ucsd') : '/?auth=google-unverified');
    const email = normalizeEmail(g.email);
    if (!email) return failed();
    let to = returnTo;
    if (ucsd) {
      if (!(g.hd && isUcsdDomain(g.hd) && isUcsdDomain(email))) return done(c, withUcsd(returnTo, 'not-ucsd'));
      const token = getCookie(c, SESSION_COOKIE);
      const session = token ? readSession(db, token, deps.now()) : null;
      if (session) {
        // The account that is signed in gets the mark and stays signed in; the UCSD account signs in to nothing.
        const renewed = session.refreshed ? token : undefined;
        try {
          db.prepare('UPDATE users SET ucsd_sub = ?, ucsd_ok_at = COALESCE(ucsd_ok_at, ?) WHERE id = ?').run(
            g.sub,
            deps.now().toISOString(),
            session.userId,
          );
        } catch (err) {
          // The unique index on ucsd_sub: this UCSD account has already checked another account.
          if (!(err instanceof Error && err.message.includes('UNIQUE constraint failed'))) throw err;
          return done(c, withUcsd(returnTo, 'taken'), renewed);
        }
        return done(c, withUcsd(returnTo, 'ok'), renewed);
      }
      // Nobody to mark: an ordinary sign-in as the UCSD account, which needs no mark.
      to = withUcsd(returnTo, null);
    }
    // Google vouches for an address only when it hosts it (gmail.com) or it belongs to a Workspace domain (hd).
    // For a consumer account using a third-party address, email_verified can be stale, and trusting it would let
    // that account link to, re-bind or wipe someone else's row.
    if (!(email.endsWith('@gmail.com') || g.hd)) return done(c, '/?auth=google-unsupported');

    const userId = tx(db, () => {
      // 1. Known Google account.
      const bySub = db.prepare('SELECT id FROM users WHERE google_sub = ?').get(g.sub) as { id: string } | undefined;
      if (bySub) return bySub.id;
      // 2. Same verified email: link.
      const byEmail: UserRow | undefined = findUserByEmail(db, email);
      if (byEmail) {
        if (!byEmail.email_verified) {
          // Someone typed this address into the signup form without proving they own it, so any password, token or
          // session on the row may belong to them. Google has just proven the mailbox: wipe all of it.
          db.prepare('UPDATE users SET google_sub = ?, email_verified = 1, password_hash = NULL WHERE id = ?').run(g.sub, byEmail.id);
          db.prepare('DELETE FROM email_tokens WHERE user_id = ?').run(byEmail.id);
          deleteUserSessions(db, byEmail.id);
        } else {
          const rebind = byEmail.google_sub !== null && byEmail.google_sub !== g.sub;
          // A different Google account now holds this address (it changed hands): the previous holder's password,
          // pending links and sessions must all die with the old binding.
          db.prepare(`UPDATE users SET google_sub = ?${rebind ? ', password_hash = NULL' : ''} WHERE id = ?`).run(g.sub, byEmail.id);
          if (rebind) {
            db.prepare('DELETE FROM email_tokens WHERE user_id = ?').run(byEmail.id);
            deleteUserSessions(db, byEmail.id);
          }
        }
        return byEmail.id;
      }
      // 3. First visit.
      return createUser(db, { email, verified: true, googleSub: g.sub }, deps.now()).id;
    });
    return done(c, to, createSession(db, userId, deps.now()));
  });

  return r;
}
