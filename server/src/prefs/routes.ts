import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import type { Deps } from '../app';
import type { Db } from '../db/db';
import { requireUser, type AppEnv } from '../http/guard';
import type { RateLimiter } from '../http/rate-limit';

const BODY_LIMIT = 1024;

const id = z.string().regex(/^[a-z0-9-]{1,32}$/);

// Shape only: skin names, announcement ids and the sliders' ranges are the web app's business. A null removes the key.
const putBody = z.strictObject({
  skin: id.nullable().optional(),
  glassFill: z.number().min(0).max(1).nullable().optional(),
  glassBlur: z.number().min(0).max(64).nullable().optional(),
  news: id.nullable().optional(),
});

/** The stored prefs as a null-prototype object. A damaged row reads as empty. */
function readPrefs(db: Db, userId: string): Record<string, unknown> {
  const row = db.prepare("SELECT data FROM user_docs WHERE user_id = ? AND kind = 'prefs'").get(userId) as { data: string } | undefined;
  const out: Record<string, unknown> = Object.create(null);
  if (!row) return out;
  try {
    const stored: unknown = JSON.parse(row.data);
    if (stored && typeof stored === 'object' && !Array.isArray(stored)) Object.assign(out, stored);
  } catch {
    // Damaged: start over.
  }
  return out;
}

export function prefsRoutes(deps: Deps, limiter: RateLimiter): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  const { db } = deps;
  const auth = requireUser(deps, limiter);

  // For a page that needs the skin and nothing else of the account.
  r.get('/prefs', auth, (c) => c.json(readPrefs(db, c.get('userId'))));

  // Merges: only the keys in the body change. GET /api/state carries the document too.
  r.put('/prefs', auth, bodyLimit({ maxSize: BODY_LIMIT, onError: (c) => c.json({ error: 'too_large' }, 413) }), async (c) => {
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: 'invalid_request' }, 400);
    }
    const parsed = putBody.safeParse(raw);
    if (!parsed.success) return c.json({ error: 'invalid_request' }, 400);
    const userId = c.get('userId');
    const prefs = readPrefs(db, userId);
    for (const [k, v] of Object.entries(parsed.data)) {
      if (v === null) delete prefs[k];
      else prefs[k] = v;
    }
    db.prepare(
      "INSERT INTO user_docs (user_id, kind, data, updated_at) VALUES (?, 'prefs', ?, ?) ON CONFLICT (user_id, kind) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at",
    ).run(userId, JSON.stringify(prefs), deps.now().toISOString());
    return c.json({ ok: true });
  });

  return r;
}
