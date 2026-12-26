// Reports, which anyone may send and which change nothing by themselves, and what the owner alone does about them.

import { randomUUID } from 'node:crypto';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { z } from 'zod';
import type { GalleryPlacement } from '@triton/shared';
import type { Deps } from '../app';
import { readSession, SESSION_COOKIE, sessionCookie } from '../auth/sessions';
import { clientIp, requireUser, type AppEnv } from '../http/guard';
import type { RateLimiter } from '../http/rate-limit';
import { galleryReportMail } from '../mail/templates';
import { identityHashes, isOwner } from './access';
import { isFileId } from './files';
import { countWaiting, mailOwner } from './owner-mail';
import { advance, decide, decidedAlike, publish, shownAlike, type Leftovers } from './pipeline';
import { getFile, setState, standingFile, writePlacement, type FileRow, type GalleryState } from './store';
import { labels, readPlacement, smallBody } from './upload-routes';

const HOUR = 3_600_000;
const REPORTS_PER_HOUR = 5;
const REPORT_MAILS_PER_DAY = 10;
/** Of files, and of reports, in one answer. */
const QUEUE_LENGTH = 200;

const notFound = (c: Context) => c.json({ error: 'not_found' }, 404);

const reportBody = z.object({
  reason: z.enum(['instructor', 'wrong', 'exam', 'other']),
  message: z.string().trim().min(1).max(2000),
  contact: z.string().trim().max(200).nullish(),
});

/** Mounted inside galleryRoutes, behind its switch. Needs no session: an instructor may have no account here. */
export function reportRoutes(deps: Deps, limiter: RateLimiter, publicBudget: MiddlewareHandler): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  const { db, config } = deps;

  /** A report needs no session; one that is there says whether the owner sends it. */
  const asksAsOwner = (c: Context) => {
    const token = getCookie(c, SESSION_COOKIE);
    const session = token ? readSession(db, token, deps.now()) : null;
    if (!token || !session) return false;
    if (session.refreshed) c.header('Set-Cookie', sessionCookie(token, config), { append: true });
    return isOwner(db, session.userId, config);
  };

  r.post('/:id/report', publicBudget, smallBody, async (c) => {
    const parsed = reportBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_request' }, 400);
    const { reason, message } = parsed.data;
    const contact = parsed.data.contact || null;
    // Of a file merged away, the one people see in its place is meant.
    const file = standingFile(db, c.req.param('id'), () => asksAsOwner(c));
    if (file?.state !== 'shown') return notFound(c);
    // Counted only now, so that a message that was too long does not use one up.
    const hit = limiter.hit(`gallery:report:${clientIp(c)}`, REPORTS_PER_HOUR, HOUR);
    if (!hit.ok) return c.json({ error: 'rate_limited', retryAfter: hit.retryAfterSec }, 429);

    const { id, course, quarter, kind, title } = file;
    db.prepare('INSERT INTO gallery_reports (id, file_id, reason, message, contact, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      randomUUID(), id, reason, message, contact, deps.now().toISOString(),
    );
    const mail = galleryReportMail({ course, quarter, kind, title, reason, message, contact, link: `${config.origin}/gallery/f/${id}` });
    await mailOwner(deps, 'gallery_report_mails', REPORT_MAILS_PER_DAY, mail);
    return c.json({ ok: true });
  });

  return r;
}

const actionBody = z.union([
  z.object({ action: z.literal('move'), placement: labels }),
  z.object({ action: z.enum(['hide', 'restore', 'block', 'remove', 'approve', 'refuse', 'refuse_ban']) }),
]);
type Action = z.infer<typeof actionBody>['action'];

/** The states each action is for. A file still arriving or being converted is left to its uploader and the converter. */
const FITS: Record<Action, GalleryState[]> = {
  hide: ['shown', 'held'],
  restore: ['hidden'],
  block: ['shown', 'hidden', 'held'],
  remove: ['checking', 'held', 'asking', 'shown', 'merged', 'hidden', 'blocked', 'refused', 'failed'],
  approve: ['held'],
  refuse: ['shown', 'hidden', 'held'],
  refuse_ban: ['shown', 'hidden', 'held'],
  move: ['shown', 'hidden', 'held', 'asking'],
};

/** Why a file was held that is also why it is refused. The others only say why it had to wait. */
const TOLD = ['unrelated', 'explicit', 'exam', 'personal'];

/** The states whose files the owner can list. The held ones are in the queue. */
const listedState = z.enum(['hidden', 'blocked', 'refused', 'shown']);

/** What a list says about a file. Field by field: who sent it is not for the owner either. */
function listed({ id, course, quarter, kind, title, instructors, pages, reason, created_at }: FileRow) {
  return { id, course, quarter, kind, title, instructors: instructors.map((i) => i.name), pages, reason, addedOn: created_at.slice(0, 10) };
}

/** Mounted inside galleryRoutes, behind its switch. */
export function ownerRoutes(deps: Deps, limiter: RateLimiter): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  const { db, config } = deps;

  // Before anything else, so that nobody learns from an answer what is here.
  r.use('*', requireUser(deps, limiter), async (c, next) => (isOwner(db, c.get('userId'), config) ? next() : notFound(c)));

  r.get('/queue', async (c) => {
    const waiting = countWaiting(db);
    const oldest = db.prepare("SELECT id FROM gallery_files WHERE state = 'held' ORDER BY created_at, rowid LIMIT ?").all(QUEUE_LENGTH) as { id: string }[];
    const files = oldest.map(({ id }) => listed(getFile(db, id)!));
    const open = db
      .prepare(
        `SELECT r.id, r.file_id, r.reason, r.message, r.contact, r.created_at, f.course, f.quarter, f.kind, f.title, f.state
         FROM gallery_reports r JOIN gallery_files f ON f.id = r.file_id
         WHERE r.closed_at IS NULL ORDER BY r.created_at DESC, r.rowid DESC LIMIT ?`,
      )
      .all(QUEUE_LENGTH) as (Pick<FileRow, 'id' | 'course' | 'quarter' | 'kind' | 'title' | 'state' | 'created_at'> & {
      file_id: string;
      reason: string;
      message: string;
      contact: string | null;
    })[];
    const reports = open.map(({ id, file_id, reason, message, contact, created_at, course, quarter, kind, title, state }) => ({
      id, fileId: file_id, reason, message, contact, sentOn: created_at.slice(0, 10),
      file: { course, quarter, kind, title, state },
    }));
    // The reason can be one of the review's alone, and an approval shows even a copy of something hidden or refused.
    const like = await decidedAlike(db, oldest.map(({ id }) => id));
    const held = files.map((file) => ({ ...file, like: like.get(file.id) ?? null }));
    return c.json({ held, heldTotal: waiting.held, reports, reportsTotal: waiting.reports });
  });

  // Where the owner finds again what they have hidden, and sees what they have ended.
  r.get('/files', (c) => {
    const state = listedState.safeParse(c.req.query('state')).data;
    if (!state) return c.json({ error: 'invalid_request' }, 400);
    const { total } = db.prepare('SELECT COUNT(*) AS total FROM gallery_files WHERE state = ?').get(state) as { total: number };
    const latest = db
      .prepare('SELECT id FROM gallery_files WHERE state = ? ORDER BY updated_at DESC, rowid DESC LIMIT ?')
      .all(state, QUEUE_LENGTH) as { id: string }[];
    return c.json({ files: latest.map(({ id }) => listed(getFile(db, id)!)), total });
  });

  /**
   * Ends a file together with what was merged into it, so that no copy comes back and nobody is told that theirs is in
   * the gallery. The rows stay, and with them the prints.
   */
  const end = (id: string, state: 'blocked' | 'refused', reason: string | null, now: Date): Leftovers => {
    const at = now.toISOString();
    const ended = db
      .prepare('UPDATE gallery_files SET state = ?, reason = ?, question = NULL, updated_at = ? WHERE id = ? OR merged_into = ? RETURNING id')
      .all(state, reason, at, id, id) as { id: string }[];
    db.prepare('UPDATE gallery_reports SET closed_at = ? WHERE file_id = ? AND closed_at IS NULL').run(at, id);
    return ended.map((one) => ({ id: one.id, what: 'all' }));
  };

  /**
   * Turns uploads off for a person. Not for one whose account is gone, nor for the owner, who may have sent the file
   * from another account of theirs. Says whether they are off.
   */
  const ban = (uploaderId: string | null, ownerId: string, now: Date): boolean => {
    const who = uploaderId === null ? [] : identityHashes(db, uploaderId);
    const owner = identityHashes(db, ownerId);
    if (!who.length || who.some((hash) => owner.includes(hash))) return false;
    const add = db.prepare('INSERT OR IGNORE INTO gallery_banned (who_sha256, created_at) VALUES (?, ?)');
    for (const hash of who) add.run(hash, now.toISOString());
    return true;
  };

  const act = (file: FileRow, action: Action, placement: GalleryPlacement | null, now: Date): Leftovers => {
    const { id, state, reason } = file;
    switch (action) {
      case 'hide':
        // The reason stays with a file that was never shown: `wasShown` goes by it.
        setState(db, id, [state], 'hidden', { reason: state === 'held' ? (reason ?? 'unsure') : null }, now);
        return [];
      case 'restore':
        return publish(deps, id, now, 'owner');
      case 'approve':
        return advance(deps, id, now, 'owner');
      case 'move':
        writePlacement(db, id, placement!, now);
        if (state === 'shown') return publish(deps, id, now, 'owner');
        // As after its uploader's answer: like a hidden file, it is held, and to show it takes the owner's approval.
        return state === 'asking' ? advance(deps, id, now) : [];
      case 'block':
        return end(id, 'blocked', null, now);
      case 'refuse_ban':
      case 'refuse':
        return end(id, 'refused', reason && TOLD.includes(reason) ? reason : null, now);
      case 'remove': {
        // A blocked file's copies are blocked too. Left behind, they would go on turning the document away.
        const removed = db.prepare('DELETE FROM gallery_files WHERE id = ? OR merged_into = ? RETURNING id').all(id, id) as { id: string }[];
        return removed.map((one) => ({ id: one.id, what: 'all' }));
      }
    }
  };

  r.post('/files/:id', smallBody, async (c) => {
    const parsed = actionBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_request' }, 400);
    const { data } = parsed;
    const placement = data.action === 'move' ? readPlacement(data.placement, deps.now()) : null;
    if (typeof placement === 'string') return c.json({ error: placement }, 400);

    const id = c.req.param('id');
    const found = { state: null as GalleryState | null };
    /** What some actions answer beside the state. */
    const more: { banned?: boolean; alsoShown?: object[] } = {};
    // Looked up inside, so that what another tab has done meanwhile counts.
    decide(deps, (now) => {
      const file = isFileId(id) ? getFile(db, id) : null;
      found.state = file?.state ?? null;
      if (!file || !FITS[data.action].includes(file.state)) return [];
      if (data.action === 'refuse_ban') more.banned = ban(file.uploader_id, c.get('userId'), now);
      return act(file, data.action, placement, now);
    });
    if (!found.state) return notFound(c);
    if (!FITS[data.action].includes(found.state)) return c.json({ error: 'wrong_state' }, 409);
    // Null once it is removed.
    const state = getFile(db, id)?.state ?? null;
    if (data.action === 'hide' || data.action === 'block') {
      more.alsoShown = (await shownAlike(db, id)).flatMap((other) => {
        const file = getFile(db, other);
        if (file?.state !== 'shown') return []; // no longer
        const { course, quarter, kind, title, instructors } = file;
        return { id: other, course, quarter, kind, title, instructors: instructors.map((i) => i.name) };
      });
    }
    return c.json({ state, ...more });
  });

  r.post('/reports/:id/close', (c) => {
    const { changes } = db
      .prepare('UPDATE gallery_reports SET closed_at = COALESCE(closed_at, ?) WHERE id = ?')
      .run(deps.now().toISOString(), c.req.param('id'));
    return changes ? c.json({ ok: true }) : notFound(c);
  });

  return r;
}
