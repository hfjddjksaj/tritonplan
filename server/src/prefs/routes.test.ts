import { expect, test } from 'vitest';
import type { StateSnapshot } from '@triton/shared';
import { createApp } from '../app';
import { createSession } from '../auth/sessions';
import { createUser } from '../auth/users';
import { testDeps } from '../test-helpers';

const now = new Date('2026-01-15T12:00:00.000Z');

function setup() {
  const deps = testDeps();
  const app = createApp(deps);
  const mk = (email: string) => {
    const u = createUser(deps.db, { email, verified: true, passwordHash: null, googleSub: null }, now);
    return { ...u, email, token: createSession(deps.db, u.id, now) };
  };
  const raw = (text: string, token?: string) =>
    app.request('/api/prefs', {
      method: 'PUT',
      headers: { Origin: 'https://tritonplan.cn', 'Content-Type': 'application/json', ...(token ? { Cookie: `tp_session=${token}` } : {}) },
      body: text,
    });
  const send = (method: string, path: string, body: unknown, token?: string) =>
    app.request(path, {
      method,
      headers: { Origin: 'https://tritonplan.cn', 'Content-Type': 'application/json', ...(token ? { Cookie: `tp_session=${token}` } : {}) },
      body: JSON.stringify(body),
    });
  const get = (path: string, token?: string) => app.request(path, { headers: token ? { Cookie: `tp_session=${token}` } : {} });
  const state = async (token: string) => {
    const res = await get('/api/state', token);
    expect(res.status).toBe(200);
    return (await res.json()) as StateSnapshot;
  };
  return { deps, mk, get, send, raw, state };
}

test('a new account has no prefs', async () => {
  const { mk, state } = setup();
  const a = mk('a@ucsd.edu');
  expect((await state(a.token)).prefs).toBeNull();
});

test('stores, merges and removes keys', async () => {
  const { mk, send, state } = setup();
  const a = mk('a@ucsd.edu');
  const b = mk('b@ucsd.edu');
  expect((await send('PUT', '/api/prefs', { skin: 'winter' }, a.token)).status).toBe(200);
  await send('PUT', '/api/prefs', { glassFill: 0.6, glassBlur: 9 }, a.token);
  expect((await state(a.token)).prefs).toEqual({ skin: 'winter', glassFill: 0.6, glassBlur: 9 });
  await send('PUT', '/api/prefs', { skin: null }, a.token);
  expect((await state(a.token)).prefs).toEqual({ glassFill: 0.6, glassBlur: 9 });
  expect((await state(b.token)).prefs).toBeNull(); // another account is untouched
});

test.each([
  { glassFill: 0 }, { glassFill: 1 }, { glassBlur: 0 }, { glassBlur: 64 }, { skin: 'a'.repeat(32) }, { news: 'skins' },
])('takes %j, the last value each way', async (body) => {
  const { mk, send, state } = setup();
  const a = mk('a@ucsd.edu');
  expect((await send('PUT', '/api/prefs', body, a.token)).status).toBe(200);
  expect((await state(a.token)).prefs).toEqual(body);
});

test.each([
  { skin: 'Winter' }, { skin: '' }, { skin: 'a'.repeat(33) }, { skin: 5 }, { news: 'Skins!' }, { news: true }, { glassFill: 1.5 }, { glassFill: '0.5' },
  { glassBlur: -1 }, { glassBlur: 65 }, { other: 1 }, { skin: { a: 1 } }, [], 'winter', null,
])('refuses %j', async (body) => {
  const { mk, send, state } = setup();
  const a = mk('a@ucsd.edu');
  const res = await send('PUT', '/api/prefs', body, a.token);
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: 'invalid_request' });
  expect((await state(a.token)).prefs).toBeNull();
});

test.each(['{"__proto__":{"skin":"x"}}', '{"constructor":{"prototype":{}}}', '{skin:winter}'])('refuses raw %s', async (text) => {
  const { mk, raw, state } = setup();
  const a = mk('a@ucsd.edu');
  expect((await raw(text, a.token)).status).toBe(400);
  expect((await state(a.token)).prefs).toBeNull(); // nothing was stored
});

test('413 over 1 KB', async () => {
  const { mk, send, state } = setup();
  const a = mk('a@ucsd.edu');
  const res = await send('PUT', '/api/prefs', { skin: 'a', pad: 'x'.repeat(2000) }, a.token);
  expect(res.status).toBe(413);
  expect(await res.json()).toEqual({ error: 'too_large' });
  expect((await state(a.token)).prefs).toBeNull();
});

test('401 signed out', async () => {
  const { send } = setup();
  expect((await send('PUT', '/api/prefs', { skin: 'winter' })).status).toBe(401);
});

test('gone with the account', async () => {
  const { deps, mk, send } = setup();
  const a = mk('a@ucsd.edu');
  await send('PUT', '/api/prefs', { skin: 'winter' }, a.token);
  const rows = () => (deps.db.prepare("SELECT COUNT(*) AS n FROM user_docs WHERE kind = 'prefs'").get() as { n: number }).n;
  expect(rows()).toBe(1);
  deps.db.prepare('DELETE FROM users WHERE id = ?').run(a.id);
  expect(rows()).toBe(0);
});

test('GET answers what is stored, to its own account only', async () => {
  const { mk, send, get } = setup();
  const a = mk('a@ucsd.edu');
  const b = mk('b@ucsd.edu');
  const read = async (token: string) => {
    const res = await get('/api/prefs', token);
    return [res.status, await res.json()];
  };
  expect(await read(a.token)).toEqual([200, {}]);
  await send('PUT', '/api/prefs', { skin: 'winter' }, a.token);
  expect(await read(a.token)).toEqual([200, { skin: 'winter' }]);
  await send('PUT', '/api/prefs', { news: 'skins' }, a.token);
  expect(await read(a.token)).toEqual([200, { skin: 'winter', news: 'skins' }]);
  expect(await read(b.token)).toEqual([200, {}]);
});

test('GET reads a damaged row as empty', async () => {
  const { deps, mk, get } = setup();
  const a = mk('a@ucsd.edu');
  deps.db.prepare("INSERT INTO user_docs (user_id, kind, data, updated_at) VALUES (?, 'prefs', '{oops', 'x')").run(a.id);
  expect(await (await get('/api/prefs', a.token)).json()).toEqual({});
});

test('GET is 401 signed out', async () => {
  const { get } = setup();
  const res = await get('/api/prefs');
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: 'unauthorized' });
});
