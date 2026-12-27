import { once } from 'node:events';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { request, type IncomingMessage, type Server } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Deps, Mount } from './app';
import { createSession } from './auth/sessions';
import { createUser } from './auth/users';
import { openDb } from './db/db';
import { getFile, insertFile, setState } from './gallery/store';
import { start } from './start';
import { openGalleryByAddress } from './gallery/access';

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

describe('a gallery whose directories cannot be used', () => {
  let dir: string;
  let error: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'tp-start-'));
    vi.stubEnv('TP_GALLERY', 'on');
    vi.stubEnv('TP_GALLERY_DIR', join(dir, 'files'));
    vi.stubEnv('TP_GALLERY_QUEUE', join(dir, 'queue'));
    error = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    error.mockRestore();
    rmSync(dir, { recursive: true, force: true });
  });

  /** The planner answers, the gallery is not there, and the log has said why, once. */
  async function startsWithout(why: RegExp) {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const running = start();
    try {
      const base = await listening(running);
      expect((await fetch(`${base}/api/health`)).status).toBe(200);
      const courses = await fetch(`${base}/api/gallery/courses`);
      expect([courses.status, await courses.json()]).toEqual([404, { error: 'not_found' }]);
      vi.advanceTimersByTime(2 * 3_600_000);
      await sleep(20);
      expect(error.mock.calls).toEqual([[expect.stringMatching(why)]]);
    } finally {
      vi.useRealTimers();
      await stopped(running);
    }
  }

  test.each(['files', 'queue'])('a file in the place of its %s: the planner starts without it', async (name) => {
    writeFileSync(join(dir, name), 'x');
    await startsWithout(new RegExp(`^Gallery: off.*${name === 'files' ? 'TP_GALLERY_DIR' : 'TP_GALLERY_QUEUE'}.*E[A-Z]+$`));
  });

  test.each(['TP_GALLERY_DIR', 'TP_GALLERY_QUEUE'])('%s not set: the planner starts without it', async (name) => {
    vi.stubEnv(name, '');
    await startsWithout(new RegExp(`^Gallery: off.*${name}`));
  });

  test.skipIf(process.platform === 'win32').each([
    ['files', 'may not be written', 0o500],
    ['queue', 'is closed', 0],
  ])('its %s directory %s: the planner starts without it (POSIX modes)', async (name, _what, mode) => {
    mkdirSync(join(dir, name));
    chmodSync(join(dir, name), mode);
    try {
      await startsWithout(/^Gallery: off.*EACCES$/);
    } finally {
      chmodSync(join(dir, name), 0o700);
    }
  });

  test('one that was missing altogether is made, and what was shown stays so for now: its disk may only be late', async () => {
    const path = join(dir, 'test.db');
    vi.stubEnv('TP_DB_PATH', path);
    const db = openDb(path);
    const { id: uploaderId } = createUser(db, { email: 'me@ucsd.edu', verified: true }, new Date());
    const id = insertFile(db, { course: 'MATH 20D', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], title: null, ext: 'pdf', bytes: 1, uploaderId }, new Date());
    setState(db, id, ['uploading'], 'shown', { pages: 1 }, new Date());
    db.close();
    const stateAfterStart = async () => {
      let state: string | undefined;
      const running = start((deps) => {
        state = getFile(deps.db, id)!.state;
        return (app) => void app.get('/api/hooks/state', (c) => c.text(getFile(deps.db, id)!.state));
      });
      const base = await listening(running);
      for (let n = 0; n < 5; n++) {
        await sleep(20);
        state = await (await fetch(`${base}/api/hooks/state`)).text();
      }
      await stopped(running);
      return state;
    };
    expect(await stateAfterStart()).toBe('shown');
    expect(error.mock.calls).toEqual([[expect.stringMatching(/^Gallery: .*TP_GALLERY_DIR.*missing/)]]);
    // It is there now, and nothing in it: the pages are gone.
    expect(await stateAfterStart()).toBe('failed');
  });

  test.skipIf(process.platform === 'win32')('a queue that belongs to somebody else and can be read is enough: root owns it on the server (POSIX modes)', async () => {
    mkdirSync(join(dir, 'queue'));
    chmodSync(join(dir, 'queue'), 0o500);
    const running = start();
    expect((await fetch(`${await listening(running)}/api/gallery/courses`)).status).toBe(200);
    await stopped(running);
    chmodSync(join(dir, 'queue'), 0o700);
    expect(error).not.toHaveBeenCalled();
  });
});

describe('stopping while requests are under way', () => {
  const ORIGIN = 'http://localhost:5173';
  let dir: string;
  let error: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'tp-stop-'));
    vi.stubEnv('TP_DB_PATH', join(dir, 'test.db'));
    vi.stubEnv('TP_GALLERY', 'on');
    vi.stubEnv('TP_GALLERY_DIR', join(dir, 'files'));
    vi.stubEnv('TP_GALLERY_QUEUE', join(dir, 'queue'));
    error = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    // A write to the closed database would end up here.
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
    rmSync(dir, { recursive: true, force: true });
  });

  /** The server, and one announced upload of 5000 bytes. */
  async function withUpload(mount?: Mount) {
    let deps!: Deps;
    const running = start((d) => {
      deps = d;
      d.freeBytes = () => 40e9;
      return mount;
    });
    const base = await listening(running);
    const { id: userId, email } = createUser(deps.db, { email: 'me@ucsd.edu', verified: true }, new Date());
    openGalleryByAddress(deps.db, userId);
    const headers = { Origin: ORIGIN, Cookie: `tp_session=${createSession(deps.db, userId, new Date())}` };
    const res = await fetch(`${base}/api/gallery/uploads`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ course: 'MATH 20D', quarter: 'WI26', kind: 'syllabus', instructors: ['Jane Doe'], fileName: 'x.pdf', bytes: 5000, newCourse: true }),
    });
    const { id } = (await res.json()) as { id: string };
    const port = Number(new URL(base).port);
    const path = `/api/gallery/uploads/${id}/file`;
    return {
      running, deps, port, path, headers: { ...headers, 'Content-Type': 'application/octet-stream', 'Content-Length': 5000 },
      original: join(dir, 'files', id, 'original.pdf'),
      /** The state in the database the server left behind. */
      stateAfter: () => {
        const db = openDb(join(dir, 'test.db'));
        const state = getFile(db, id)!.state;
        db.close();
        return state;
      },
    };
  }
  const half = `%PDF-1.7${'x'.repeat(2992)}`;
  /** Fails the test instead of hanging it when the server goes on waiting. */
  const stopsSoon = async (running: ReturnType<typeof start>) => {
    // An upload would be waited for until its half hour is over, so there is room for a busy machine.
    const outcome = await Promise.race([stopped(running).then(() => 'stopped'), sleep(4000, 'still waiting')]);
    if (outcome !== 'stopped') (running.server as Server).closeAllConnections();
    expect(outcome).toBe('stopped');
  };

  test('an upload still arriving is ended at once and may be sent again later', async () => {
    const { running, port, path, headers, original, stateAfter } = await withUpload();
    const req = request({ port, method: 'PUT', path, headers });
    const closed = new Promise((done) => req.on('error', () => {}).on('close', done));
    req.write(half);
    await vi.waitFor(() => expect(existsSync(`${original}.part`)).toBe(true));
    await stopsSoon(running);
    // Gone by the time the shutdown is over, because the process ends then.
    expect(existsSync(join(original, '..'))).toBe(false);
    expect(stateAfter()).toBe('uploading');
    await closed;
  });

  test('an upload that begins during the shutdown is ended too; the ordinary request before it is answered', async () => {
    const { running, port, path, headers, stateAfter } = await withUpload((app) => {
      app.get('/api/hooks/slow', async (c) => {
        await sleep(100);
        return c.text('done');
      });
    });
    const socket = connect(port, '127.0.0.1');
    let answered = '';
    socket.on('error', () => {}).on('data', (d) => {
      answered += d;
      // On the connection the server has kept open for the answer.
      const lines = Object.entries(headers).map(([name, value]) => `${name}: ${value}\r\n`).join('');
      socket.write(`PUT ${path} HTTP/1.1\r\nHost: x\r\n${lines}\r\n${half}`);
    });
    socket.write('GET /api/hooks/slow HTTP/1.1\r\nHost: x\r\n\r\n');
    await sleep(30);
    await stopsSoon(running);
    expect(answered).toMatch(/^HTTP\/1.1 200 OK\r\n[^]*done$/);
    expect(stateAfter()).toBe('uploading');
  });

  test('what the converter has finished is taken in while the server runs, and not once it stops', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const { running, deps, port, path, headers } = await withUpload();
      const req = request({ port, method: 'PUT', path, headers, agent: false });
      req.end(half.padEnd(5000));
      const [res] = (await once(req, 'response')) as [IncomingMessage];
      res.resume();
      const [name] = readdirSync(join(dir, 'queue', 'in'));
      const id = name!.slice(0, -4);
      const out = join(dir, 'queue', 'out', id);
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, 'result.json'), '{"ok":false,"reason":"locked"}');
      vi.advanceTimersByTime(2000);
      await vi.waitFor(() => expect(getFile(deps.db, id)).toMatchObject({ state: 'failed', reason: 'locked' }));
      await vi.waitFor(() => expect(existsSync(out)).toBe(false));
      await stopsSoon(running);
      vi.advanceTimersByTime(3_600_000); // the closed database would throw
      await sleep(20);
    } finally {
      vi.useRealTimers();
    }
  });

  test('an upload that has arrived whole is recorded, queued and answered', async () => {
    const { running, deps, port, path, headers, original, stateAfter } = await withUpload();
    let stopping: Promise<void> | undefined;
    // Asked for the time between the file's arrival and its record.
    deps.now = () => {
      if (existsSync(original)) stopping ??= stopped(running);
      return new Date();
    };
    const req = request({ port, method: 'PUT', path, headers, agent: false });
    req.end(half.padEnd(5000));
    const [res] = (await once(req, 'response')) as [IncomingMessage];
    res.resume();
    expect(res.statusCode).toBe(200);
    expect(stopping).toBeDefined();
    await stopping;
    expect(stateAfter()).toBe('converting');
    expect(existsSync(original)).toBe(true);
    expect(readdirSync(join(dir, 'queue', 'in'))).toHaveLength(1);
  });

  test('the database stays open for a request whose client has hung up', async () => {
    const wrote = vi.fn();
    const { running, deps, port } = await withUpload((app) => {
      app.get('/api/hooks/slow', async (c) => {
        await sleep(200);
        deps.db.prepare('SELECT 1').get();
        wrote();
        return c.text('done');
      });
    });
    const req = request({ port, path: '/api/hooks/slow' });
    req.on('error', () => {});
    req.end();
    await sleep(50);
    req.destroy();
    await stopsSoon(running);
    expect(wrote).toHaveBeenCalled();
  });
});
