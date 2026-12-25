import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { start } from './start';

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.stubEnv('TP_ORIGIN', 'http://localhost:5173');
  vi.stubEnv('TP_DB_PATH', ':memory:');
  vi.stubEnv('TP_MAIL_TRANSPORT', 'memory');
  vi.stubEnv('TP_RMP_REFRESH', 'off');
  vi.stubEnv('TP_PORT', '0'); // any free port
});
afterEach(() => {
  vi.unstubAllEnvs();
  log.mockRestore();
});

async function listening(running: ReturnType<typeof start>): Promise<string> {
  if (!running.server.listening) await once(running.server, 'listening');
  return `http://127.0.0.1:${(running.server.address() as AddressInfo).port}`;
}
const stopped = (running: ReturnType<typeof start>) => new Promise<void>((done) => running.stop(done));

test('start() listens with the configuration in the environment and serves the app', async () => {
  const running = start();
  try {
    const res = await fetch(`${await listening(running)}/api/health`);
    expect([res.status, await res.json()]).toEqual([200, { ok: true }]);
  } finally {
    await stopped(running);
  }
  expect(running.server.listening).toBe(false);
});

test('a second stop(), during the shutdown or after it, joins the same shutdown instead of closing twice', async () => {
  const running = start();
  await listening(running);
  await Promise.all([stopped(running), stopped(running)]);
  await stopped(running);
  expect(running.server.listening).toBe(false);
});

test('the SIGTERM handler stays on until the shutdown has finished, so a second signal mid-drain is absorbed', async () => {
  const before = process.listenerCount('SIGTERM');
  const running = start();
  await listening(running);
  expect(process.listenerCount('SIGTERM')).toBe(before + 1);

  const done = stopped(running);
  expect(process.listenerCount('SIGTERM')).toBe(before + 1); // still draining
  await done;
  expect(process.listenerCount('SIGTERM')).toBe(before);
});

test('start(extra) mounts the routes its extra returns, ahead of the guard', async () => {
  const seen: unknown[] = [];
  const running = start((deps) => {
    seen.push(deps.config.origin);
    return (app) => {
      app.post('/api/hooks/ping', (c) => c.json({ pong: true }));
    };
  });
  try {
    const base = await listening(running);
    // No Origin header: the guard would turn this away.
    const res = await fetch(`${base}/api/hooks/ping`, { method: 'POST' });
    expect([res.status, await res.json()]).toEqual([200, { pong: true }]);
    expect((await fetch(`${base}/api/hooks/other`, { method: 'POST' })).status).toBe(403);
  } finally {
    await stopped(running);
  }
  expect(seen).toEqual(['http://localhost:5173']);
});

test('an upload has 30 minutes to arrive', async () => {
  const running = start();
  try {
    await listening(running);
    expect((running.server as Server).requestTimeout).toBe(30 * 60_000);
  } finally {
    await stopped(running);
  }
});

test('the gallery directories are made when it is on, and free space is that of their disk; off, nothing touches the disk', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tp-start-'));
  const files = join(dir, 'data', 'gallery');
  const queue = join(dir, 'convert');
  vi.stubEnv('TP_GALLERY_DIR', files);
  vi.stubEnv('TP_GALLERY_QUEUE', queue);
  let free = () => 0;
  const run = async () => {
    const running = start((deps) => void (free = deps.freeBytes));
    await listening(running);
    await stopped(running);
  };
  try {
    await run();
    expect([existsSync(files), existsSync(queue)]).toEqual([false, false]);
    vi.stubEnv('TP_GALLERY', 'on');
    await run();
    expect([existsSync(files), existsSync(queue)]).toEqual([true, true]);
    expect(free()).toBeGreaterThan(0);
    expect(Number.isSafeInteger(free())).toBe(true);
    await run(); // they are there already
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
