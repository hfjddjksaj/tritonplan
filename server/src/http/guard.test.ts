import { Hono } from 'hono';
import { expect, test } from 'vitest';
import { createApp } from '../app';
import { createSession } from '../auth/sessions';
import { testDeps } from '../test-helpers';
import { clientIp, requireUser, sameOriginJson, type AppEnv } from './guard';
import { createRateLimiter } from './rate-limit';

const ORIGIN = 'https://tritonplan.cn';
const post = (app: { request: (p: string, i?: RequestInit) => Response | Promise<Response> }, headers: Record<string, string>, path = '/api/x') =>
  app.request(path, { method: 'POST', headers, body: '{}' });

test('sameOriginJson blocks cross-site and non-JSON writes, lets GET through', async () => {
  const deps = testDeps();
  const app = new Hono();
  app.use('/api/*', sameOriginJson(deps.config));
  app.all('/api/x', (c) => c.json({ ok: true }));
  const json = { 'Content-Type': 'application/json' };

  expect((await post(app, json)).status).toBe(403);
  expect((await post(app, { ...json, Origin: 'https://evil.com' })).status).toBe(403);
  expect((await post(app, { ...json, Origin: 'null' })).status).toBe(403);
  expect((await post(app, { Origin: ORIGIN, 'Content-Type': 'text/plain' })).status).toBe(403);
  expect((await post(app, { Origin: ORIGIN })).status).toBe(403);
  const denied = await post(app, { ...json, Origin: 'https://evil.com' });
  expect(await denied.json()).toEqual({ error: 'forbidden' });

  expect((await post(app, { Origin: ORIGIN, 'Content-Type': 'application/json' })).status).toBe(200);
  expect((await post(app, { Origin: ORIGIN, 'content-type': 'application/JSON; charset=utf-8' })).status).toBe(200);
  expect((await app.request('/api/x')).status).toBe(200);
  expect((await app.request('/api/x', { method: 'HEAD' })).status).toBe(200);
  for (const m of ['PUT', 'PATCH', 'DELETE']) {
    expect((await app.request('/api/x', { method: m })).status).toBe(403);
  }
});

test('sameOriginJson lets a raw body through for a gallery upload only, and only from our origin', async () => {
  const deps = testDeps();
  const app = new Hono();
  app.use('/api/*', sameOriginJson(deps.config));
  app.all('/api/*', (c) => c.json({ ok: true }));
  const id = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
  const upload = `/api/gallery/uploads/${id}/file`;
  const status = async (path: string, over: { method?: string; origin?: string | null; type?: string } = {}) => {
    const { method = 'PUT', origin = ORIGIN, type = 'application/octet-stream' } = over;
    return (await app.request(path, { method, headers: { 'Content-Type': type, ...(origin && { Origin: origin }) }, body: 'x' })).status;
  };

  expect(await status(upload)).toBe(200);
  expect(await status(`${upload}?x=1`)).toBe(200);
  expect(await status(upload, { type: 'application/json' })).toBe(200);
  for (const origin of [null, 'null', 'https://evil.com', `${ORIGIN}.evil.com`]) {
    expect(await status(upload, { origin }), String(origin)).toBe(403);
  }
  for (const type of ['', 'text/plain', 'application/octet-stream-x', 'multipart/form-data']) {
    expect(await status(upload, { type }), type).toBe(403);
  }
  for (const method of ['POST', 'PATCH', 'DELETE']) expect(await status(upload, { method }), method).toBe(403);
  for (const path of [
    '/api/sync',
    '/api/gallery/uploads',
    `/api/gallery/uploads/${id}`,
    `${upload}/`,
    `${upload}/more`,
    `/api/x${upload}`,
    '/api/gallery/uploads/not-a-uuid/file',
    `/api/gallery/uploads/${id}x/file`,
  ]) {
    expect(await status(path), path).toBe(403);
  }
});

test('createApp guards every /api write, even to routes that do not exist', async () => {
  const app = createApp(testDeps());
  const res = await post(app, { 'Content-Type': 'application/json' }, '/api/nope');
  expect(res.status).toBe(403);
  expect(await res.json()).toEqual({ error: 'forbidden' });
  expect((await app.request('/api/health')).status).toBe(200);
});

test('requireUser: 401 without a valid cookie, sets vars, re-sends cookie on refresh', async () => {
  const deps = testDeps();
  deps.db.prepare('insert into users (id, email, created_at) values (?, ?, ?)').run('u1', 'a@b.com', '2026-01-01T00:00:00Z');
  const app = new Hono<AppEnv>();
  app.use('/me', requireUser(deps, createRateLimiter(deps.now)));
  app.get('/me', (c) => c.json({ id: c.get('userId'), tok: c.get('sessionToken') }));

  const none = await app.request('/me');
  expect(none.status).toBe(401);
  expect(await none.json()).toEqual({ error: 'unauthorized' });
  expect((await app.request('/me', { headers: { Cookie: 'tp_session=bogus' } })).status).toBe(401);

  // Created Jan 14 00:00, "now" is Jan 15 12:00 -> 28.5 days left -> refresh.
  const tok = createSession(deps.db, 'u1', new Date('2026-01-14T00:00:00Z'));
  const ok = await app.request('/me', { headers: { Cookie: `other=1; tp_session=${tok}` } });
  expect(ok.status).toBe(200);
  expect(await ok.json()).toEqual({ id: 'u1', tok });
  expect(ok.headers.get('set-cookie')).toContain(`tp_session=${tok}; HttpOnly`);

  const fresh = createSession(deps.db, 'u1', deps.now());
  const noRefresh = await app.request('/me', { headers: { Cookie: `tp_session=${fresh}` } });
  expect(noRefresh.status).toBe(200);
  expect(noRefresh.headers.get('set-cookie')).toBeNull();
});

test('requireUser: an account has 3000 requests per quarter hour; past that 429, and nobody else is affected', async () => {
  let t = Date.parse('2026-01-15T12:00:00.000Z');
  const deps = testDeps({ now: () => new Date(t) });
  for (const id of ['u1', 'u2']) {
    deps.db.prepare('insert into users (id, email, created_at) values (?, ?, ?)').run(id, `${id}@b.com`, '2026-01-01T00:00:00Z');
  }
  const app = new Hono<AppEnv>();
  app.use('/me', requireUser(deps, createRateLimiter(deps.now)));
  app.get('/me', (c) => c.json({ id: c.get('userId') }));
  const as = (tok: string) => app.request('/me', { headers: { Cookie: `tp_session=${tok}` } });
  const one = createSession(deps.db, 'u1', deps.now());
  const two = createSession(deps.db, 'u2', deps.now());

  // Signed-out requests spend nobody's budget.
  for (let i = 0; i < 50; i++) expect((await as('bogus')).status).toBe(401);
  for (let i = 0; i < 3000; i++) expect((await as(one)).status).toBe(200);
  const over = await as(one);
  expect(over.status).toBe(429);
  expect(await over.json()).toEqual({ error: 'rate_limited', retryAfter: 900 });
  // The budget is the account's: a second session of the same account is over it too, another account is not.
  expect((await as(createSession(deps.db, 'u1', deps.now()))).status).toBe(429);
  expect((await as(two)).status).toBe(200);

  t += 900_000;
  expect((await as(one)).status).toBe(200);
});

test('clientIp buckets IPv6 to /64 and unwraps IPv4-mapped addresses', async () => {
  const app = new Hono();
  app.get('/ip', (c) => c.text(clientIp(c)));
  const ip = async (v: string) => (await app.request('/ip', { headers: { 'X-Real-IP': v } })).text();
  expect(await ip('203.0.113.9')).toBe('203.0.113.9');
  const a = await ip('2001:db8:1:2:aaaa:bbbb:cccc:dddd');
  expect(a).toBe(await ip('2001:0DB8:1:2::1'));
  expect(a).not.toBe(await ip('2001:db8:1:3::1'));
  expect(await ip('::ffff:1.2.3.4')).toBe('1.2.3.4');
});

test('clientIp reads X-Real-IP, else "local"', async () => {
  const app = new Hono();
  app.get('/ip', (c) => c.text(clientIp(c)));
  expect(await (await app.request('/ip', { headers: { 'X-Real-IP': '1.2.3.4' } })).text()).toBe('1.2.3.4');
  expect(await (await app.request('/ip')).text()).toBe('local');
});
