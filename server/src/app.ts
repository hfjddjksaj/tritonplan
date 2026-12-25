import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { Config } from './config';
import type { Db } from './db/db';
import { accountRoutes } from './account/routes';
import { authRoutes, meRoute } from './auth/routes';
import { googleRoutes } from './auth/google-routes';
import { dataRoutes } from './data/routes';
import { shareRoutes } from './share/routes';
import { calendarRoutes } from './calendar/routes';
import { prefsRoutes } from './prefs/routes';
import { rmpRoutes } from './rmp/routes';
import { galleryRoutes } from './gallery/routes';
import { createRateLimiter } from './http/rate-limit';
import { apiHeaders, sameOriginJson, type AppEnv } from './http/guard';
import type { Mailer } from './mail/mailer';

export interface Deps {
  db: Db;
  config: Config;
  mailer: Mailer;
  now: () => Date;
  fetch: typeof fetch;
  /** Free space on the disk that holds the gallery's files. */
  freeBytes: () => number;
}

/** Registers routes of its own on the app. */
export type Mount = (app: Hono<AppEnv>) => void;

export function createApp(deps: Deps, ahead?: Mount): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  // First, so it also covers what `ahead` mounts. It only adds headers to the answer.
  app.use('/api/*', apiHeaders());

  // `ahead` mounts routes whose callers are not a browser on our origin (another service's webhook), so they go
  // in front of the guard below. Such a route reads no cookie and touches no account; a write it does not answer
  // still meets the guard.
  ahead?.(app);

  // Registered before every other route so it also covers writes to routes that don't exist.
  app.use('/api/*', sameOriginJson(deps.config));

  // Auth and account bodies are a few short fields. Capped before any route reads one or touches the rate
  // limiter, so an anonymous oversized POST is turned away without buffering it. /api/sync has its own 8 MB cap.
  const smallBody = bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.json({ error: 'too_large' }, 413) });
  app.use('/api/auth/*', smallBody);
  app.use('/api/account/*', smallBody);
  // The anonymous section switch carries two short ids.
  app.use('/api/s/*', bodyLimit({ maxSize: 4 * 1024, onError: (c) => c.json({ error: 'too_large' }, 413) }));

  app.get('/api/health', (c) => c.json({ ok: true }));

  // The limiter's sweep timer is unref'd, so it never holds the process or a test run open.
  const limiter = createRateLimiter(deps.now);
  app.route('/api/auth', authRoutes(deps, limiter));
  app.route('/api/auth/google', googleRoutes(deps, limiter));
  app.route('/api/me', meRoute(deps, limiter));
  app.route('/api/account', accountRoutes(deps, limiter));
  app.route('/api', dataRoutes(deps, limiter));
  app.route('/api', shareRoutes(deps, limiter));
  app.route('/api', calendarRoutes(deps, limiter));
  app.route('/api', prefsRoutes(deps, limiter));
  app.route('/api', rmpRoutes(deps, limiter));
  app.route('/api/gallery', galleryRoutes(deps, limiter));

  // Never leak internals to the client; the log has the detail.
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: 'server' }, 500);
  });

  return app;
}
