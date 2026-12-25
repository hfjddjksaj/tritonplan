import { accessSync, constants, mkdirSync } from 'node:fs';
import type { Server } from 'node:http';
import { serve, type ServerType } from '@hono/node-server';
import { createApp, type Deps, type Mount } from './app';
import { assertArgon2Available } from './auth/passwords';
import { loadConfig, type Config } from './config';
import { openDb } from './db/db';
import { freeBytesAt } from './gallery/files';
import { startGallery } from './gallery/pipeline';
import { limitRequestTime, trackUploads } from './http/request-time';
import { createConsoleMailer, createMemoryMailer, type Mailer } from './mail/mailer';
import { createResendMailer } from './mail/resend';
import { startRmpRefresh } from './rmp/refresh';
import { startSharedSweep } from './share/routes';

const MINUTE = 60_000;

export interface Running {
  server: ServerType;
  /** Ends uploads still arriving, drains the listener, then closes the database; `done` is called once both are shut. */
  stop(done?: () => void): void;
}

/** Makes the gallery's directories, and says what is wrong when they cannot be used, or that its own was not there. */
function prepareGallery({ filesDir, queueDir }: Config['gallery']): { trouble?: string; isNew?: boolean } {
  const { R_OK, W_OK, X_OK } = constants;
  // Only the directories in the queue are for the server to write in. The queue itself belongs to root in production.
  let isNew = false;
  for (const [name, dir, use] of [['TP_GALLERY_DIR', filesDir, R_OK | W_OK | X_OK], ['TP_GALLERY_QUEUE', queueDir, R_OK | X_OK]] as const) {
    if (!dir) return { trouble: `${name} is not set` };
    try {
      const made = mkdirSync(dir, { recursive: true });
      accessSync(dir, use);
      if (made && dir === filesDir) isNew = true;
    } catch (e) {
      return { trouble: `the directory ${name} names cannot be used: ${(e as NodeJS.ErrnoException).code}` };
    }
  }
  return { isNew };
}

/**
 * Starts the server from the environment: the database, the timers, the listener. `extra` is for an entry that
 * has routes of its own: what it returns is mounted ahead of the same-origin guard (see createApp).
 */
export function start(extra?: (deps: Deps) => Mount | undefined): Running {
  assertArgon2Available();
  const config = loadConfig(process.env);
  const db = openDb(config.dbPath);

  function buildMailer(): Mailer {
    switch (config.mail.transport) {
      case 'console':
        return createConsoleMailer();
      case 'memory':
        return createMemoryMailer();
      case 'resend':
        return createResendMailer(config.mail.resendApiKey!, config.mail.from, fetch); // loadConfig guarantees the key
    }
  }

  // The planner needs none of it, so whatever is wrong there must not keep it from starting.
  const { trouble, isNew } = config.gallery.enabled ? prepareGallery(config.gallery) : {};
  if (trouble) {
    console.error(`Gallery: off, as ${trouble}`);
    config.gallery.enabled = false;
  }
  const freeBytes = () => freeBytesAt(config.gallery.filesDir);

  const deps: Deps = { db, config, mailer: buildMailer(), now: () => new Date(), fetch, freeBytes };
  const app = createApp(deps, extra?.(deps));
  const stopRmp = config.rmpRefresh ? startRmpRefresh(deps) : () => {};
  const stopSweep = startSharedSweep(deps);
  const stopGallery = startGallery(deps, isNew);
  // A client that hangs up ends its connection but not the work begun for it, so the shutdown waits for these too.
  const answering = new Set<Promise<Response>>();
  const answer = (...request: Parameters<typeof app.fetch>) => {
    const res = app.fetch(...request);
    if (res instanceof Promise) {
      const done = () => answering.delete(res);
      answering.add(res);
      res.then(done, done);
    }
    return res;
  };
  const server = serve({ fetch: answer, port: config.port, hostname: config.host }, (info) => {
    console.log(`TritonPlan API listening on ${info.address}:${info.port}`);
  });
  // Five minutes is Node's own default. A 500 MB file from a dorm or a phone needs longer.
  limitRequestTime(server as Server, { requestMs: 5 * MINUTE, uploadMs: 30 * MINUTE });
  const endUploads = trackUploads(server as Server);

  // systemd sends SIGTERM on stop/restart: drain the listener, then close SQLite so WAL checkpoints cleanly.
  // Uploads are not waited for. They can take half an hour, and nobody else is served meanwhile.
  // The handler stays on until that is done, so a second signal mid-drain joins the shutdown under way instead
  // of ending the process before the database is closed.
  const onTerm = () => stop(() => process.exit(0));
  let shutdown: Promise<void> | undefined;
  function stop(done?: () => void) {
    shutdown ??= new Promise<void>((finished) => {
      stopRmp();
      stopSweep();
      stopGallery();
      endUploads();
      server.close(async () => {
        await Promise.allSettled(answering);
        db.close();
        process.off('SIGTERM', onTerm);
        finished();
      });
    });
    if (done) void shutdown.then(done);
  }
  process.on('SIGTERM', onTerm);

  return { server, stop };
}
