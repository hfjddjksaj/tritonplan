import { once } from 'node:events';
import { request, type Server } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { limitRequestTime } from './request-time';

const LIMIT = 200;
const UPLOAD = '/api/gallery/uploads/1b4e28ba-2fa1-41d2-883f-0016d3cca427/file';

let server: Server;
beforeEach(async () => {
  const app = new Hono();
  app.get('/slow', async (c) => {
    await sleep(LIMIT * 2);
    return c.text('done');
  });
  app.get('/unread', (c) => c.text('done'));
  app.all('*', async (c) => c.json({ bytes: (await c.req.arrayBuffer().catch(() => new ArrayBuffer(0))).byteLength }));
  server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }) as Server;
  limitRequestTime(server, { requestMs: LIMIT, uploadMs: 5_000 });
  await once(server, 'listening');
});
afterEach(() => {
  server.closeAllConnections();
  server.close();
});

/** Sends ten bytes, one every `gapMs`. Resolves with the answer, how many bytes got out, and how long the connection was open. */
async function drip(method: string, path: string, gapMs: number) {
  const began = performance.now();
  const req = request({ port: (server.address() as AddressInfo).port, method, path, agent: false, headers: { 'Content-Length': 10 } });
  let status: number | undefined;
  let text = '';
  req.on('error', () => {});
  req.on('response', (res) => {
    status = res.statusCode;
    res.on('data', (d) => (text += d)).on('error', () => {});
  });
  const closed = once(req, 'close').then(() => performance.now() - began);
  let sent = 0;
  for (; sent < 10 && !req.destroyed; sent++) {
    req.write('x');
    await sleep(gapMs);
  }
  req.end();
  return { ms: await closed, sent, status, text };
}

test('a body that takes longer than the limit ends with 408 and the connection', async () => {
  const others = [['POST', '/api/auth/login'], ['PUT', '/api/calendar'], ['POST', UPLOAD], ['PUT', `${UPLOAD}/x`], ['PUT', `//x${UPLOAD}`], ['PUT', UPLOAD.replace('/file', '%2ffile')]] as const;
  await Promise.all(others.map(async ([method, path]) => {
    const res = await drip(method, path, 80);
    expect(res.status, path).toBe(408);
    expect(res.sent, path).toBeLessThan(10);
    expect(res.ms, path).toBeGreaterThan(LIMIT - 20);
  }));
});

test('an upload has a limit of its own, which is the one the server enforces', async () => {
  // However the path is written that Hono routes there.
  const written = [UPLOAD, `${UPLOAD}?x=1`, UPLOAD.replace('/file', '/%66ile'), UPLOAD.replace('/api', '/api/x/../.'), `http://127.0.0.1${UPLOAD}`];
  await Promise.all(written.map(async (path) => {
    expect(await drip('PUT', path, 50), path).toMatchObject({ status: 200, text: '{"bytes":10}' });
  }));
  expect(server.requestTimeout).toBe(5_000);
  // Node's limit on the headers alone stays as it was.
  expect(server.headersTimeout).toBe(60_000);
});

test('a target that is no path of ours does no harm', async () => {
  for (const target of ['*', `http://a:b@127.0.0.1${UPLOAD}`, 'http://[', '/%', '/%zz']) {
    const socket = connect((server.address() as AddressInfo).port, '127.0.0.1').on('error', () => {});
    socket.resume().end(`PUT ${target} HTTP/1.1\r\nHost: x\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    await new Promise((closed) => socket.on('close', closed));
  }
  expect((await drip('PUT', UPLOAD, 1)).status).toBe(200);
});

test('a body nobody reads is limited too', async () => {
  const res = await drip('GET', '/unread', 80);
  expect(res).toMatchObject({ status: 200, text: 'done' });
  expect(res.sent).toBeLessThan(10);
});

test('a request that has arrived whole may take as long as it likes to answer', async () => {
  const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/slow`);
  expect([res.status, await res.text()]).toEqual([200, 'done']);
});
