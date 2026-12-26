import { createReadStream, existsSync, statSync } from 'node:fs';
import { Readable } from 'node:stream';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { normalizeCourse } from '@triton/shared';
import type { Deps } from '../app';
import { clientIp, requireUser, type AppEnv } from '../http/guard';
import type { RateLimiter } from '../http/rate-limit';
import { hasUcsdAccess, isOwner } from './access';
import { galleryFiles, isFileId } from './files';
import { countWaiting } from './owner-mail';
import { ownerRoutes, reportRoutes } from './owner-routes';
import { getFile, listCourse, listCourses, type FileRow } from './store';
import { suggestRoutes } from './suggest';
import { countQuestions, uploadRoutes } from './upload-routes';

const HOUR = 3_600_000;
const FIFTEEN_MINUTES = 900_000;
const PAGE_RE = /^[1-9]\d{0,3}$/;

const notFound = (c: Context) => c.json({ error: 'not_found' }, 404);

export function galleryRoutes(deps: Deps, limiter: RateLimiter): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  const { db, config } = deps;
  const files = galleryFiles(config.gallery.filesDir);

  // The switch comes before everything, so a gallery that is off cannot be told from one that was never built.
  r.use('*', async (c, next) => (config.gallery.enabled ? next() : notFound(c)));

  const mayOpen = (userId: string) => isOwner(db, userId, config) || hasUcsdAccess(db, userId);

  /** Goes behind requireUser, which says whose account it is. */
  const ucsdOnly: MiddlewareHandler<AppEnv> = async (c, next) =>
    mayOpen(c.get('userId')) ? next() : c.json({ error: 'ucsd_only' }, 403);

  // Per address, and the whole campus may come from one. Reports have their own, much smaller limit on top.
  const publicBudget: MiddlewareHandler = async (c, next) => {
    const hit = limiter.hit(`gallery:ip:${clientIp(c)}`, 3000, FIFTEEN_MINUTES);
    return hit.ok ? next() : c.json({ error: 'rate_limited', retryAfter: hit.retryAfterSec }, 429);
  };

  /** UCSD people see what is shown; the owner sees any file that still has page images. */
  const visibleFile = (userId: string, id: string): (FileRow & { pages: number }) | null => {
    const file = isFileId(id) ? getFile(db, id) : null;
    if (!file?.pages) return null;
    const visible = isOwner(db, userId, config) ? existsSync(files.page(file.id, 1)) : file.state === 'shown';
    return visible ? { ...file, pages: file.pages } : null;
  };

  /**
   * The file asked for, or the one that stands in the place of a file merged away, however many merges ago. Only a file
   * that was in the gallery leads there for others than the owner: to the sender of any other copy it would say that
   * the document had been sent before.
   */
  const standing = (userId: string, id: string): string => {
    const passed = new Set<string>();
    let file = isFileId(id) ? getFile(db, id) : null;
    if (file?.state === 'merged' && !file.shown_at && !isOwner(db, userId, config)) return id;
    while (file?.state === 'merged' && !passed.has(file.id)) {
      passed.add(file.id);
      id = file.merged_into!;
      file = getFile(db, id);
    }
    return id;
  };

  r.get('/courses', publicBudget, (c) => c.json({ courses: listCourses(db) }));

  r.get('/courses/:slug', publicBudget, (c) => {
    const course = normalizeCourse(c.req.param('slug'));
    const listing = course ? listCourse(db, course) : null;
    return listing?.quarters.length ? c.json(listing) : notFound(c);
  });

  r.get('/access', requireUser(deps, limiter), (c) => {
    const userId = c.get('userId');
    const owner = isOwner(db, userId, config);
    const answer = { access: mayOpen(userId), owner, questions: countQuestions(deps, userId) };
    if (!owner) return c.json(answer);
    const { held, reports } = countWaiting(db);
    return c.json({ ...answer, waiting: held + reports });
  });

  r.route('/uploads', uploadRoutes(deps, limiter, ucsdOnly));
  r.route('/suggest', suggestRoutes(deps, limiter, ucsdOnly));
  r.route('/files', reportRoutes(deps, limiter, publicBudget));
  r.route('/owner', ownerRoutes(deps, limiter));

  r.get('/files/:id', requireUser(deps, limiter), ucsdOnly, (c) => {
    const userId = c.get('userId');
    // An old link finds what took the file's place; its pages are asked for under the new id.
    const file = visibleFile(userId, standing(userId, c.req.param('id')));
    if (!file) return notFound(c);
    const { id, course, quarter, kind, title, pages, state, reason } = file;
    return c.json({
      id, course, quarter, kind, title,
      instructors: file.instructors.map((i) => i.name),
      pages,
      sizes: file.sizes ? (JSON.parse(file.sizes) as [number, number][]) : [],
      addedOn: file.created_at.slice(0, 10),
      ...(isOwner(db, userId, config) && { state, reason }),
    });
  });

  // Reading is a page at a time, far more requests than the planner makes, so it has its own budget.
  const pageAuth = requireUser(deps, limiter, { name: 'page', limit: 2000, windowMs: HOUR });
  r.get('/files/:id/pages/:n', pageAuth, ucsdOnly, (c) => {
    const file = visibleFile(c.get('userId'), c.req.param('id'));
    const n = c.req.param('n');
    if (!file || !PAGE_RE.test(n) || Number(n) > file.pages) return notFound(c);
    const path = files.page(file.id, Number(n));
    const stat = statSync(path, { throwIfNoEntry: false });
    if (!stat) return notFound(c);
    const headers = {
      'Content-Type': 'image/jpeg',
      'Content-Length': String(stat.size),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    };
    // Hono answers HEAD through this handler and drops the body, which would leave a stream open.
    if (c.req.method === 'HEAD') return c.body(null, 200, headers);
    return c.body(Readable.toWeb(createReadStream(path)) as ReadableStream, 200, headers);
  });

  return r;
}
