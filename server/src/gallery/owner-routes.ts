// Reports, which anyone may send and which change nothing by themselves, and what the owner alone does about them.

import { randomUUID } from 'node:crypto';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import type { GalleryPlacement } from '@triton/shared';
import type { Deps } from '../app';
import { tx } from '../db/db';
import { clientIp, requireUser, type AppEnv } from '../http/guard';
import type { RateLimiter } from '../http/rate-limit';
import { galleryReportMail } from '../mail/templates';
import { identityHashes, isOwner } from './access';
import { isFileId } from './files';
import type { Question } from './mismatch';
import { countWaiting, mailOwner } from './owner-mail';
import { advance, blockedAlike, decide, decidedAlike, end, isDecided, publish, shownAlike, type Leftovers } from './pipeline';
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

  r.post('/:id/report', publicBudget, smallBody, async (c) => {
    const parsed = reportBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_request' }, 400);
    const { reason, message } = parsed.data;
    const contact = parsed.data.contact || null;
    // Of a file merged away, the one people see in its place is meant. No exception for the owner: nobody has to report
    // a copy that was never shown, and without one no session is read, so every id takes the same way.
    const file = standingFile(db, c.req.param('id'), () => false);
    if (file?.state !== 'shown') return notFound(c);
    // Counted only now, so that a message that was too long does not use one up.
    const hit = limiter.hit(`gallery:report:${clientIp(c)}`, REPORTS_PER_HOUR, HOUR);
    if (!hit.ok) return c.json({ error: 'rate_limited', retryAfter: hit.retryAfterSec }, 429);

    const { id, course, quarter, kind, title } = file;
    db.prepare('INSERT INTO gallery_reports (id, file_id, reason, message, contact, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      randomUUID(), id, reason, message, contact, deps.now().toISOString(),
    );
    const mail = galleryReportMail({ course, quarter, kind, title, reason, message, contact, link: `${config.origin}/gallery/review/reports/${id}` });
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

/** As many as the queue lists. By their ids, so that one nobody has read yet is not closed along with them. */
const closeBody = z.object({ ids: z.array(z.string()).min(1).max(QUEUE_LENGTH) });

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
    const fromEach = db
      .prepare("SELECT uploader_id, COUNT(*) AS files FROM gallery_files WHERE state = 'held' AND uploader_id IS NOT NULL GROUP BY uploader_id")
      .all() as { uploader_id: string; files: number }[];
    const waitingFrom = new Map(fromEach.map(({ uploader_id, files }) => [uploader_id, files]));
    const files = oldest.map(({ id }) => {
      const file = getFile(db, id)!;
      const { uploader_id, question, confirmed } = file;
      return {
        ...listed(file),
        // How many others wait from the same account. The number alone, as nobody learns whose they are.
        fromSame: uploader_id ? waitingFrom.get(uploader_id)! - 1 : 0,
        // While there is somebody to ask, they are asked after an approval, and the owner has nothing to do.
        ...(!uploader_id && question && !confirmed && { question: JSON.parse(question) as Question }),
      };
    });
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
    const alike = await decidedAlike(db, oldest.map(({ id }) => id));
    const held = files.map((file) => {
      const like = alike.get(file.id);
      const other = like && getFile(db, like);
      if (!other || !isDecided(other.state)) return { ...file, like: null }; // removed or put back meanwhile
      const { state, course, quarter, kind, title } = other;
      return { ...file, like: { state, course, quarter, kind, title } };
    });
    return c.json({ held, heldTotal: waiting.held, reports, reportsTotal: waiting.reports });
  });

  // Where the owner finds again what they have hidden, and sees what they have ended.
  r.get('/files', (c) => {
    const state = listedState.safeParse(c.req.query('state')).data;
    if (!state) return c.json({ error: 'invalid_request' }, 400);
    const counted = db.prepare('SELECT state, COUNT(*) AS files FROM gallery_files GROUP BY state').all() as { state: GalleryState; files: number }[];
    const totals = Object.fromEntries(listedState.options.map((one) => [one, counted.find((row) => row.state === one)?.files ?? 0]));
    const latest = db
      .prepare('SELECT id FROM gallery_files WHERE state = ? ORDER BY COALESCE(state_at, updated_at) DESC, rowid DESC LIMIT ?')
      .all(state, QUEUE_LENGTH) as { id: string }[];
    const files = latest.map(({ id }) => {
      const file = getFile(db, id)!;
      return { ...listed(file), changedOn: (file.state_at ?? file.updated_at).slice(0, 10) };
    });
    return c.json({ files, totals });
  });

  /** Ends a file by the owner's decision, which also answers what was reported about it. */
  const endReported = (id: string, state: 'blocked' | 'refused', reason: string | null, now: Date): Leftovers => {
    const leftovers = end(db, id, state, reason, now);
    db.prepare('UPDATE gallery_reports SET closed_at = ? WHERE file_id = ? AND closed_at IS NULL').run(now.toISOString(), id);
    return leftovers;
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
        return endReported(id, 'blocked', null, now);
      case 'refuse_ban':
      case 'refuse':
        return endReported(id, 'refused', reason && TOLD.includes(reason) ? reason : null, now);
      case 'remove': {
        // A blocked file's copies are blocked too. Left behind, they would go on turning the document away.
        const removed = db.prepare('DELETE FROM gallery_files WHERE id = ? OR merged_into = ? RETURNING id').all(id, id) as { id: string }[];
        return removed.map((one) => ({ id: one.id, what: 'all' }));
      }
    }
  };

  /** What the owner is told of files elsewhere, to go through them one by one. Leaves out any no longer in `state`. */
  const elsewhere = (ids: string[], state: GalleryState) =>
    ids.flatMap((id) => {
      const file = getFile(db, id);
      if (file?.state !== state) return [];
      const { course, quarter, kind, title, instructors } = file;
      return { id, course, quarter, kind, title, instructors: instructors.map((i) => i.name) };
    });

  r.post('/files/:id', smallBody, async (c) => {
    const parsed = actionBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_request' }, 400);
    const { data } = parsed;
    const placement = data.action === 'move' ? readPlacement(data.placement, deps.now()) : null;
    if (typeof placement === 'string') return c.json({ error: placement }, 400);

    const id = c.req.param('id');
    const found = { state: null as GalleryState | null };
    /** What some actions answer beside the state. */
    const more: { banned?: boolean; alsoShown?: object[]; alsoBlocked?: object[] } = {};
    // Before the file goes, and its prints with it. Nothing but a removal ends a block, so it still is one below.
    const isAllowedAgain = data.action === 'remove' && isFileId(id) && getFile(db, id)?.state === 'blocked';
    const stillBlocked = isAllowedAgain ? await blockedAlike(db, id) : null;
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
    if (data.action === 'hide' || data.action === 'block') more.alsoShown = elsewhere(await shownAlike(db, id), 'shown');
    if (stillBlocked) more.alsoBlocked = elsewhere(stillBlocked, 'blocked');
    return c.json({ state, ...more });
  });

  // For after an outage. The next tick takes them like any others, within the day's number of reviews.
  r.post('/recheck', (c) => {
    const now = deps.now();
    const count = tx(db, () => {
      const unchecked = db.prepare("SELECT id FROM gallery_files WHERE state = 'held' AND reason = 'unavailable'").all() as { id: string }[];
      return unchecked.filter(({ id }) => setState(db, id, ['held'], 'checking', { reason: null }, now)).length;
    });
    return c.json({ count });
  });

  r.post('/reports/close', smallBody, async (c) => {
    const parsed = closeBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_request' }, 400);
    const at = deps.now().toISOString();
    const close = db.prepare('UPDATE gallery_reports SET closed_at = ? WHERE id = ? AND closed_at IS NULL');
    tx(db, () => parsed.data.ids.forEach((id) => close.run(at, id)));
    return c.json({ ok: true });
  });

  return r;
}
