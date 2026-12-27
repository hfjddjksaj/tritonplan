import { createHash } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { createApp } from '../app';
import { hasUcsdAccess, identityHashes, openGallery, openGalleryByAddress } from '../gallery/access';
import { testDeps } from '../test-helpers';
import { hashPassword } from './passwords';
import { createSession, deleteUserSessions } from './sessions';
import { newId } from './tokens';
import { whoByEmail, whoByGoogle } from './who';
import { createUser, issueEmailToken } from './users';

const now = new Date('2026-01-15T12:00:00.000Z');
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const fakeIdToken = (claims: Record<string, unknown>) => `${b64({ alg: 'RS256' })}.${b64(claims)}.sig`;
const claims = (over: Record<string, unknown> = {}) => ({
  aud: 'test-google-id',
  iss: 'https://accounts.google.com',
  exp: now.getTime() / 1000 + 600,
  sub: 'sub-1',
  email: 'g@ucsd.edu',
  hd: 'ucsd.edu',
  email_verified: true,
  ...over,
});

function setup(idClaims: Record<string, unknown> = claims()) {
  const calls: { url: string; body: URLSearchParams; signal?: AbortSignal | null }[] = [];
  const fetchStub = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: new URLSearchParams(String(init.body)), signal: init.signal });
    return new Response(JSON.stringify({ id_token: fakeIdToken(idClaims) }), { status: 200 });
  }) as unknown as typeof fetch;
  const deps = testDeps({ fetch: fetchStub });
  const app = createApp(deps);
  const post = (path: string, body: unknown) =>
    app.request(path, { method: 'POST', headers: { Origin: 'https://tritonplan.cn', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const jar = (res: Response) => {
    const out: Record<string, string> = {};
    for (const line of res.headers.getSetCookie()) {
      const kv = line.split(';')[0]!;
      const i = kv.indexOf('=');
      out[kv.slice(0, i)] = kv.slice(i + 1);
    }
    return out;
  };
  const cookieHeader = (c: Record<string, string>) => `tp_g_state=${c.tp_g_state}; tp_g_verifier=${c.tp_g_verifier}; tp_g_return=${c.tp_g_return}${c.tp_g_for ? `; tp_g_for=${c.tp_g_for}` : ''}`;
  /** Runs the start redirect, then the callback with the cookies the browser would send. */
  const flow = async (returnTo = '/migrate', stateOverride?: string) => {
    const start = await app.request(`/api/auth/google?returnTo=${encodeURIComponent(returnTo)}`);
    const c = jar(start);
    const state = new URL(start.headers.get('location')!).searchParams.get('state')!;
    const cb = await app.request(`/api/auth/google/callback?code=thecode&state=${stateOverride ?? state}`, { headers: { Cookie: cookieHeader(c) } });
    return { start, cb, cookies: jar(cb) };
  };
  const me = (session: string) => app.request('/api/me', { headers: { Cookie: `tp_session=${session}` } });
  /** The UCSD check as a signed-in browser runs it; `atCallback` is what runs while the user is away at Google. */
  const check = async (session: string | null, returnTo = '/gallery/f/x', atCallback?: () => void, stateOverride?: string) => {
    const signedIn = session ? `tp_session=${session}` : '';
    const start = await app.request(`/api/auth/google?for=ucsd&returnTo=${encodeURIComponent(returnTo)}`, { headers: { Cookie: signedIn } });
    const c = jar(start);
    const state = new URL(start.headers.get('location')!).searchParams.get('state')!;
    atCallback?.();
    const cb = await app.request(`/api/auth/google/callback?code=thecode&state=${stateOverride ?? state}`, {
      headers: { Cookie: `${cookieHeader(c)}; ${signedIn}` },
    });
    return { start, cb, to: cb.headers.get('location'), cookies: jar(cb) };
  };
  return { deps, app, post, jar, flow, check, me, calls, cookieHeader };
}

test('start redirects to Google with PKCE and sets the three short-lived cookies', async () => {
  const { app, jar } = setup();
  const res = await app.request('/api/auth/google?returnTo=/migrate');
  expect(res.status).toBe(302);
  const loc = new URL(res.headers.get('location')!);
  expect(loc.origin + loc.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
  expect(loc.searchParams.get('redirect_uri')).toBe('https://tritonplan.cn/api/auth/google/callback');
  expect(loc.searchParams.get('client_id')).toBe('test-google-id');
  const c = jar(res);
  expect(loc.searchParams.get('state')).toBe(c.tp_g_state);
  expect(loc.searchParams.get('code_challenge')).toBe(createHash('sha256').update(c.tp_g_verifier!).digest('base64url'));
  expect(decodeURIComponent(c.tp_g_return!)).toBe('/migrate');
  const lines = res.headers.getSetCookie();
  expect(lines).toHaveLength(3);
  for (const line of lines) {
    expect(line).toMatch(/HttpOnly/);
    expect(line).toMatch(/SameSite=Lax/);
    expect(line).toMatch(/Path=\/api\/auth\/google/);
    expect(line).toMatch(/Max-Age=600/);
    expect(line).toMatch(/Secure/);
  }
});

test('callback with a mismatched state redirects to /?auth=google-failed and clears the cookies', async () => {
  const { flow, calls, deps } = setup();
  const { cb, cookies } = await flow('/migrate', 'wrong');
  expect(cb.status).toBe(302);
  expect(cb.headers.get('location')).toBe('/?auth=google-failed');
  expect(calls).toHaveLength(0);
  expect(cookies.tp_g_state).toBe('');
  expect(cookies.tp_g_verifier).toBe('');
  expect(cookies.tp_g_return).toBe('');
  expect(deps.db.prepare('SELECT COUNT(*) n FROM users').get()).toEqual({ n: 0 });
});

test('callback without any cookies is google-failed', async () => {
  const { app } = setup();
  const res = await app.request('/api/auth/google/callback?code=c&state=s');
  expect(res.headers.get('location')).toBe('/?auth=google-failed');
});

test('callback survives a failed token exchange', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { deps, app, jar, cookieHeader } = setup();
  deps.fetch = (async () => new Response('{}', { status: 400 })) as unknown as typeof fetch;
  const start = await app.request('/api/auth/google');
  const c = jar(start);
  const res = await app.request(`/api/auth/google/callback?code=c&state=${c.tp_g_state}`, { headers: { Cookie: cookieHeader(c) } });
  expect(res.headers.get('location')).toBe('/?auth=google-failed');
  expect(log).toHaveBeenCalledOnce();
  log.mockRestore();
});

test('unverified google email redirects to /?auth=google-unverified and creates nobody', async () => {
  const { flow, deps } = setup(claims({ email_verified: false }));
  const { cb, cookies } = await flow();
  expect(cb.headers.get('location')).toBe('/?auth=google-unverified');
  expect(cookies.tp_session).toBeUndefined();
  expect(deps.db.prepare('SELECT COUNT(*) n FROM users').get()).toEqual({ n: 0 });
});

test('new google user is created verified and signed in, back to returnTo', async () => {
  const { flow, me, calls } = setup(claims({ email: 'New@UCSD.edu ' }));
  const { cb, cookies } = await flow('/migrate');
  expect(cb.status).toBe(302);
  expect(cb.headers.get('location')).toBe('/migrate');
  expect(cookies.tp_g_state).toBe('');
  expect(await (await me(cookies.tp_session!)).json()).toEqual({ email: 'new@ucsd.edu', hasPassword: false, hasGoogle: true, gallery: true });
  const b = calls[0]!.body;
  expect(calls[0]!.url).toBe('https://oauth2.googleapis.com/token');
  expect(b.get('code')).toBe('thecode');
  expect(b.get('grant_type')).toBe('authorization_code');
  expect(b.get('client_id')).toBe('test-google-id');
  expect(b.get('client_secret')).toBe('test-google-secret');
  expect(b.get('redirect_uri')).toBe('https://tritonplan.cn/api/auth/google/callback');
  expect(b.get('code_verifier')).toBeTruthy();
  expect(calls[0]!.signal).toBeTruthy();
});

test('an off-site returnTo falls back to /', async () => {
  const { flow } = setup();
  const { cb } = await flow('//evil.com');
  expect(cb.headers.get('location')).toBe('/');
});

test('google sign-in links to an existing verified password account by email', async () => {
  const { flow, me, post, deps } = setup();
  await post('/api/auth/signup', { email: 'g@ucsd.edu', password: 'hunter2hunter2' });
  const token = /token=([\w-]+)/.exec(deps.mailer.sent[0]!.text)![1]!;
  const v = await post('/api/auth/verify', { token, password: 'hunter2hunter2' });
  const first = /tp_session=([^;]+)/.exec(v.headers.get('set-cookie')!)![1]!;
  const a = (await (await me(first)).json()) as Record<string, unknown>;
  const { cookies } = await flow();
  expect(await (await me(cookies.tp_session!)).json()).toEqual({ ...a, hasGoogle: true });
  expect(deps.db.prepare('SELECT COUNT(*) n FROM users').get()).toEqual({ n: 1 });
  // A verified row keeps its password and its existing sessions.
  expect((await me(first)).status).toBe(200);
});

test('google sign-in on an email someone pre-registered unverified clears their password', async () => {
  const { flow, me, post, deps } = setup(claims({ email: 'victim@ucsd.edu' }));
  await post('/api/auth/signup', { email: 'victim@ucsd.edu', password: 'attacker-pass1' });
  const user = deps.db.prepare("SELECT id FROM users WHERE email='victim@ucsd.edu'").get() as { id: string };
  // A session the attacker might hold on the pre-registered row.
  const attackerSession = createSession(deps.db, user.id, now);
  expect((await me(attackerSession)).status).toBe(200);

  const { cookies } = await flow();
  const login = await post('/api/auth/login', { email: 'victim@ucsd.edu', password: 'attacker-pass1' });
  expect(login.status).toBe(401);
  expect(await login.json()).toEqual({ error: 'invalid_credentials' });
  expect(await (await me(cookies.tp_session!)).json()).toEqual({ email: 'victim@ucsd.edu', hasPassword: false, hasGoogle: true, gallery: true });
  expect((await me(attackerSession)).status).toBe(401);
  expect(deps.db.prepare('SELECT COUNT(*) n FROM email_tokens WHERE user_id = ?').get(user.id)).toEqual({ n: 0 });
  expect(deps.db.prepare('SELECT email_verified v FROM users WHERE id = ?').get(user.id)).toEqual({ v: 1 });
  expect(deps.db.prepare('SELECT COUNT(*) n FROM users').get()).toEqual({ n: 1 });
});

test('R19: an email-matched row with a different google_sub is re-bound and its old sessions die', async () => {
  const { flow, me, deps, post } = setup(claims({ sub: 'new-sub' }));
  const id = newId();
  deps.db
    .prepare("INSERT INTO users (id,email,email_verified,google_sub,password_hash,created_at) VALUES (?,?,1,'old-sub',?,'x')")
    .run(id, 'g@ucsd.edu', await hashPassword('old-holder-pass1'));
  issueEmailToken(deps.db, id, 'reset', now);
  expect((await post('/api/auth/login', { email: 'g@ucsd.edu', password: 'old-holder-pass1' })).status).toBe(200);
  const old = createSession(deps.db, id, now);
  const { cookies } = await flow();
  expect(deps.db.prepare('SELECT google_sub s FROM users WHERE id = ?').get(id)).toEqual({ s: 'new-sub' });
  expect((await post('/api/auth/login', { email: 'g@ucsd.edu', password: 'old-holder-pass1' })).status).toBe(401);
  expect(deps.db.prepare('SELECT COUNT(*) n FROM email_tokens WHERE user_id = ?').get(id)).toEqual({ n: 0 });
  expect((await me(old)).status).toBe(401);
  expect((await me(cookies.tp_session!)).status).toBe(200);
});

test('a returning google user is matched by sub even if the email changed', async () => {
  const { flow, me, deps } = setup(claims({ email: 'renamed@ucsd.edu', sub: 'sub-9' }));
  const id = newId();
  deps.db.prepare("INSERT INTO users (id,email,email_verified,google_sub,created_at) VALUES (?,?,1,'sub-9','x')").run(id, 'old@ucsd.edu');
  const { cookies } = await flow();
  expect(((await (await me(cookies.tp_session!)).json()) as { email: string }).email).toBe('old@ucsd.edu');
  expect(deps.db.prepare('SELECT COUNT(*) n FROM users').get()).toEqual({ n: 1 });
});

const clearedAll = (cookies: Record<string, string>) => {
  expect(cookies.tp_g_state).toBe('');
  expect(cookies.tp_g_verifier).toBe('');
  expect(cookies.tp_g_return).toBe('');
  expect(cookies.tp_session).toBeUndefined();
};

test('R20: Workspace (hd) and @gmail.com addresses are trusted', async () => {
  const ws = setup(claims({ email: 'x@ucsd.edu', hd: 'ucsd.edu' }));
  expect((await ws.flow()).cb.headers.get('location')).toBe('/migrate');
  const gm = setup(claims({ email: 'x@gmail.com', hd: undefined }));
  const r = await gm.flow();
  expect(r.cb.headers.get('location')).toBe('/migrate');
  expect(r.cookies.tp_session).toBeTruthy();
});

test('R20: a verified third-party address without hd is unsupported and touches no row', async () => {
  const { flow, deps, post } = setup(claims({ email: 'x@yahoo.com', hd: undefined }));
  await post('/api/auth/signup', { email: 'x@yahoo.com', password: 'hunter2hunter2' });
  const token = /token=([\w-]+)/.exec(deps.mailer.sent[0]!.text)![1]!;
  expect((await post('/api/auth/verify', { token, password: 'hunter2hunter2' })).status).toBe(200);
  const { cb, cookies } = await flow();
  expect(cb.headers.get('location')).toBe('/?auth=google-unsupported');
  clearedAll(cookies);
  expect((await post('/api/auth/login', { email: 'x@yahoo.com', password: 'hunter2hunter2' })).status).toBe(200);
  expect(deps.db.prepare("SELECT google_sub s FROM users WHERE email='x@yahoo.com'").get()).toEqual({ s: null });
});

test('flow cookies are cleared on unverified and failed-exchange outcomes', async () => {
  const u = await setup(claims({ email_verified: false })).flow();
  clearedAll(u.cookies);
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const s = setup();
  s.deps.fetch = (async () => new Response('{}', { status: 500 })) as unknown as typeof fetch;
  const f = await s.flow();
  expect(f.cb.headers.get('location')).toBe('/?auth=google-failed');
  clearedAll(f.cookies);
  const logged = JSON.stringify(log.mock.calls);
  expect(logged).not.toContain('test-google-secret');
  expect(logged).not.toContain('thecode');
  log.mockRestore();
});

test('malformed id_tokens and unnormalizable emails end in google-failed', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  for (const id_token of ['nodots', `${b64({})}.${Buffer.from('not json {{').toString('base64url')}.sig`]) {
    const s = setup();
    s.deps.fetch = (async () => new Response(JSON.stringify({ id_token }), { status: 200 })) as unknown as typeof fetch;
    const f = await s.flow();
    expect(f.cb.headers.get('location')).toBe('/?auth=google-failed');
    clearedAll(f.cookies);
  }
  const bad = setup(claims({ email: 'not-an-email' }));
  const f = await bad.flow();
  expect(f.cb.headers.get('location')).toBe('/?auth=google-failed');
  expect(bad.deps.db.prepare('SELECT COUNT(*) n FROM users').get()).toEqual({ n: 0 });
  expect(JSON.stringify(log.mock.calls)).not.toContain('not json');
  log.mockRestore();
});

test('a hostile tp_g_return cookie never leaves the origin', async () => {
  for (const evil of ['//evil.com', '/\\evil.com', 'https://evil.com']) {
    const { app, jar } = setup();
    const start = await app.request('/api/auth/google');
    const c = jar(start);
    const cb = await app.request(`/api/auth/google/callback?code=c&state=${c.tp_g_state}`, {
      headers: { Cookie: `tp_g_state=${c.tp_g_state}; tp_g_verifier=${c.tp_g_verifier}; tp_g_return=${encodeURIComponent(evil)}` },
    });
    expect(cb.headers.get('location')).toBe('/');
  }
});

test('the callback is rate limited per IP before any outbound call', async () => {
  const { app, calls, jar, cookieHeader } = setup();
  const ip = { 'x-real-ip': '9.9.9.9' };
  for (let i = 0; i < 30; i++) await app.request('/api/auth/google/callback?code=c&state=s', { headers: ip });
  const start = await app.request('/api/auth/google');
  const c = jar(start);
  const res = await app.request(`/api/auth/google/callback?code=c&state=${c.tp_g_state}`, { headers: { ...ip, Cookie: cookieHeader(c) } });
  expect(res.headers.get('location')).toBe('/?auth=google-failed');
  expect(calls).toHaveLength(0);
  // Another IP with the same valid flow gets through.
  const ok = await app.request(`/api/auth/google/callback?code=c&state=${c.tp_g_state}`, { headers: { 'x-real-ip': '8.8.8.8', Cookie: cookieHeader(c) } });
  expect(ok.headers.get('location')).toBe('/');
  expect(ok.headers.getSetCookie().join(';')).toContain('tp_session=');
});

test('with cookieSecure off the flow cookies omit Secure', async () => {
  const { app, deps } = setup();
  deps.config.cookieSecure = false;
  const res = await app.request('/api/auth/google');
  for (const line of res.headers.getSetCookie()) expect(line).not.toMatch(/Secure/);
});

/** A signed-in personal account, which is who the UCSD check is for. */
function personal(deps: ReturnType<typeof setup>['deps'], email = 'me@gmail.com') {
  const { id } = createUser(deps.db, { email, verified: true, googleSub: `sub-of-${email}` }, now);
  return { id, session: createSession(deps.db, id, now) };
}
const users = (deps: ReturnType<typeof setup>['deps']) => deps.db.prepare('SELECT * FROM users ORDER BY email').all();

test('for=ucsd remembers the purpose in a fourth flow cookie and narrows the account chooser', async () => {
  const { app, jar } = setup();
  const res = await app.request('/api/auth/google?for=ucsd&returnTo=/gallery');
  expect(new URL(res.headers.get('location')!).searchParams.get('hd')).toBe('ucsd.edu');
  expect(jar(res).tp_g_for).toBe('ucsd');
  expect(res.headers.getSetCookie().find((l) => l.startsWith('tp_g_for='))).toMatch(/HttpOnly; SameSite=Lax; Path=\/api\/auth\/google; Max-Age=600; Secure/);
});

test('a UCSD account checks the personal account that stays signed in', async () => {
  const s = setup();
  const { id, session } = personal(s.deps);
  const r = await s.check(session);
  expect(r.to).toBe('/gallery/f/x?ucsd=ok');
  expect(r.cookies.tp_session).toBeUndefined();
  expect(r.cookies.tp_g_for).toBe('');
  expect(await (await s.me(session)).json()).toMatchObject({ email: 'me@gmail.com' });
  expect(hasUcsdAccess(s.deps.db, id)).toBe(true);
  expect(users(s.deps)).toEqual([
    expect.objectContaining({ id, email: 'me@gmail.com', google_sub: 'sub-of-me@gmail.com' }),
  ]);
  expect(identityHashes(s.deps.db, id)).toEqual(expect.arrayContaining([whoByGoogle('sub-1'), whoByEmail('g@ucsd.edu')]));
});

test('a second check is ok and takes the newer UCSD account', async () => {
  const s = setup(claims({ sub: 'other-ucsd', email: 'h@eng.ucsd.edu', hd: 'eng.ucsd.edu' }));
  const { id, session } = personal(s.deps);
  openGallery(s.deps.db, id, [whoByGoogle('sub-1')]);
  expect((await s.check(session)).to).toBe('/gallery/f/x?ucsd=ok');
  expect((await s.check(session)).to).toBe('/gallery/f/x?ucsd=ok');
  const open = s.deps.db.prepare('SELECT who_sha256 AS who FROM ucsd_open ORDER BY who').all().map((row) => row.who);
  expect(open).toEqual([whoByGoogle('other-ucsd'), whoByEmail('h@eng.ucsd.edu')].sort());
});

test.each([
  ['/gallery?a=1', '/gallery?a=1&ucsd=ok'],
  // The file that waits behind the check.
  ['/gallery/MATH-20D/FA26?open=0b0e1a52-7c1f-4d7e-9a55-3f1f6d1c2b3a', '/gallery/MATH-20D/FA26?open=0b0e1a52-7c1f-4d7e-9a55-3f1f6d1c2b3a&ucsd=ok'],
  ['/gallery?ucsd=failed&a=x%20y#top?', '/gallery?a=x%20y&ucsd=ok#top?'],
  ['/..//evil.com', '/..//evil.com?ucsd=ok'],
  ['//evil.com', '/?ucsd=ok'],
  ['/gallery?%75csd=failed&u%63sd&a=1&xucsd=2&%zz=3', '/gallery?a=1&xucsd=2&%zz=3&ucsd=ok'],
  // Line breaks to a regular expression, and ordinary characters in an address.
  ['/gallery#a\u2028b\u2029c', '/gallery?ucsd=ok#a%E2%80%A8b%E2%80%A9c'],
  ['/gal\u2028lery?a=\u2029', '/gal%E2%80%A8lery?a=%E2%80%A9&ucsd=ok'],
])('returnTo %s comes back as %s', async (returnTo, expected) => {
  const s = setup();
  expect((await s.check(personal(s.deps).session, returnTo)).to).toBe(expected);
});

test.each([
  ['a gmail address', { email: 'x@gmail.com', hd: undefined }],
  ['ucsd.edu without hd', { hd: undefined }],
  ['another hd', { hd: 'evil.edu' }],
  ['a UCSD hd on another address', { email: 'x@evil.edu' }],
  ['an unverified address', { email_verified: false }],
])('%s is not-ucsd and writes nothing', async (_name, over) => {
  const s = setup(claims(over));
  const { session } = personal(s.deps);
  const before = users(s.deps);
  expect((await s.check(session)).to).toBe('/gallery/f/x?ucsd=not-ucsd');
  expect(users(s.deps)).toEqual(before);
  const anonymous = await s.check(null);
  expect(anonymous.to).toBe('/gallery/f/x?ucsd=not-ucsd');
  expect(anonymous.cookies.tp_session).toBeUndefined();
  expect(users(s.deps)).toEqual(before);
});

/** The addresses of the accounts that may open files. */
const openTo = (deps: ReturnType<typeof setup>['deps']) =>
  (users(deps) as { id: string; email: string }[]).filter(({ id }) => hasUcsdAccess(deps.db, id)).map(({ email }) => email);

test('one UCSD account checks one account at a time, and the last one has it', async () => {
  const s = setup();
  const [first, second] = [personal(s.deps), personal(s.deps, 'two@gmail.com')];
  for (const [who, email] of [[first, 'me@gmail.com'], [second, 'two@gmail.com'], [first, 'me@gmail.com']] as const) {
    expect((await s.check(who.session)).to).toBe('/gallery/f/x?ucsd=ok');
    expect(openTo(s.deps)).toEqual([email]);
  }
});

test('the account that UCSD Google itself signs in to counts as one of them', async () => {
  const s = setup();
  await s.flow();
  expect(openTo(s.deps)).toEqual(['g@ucsd.edu']);
  const { session } = personal(s.deps);
  expect((await s.check(session)).to).toBe('/gallery/f/x?ucsd=ok');
  expect(openTo(s.deps)).toEqual(['me@gmail.com']);
  // Whoever has just signed in with UCSD Google is not asked for it again, wherever they did.
  await s.flow();
  expect(openTo(s.deps)).toEqual(['g@ucsd.edu']);
  await s.check(session);
  await s.check(null);
  expect(openTo(s.deps)).toEqual(['g@ucsd.edu']);
});

test('UCSD Google and the accounts that its address has made are one person', async () => {
  const s = setup();
  const own = ['g@ucsd.edu', 'g+1@ucsd.edu', 'g+2@ucsd.edu'].map((email) => {
    const { id } = createUser(s.deps.db, { email, verified: true, passwordHash: 'x' }, now);
    openGalleryByAddress(s.deps.db, id);
    return createSession(s.deps.db, id, now);
  });
  expect(openTo(s.deps)).toEqual(['g+2@ucsd.edu']);
  await s.check(own[1]!);
  expect(openTo(s.deps)).toEqual(['g+1@ucsd.edu']);
  await s.flow();
  expect(openTo(s.deps)).toEqual(['g@ucsd.edu']);
});

test('an address that has passed to another UCSD Google account opens files for that one alone', async () => {
  const s = setup(claims({ sub: 'new-holder' }));
  const { id } = createUser(s.deps.db, { email: 'g@ucsd.edu', verified: true, googleSub: 'old-holder' }, now);
  openGallery(s.deps.db, id, [whoByGoogle('old-holder')]);
  await s.flow();
  expect(users(s.deps)).toEqual([expect.objectContaining({ google_sub: 'new-holder' })]);
  expect(identityHashes(s.deps.db, id)).not.toContain(whoByGoogle('old-holder'));
  expect(openTo(s.deps)).toEqual(['g@ucsd.edu']);
  expect((await s.check(personal(s.deps).session)).to).toBe('/gallery/f/x?ucsd=ok');
  expect(openTo(s.deps)).toEqual(['me@gmail.com']);
});

test('a sign-in with a Google account that is not of UCSD opens nothing', async () => {
  for (const over of [{ email: 'x@gmail.com', hd: undefined }, { email: 'x@evil.edu', hd: 'evil.edu' }, { hd: 'evil.edu' }]) {
    const s = setup(claims(over));
    await s.flow();
    expect([users(s.deps).length, openTo(s.deps)]).toEqual([1, []]);
  }
});

test('a session gone by the callback makes it an ordinary sign-in as the UCSD account', async () => {
  const s = setup();
  const { id, session } = personal(s.deps);
  const r = await s.check(session, '/gallery?a=1&ucsd=failed', () => deleteUserSessions(s.deps.db, id));
  expect(r.to).toBe('/gallery?a=1');
  expect(await (await s.me(r.cookies.tp_session!)).json()).toMatchObject({ email: 'g@ucsd.edu' });
  expect(users(s.deps)).toEqual([
    expect.objectContaining({ email: 'g@ucsd.edu', google_sub: 'sub-1' }),
    expect.objectContaining({ id }),
  ]);
  expect(openTo(s.deps)).toEqual(['g@ucsd.edu']);
});

test('a session due for renewal gets its cookie again', async () => {
  const s = setup();
  const { session } = personal(s.deps);
  s.deps.now = () => new Date(now.getTime() + 2 * 86_400_000);
  s.deps.fetch = (async () =>
    new Response(JSON.stringify({ id_token: fakeIdToken(claims({ exp: now.getTime() / 1000 + 3 * 86_400 })) }))) as unknown as typeof fetch;
  expect((await s.check(session)).cookies.tp_session).toBe(session);
});

test('what would be google-failed goes back to returnTo as ucsd=failed', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const s = setup();
  const { session } = personal(s.deps);
  expect((await s.check(session, '/gallery/f/x', undefined, 'wrong')).to).toBe('/gallery/f/x?ucsd=failed');
  const bad = setup(claims({ email: 'not-an-email' }));
  expect((await bad.check(personal(bad.deps).session)).to).toBe('/gallery/f/x?ucsd=failed');
  s.deps.fetch = (async () => new Response('{}', { status: 500 })) as unknown as typeof fetch;
  const r = await s.check(session);
  expect(r.to).toBe('/gallery/f/x?ucsd=failed');
  expect(r.cookies.tp_g_for).toBe('');
  log.mockRestore();
});

test('an ordinary start drops a purpose left by an abandoned check, and so does the callback', async () => {
  const s = setup();
  const res = await s.app.request('/api/auth/google', { headers: { Cookie: 'tp_g_for=ucsd' } });
  expect(res.headers.getSetCookie().find((l) => l.startsWith('tp_g_for='))).toMatch(/^tp_g_for=;.*Max-Age=0/);
  expect((await s.flow()).cookies.tp_g_for).toBe('');
});

test('only the literal ucsd is a purpose, and none is while the gallery is off', async () => {
  for (const [query, enabled] of [['for=UCSD', true], ['for=ucsd', false]] as const) {
    const s = setup(claims({ email: 'x@gmail.com', hd: undefined }));
    s.deps.config.gallery.enabled = enabled;
    const start = await s.app.request(`/api/auth/google?${query}&returnTo=/gallery`);
    expect(start.headers.getSetCookie()).toHaveLength(3);
    expect(new URL(start.headers.get('location')!).searchParams.has('hd')).toBe(false);
    const c = s.jar(start);
    // A purpose cookie that says ucsd anyway only counts while the gallery is on.
    const cb = await s.app.request(`/api/auth/google/callback?code=c&state=${c.tp_g_state}`, {
      headers: { Cookie: `${s.cookieHeader(c)}; tp_g_for=${enabled ? 'UCSD' : 'ucsd'}` },
    });
    expect(cb.headers.get('location')).toBe('/gallery');
    expect(s.jar(cb).tp_session).toBeTruthy();
  }
});
