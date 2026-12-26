/**
 * Thin same-origin client for the TritonPlan server. Every call carries the
 * session cookie (credentials: 'same-origin'); writes are JSON. Nothing here
 * talks to tss.ucsd.edu.
 */
import type { PlanState, RmpLookup, SyncOp, UserPrefs } from '@triton/shared';
import type { PrefsPatch } from '../skins/store';
import type { SendResult } from './engine';
import type { WebSnapshot } from './records';

export interface Me { email: string; hasPassword: boolean; hasGoogle: boolean }
/** Who is signed in (null: nobody), and whether there is a gallery to go to. */
export interface Account { me: Me | null; gallery: boolean }
export type ApiResult =
  | { ok: true; body: unknown }
  | { ok: false; status: number; error: string; retryAfter?: number };

export class UnauthorizedError extends Error {
  constructor() { super('unauthorized'); this.name = 'UnauthorizedError'; }
}

const SYNC_TIMEOUT_MS = 20_000;
const PREFS_TIMEOUT_MS = 20_000;
const READ_TIMEOUT_MS = 15_000;
const JSON_HEADERS = { 'Content-Type': 'application/json' };

/**
 * A GET whose headers must arrive within 15 s: a hung server would leave the start page
 * blank, or hold the refocus refresh forever (the abort throws like a network failure).
 * The limit ends once the headers are in. A big pool on a slow link can take far longer
 * than that to download, and cutting the body off would turn it into "offline" every time.
 * Not for an error, whose few bytes come with the headers or not at all: there it holds for the body too.
 * `signal` calls the request off at any point, the body included.
 */
async function getWithTimeout(path: string, signal?: AbortSignal): Promise<Response> {
  const ctl = new AbortController();
  const callOff = () => ctl.abort(signal?.reason);
  if (signal?.aborted) callOff();
  signal?.addEventListener('abort', callOff);
  const timer = setTimeout(() => ctl.abort(new DOMException('The operation timed out.', 'TimeoutError')), READ_TIMEOUT_MS);
  let r: Response | undefined;
  try {
    r = await fetch(path, { credentials: 'same-origin', signal: ctl.signal });
    return r;
  } finally {
    if (!r || r.ok) clearTimeout(timer);
  }
}

/** The body, or null when it is empty, not JSON or breaks off. */
const bodyOf = (r: Response): Promise<unknown> => r.json().catch(() => null);

/** 401 → nobody (signed out); anything else unexpected throws so the caller can show "offline" rather than "signed out". */
export async function fetchMe(): Promise<Account> {
  const r = await getWithTimeout('/api/me');
  if (r.status === 401) {
    return { me: null, gallery: ((await bodyOf(r)) as { gallery?: unknown } | null)?.gallery === true };
  }
  if (!r.ok) throw new Error(`GET /api/me failed: ${r.status}`);
  const { gallery, ...me } = (await r.json()) as Me & { gallery?: unknown };
  return { me, gallery: gallery === true };
}

/** The appearance settings alone, for a page without the planner's state. null: signed out; no answer throws, as above. */
export async function fetchPrefs(): Promise<UserPrefs | null> {
  const r = await getWithTimeout('/api/prefs');
  if (r.status === 401) return null;
  if (!r.ok) throw new Error(`GET /api/prefs failed: ${r.status}`);
  return (await r.json()) as UserPrefs;
}

export async function fetchState(): Promise<WebSnapshot> {
  const r = await getWithTimeout('/api/state');
  if (r.status === 401) throw new UnauthorizedError();
  if (!r.ok) throw new Error(`GET /api/state failed: ${r.status}`);
  return (await r.json()) as WebSnapshot;
}

/** 20 s plus 1 s per 25 KB: a big body on a slow uplink must not time out while it is still uploading. */
export const syncTimeoutMs = (bytes: number): number => SYNC_TIMEOUT_MS + Math.ceil(bytes / 25_000) * 1_000;

export async function postSync(ops: SyncOp[]): Promise<SendResult> {
  let r: Response;
  const body = JSON.stringify({ ops });
  try {
    r = await fetch('/api/sync', {
      method: 'POST', credentials: 'same-origin', headers: JSON_HEADERS, body,
      // A hung request would hold the engine's one in-flight slot forever; an abort counts as a network failure.
      ...(typeof AbortSignal.timeout === 'function'
        ? { signal: AbortSignal.timeout(syncTimeoutMs(new TextEncoder().encode(body).length)) } : {}),
    });
  } catch {
    return { ok: false, kind: 'network' };
  }
  if (r.status === 409) return { ok: false, kind: 'conflict' };
  if (r.status === 401) return { ok: false, kind: 'unauthorized' };
  // 403 is the server's same-origin guard: retrying will not fix it.
  if (r.status === 400 || r.status === 403 || r.status === 413) return { ok: false, kind: 'rejected' };
  if (r.status !== 200) return { ok: false, kind: 'network' };
  try {
    const body = (await r.json()) as { ok?: boolean; versions?: unknown };
    if (body.ok !== true || !body.versions) return { ok: false, kind: 'network' };
    return { ok: true, versions: body.versions as Extract<SendResult, { ok: true }>['versions'] };
  } catch {
    return { ok: false, kind: 'network' };
  }
}

const NO_ANSWER: ApiResult = { ok: false, status: 0, error: 'network' };

async function resultOf(r: Response): Promise<ApiResult> {
  const body = await bodyOf(r);
  if (r.ok) return { ok: true, body };
  const o = (body && typeof body === 'object' ? body : {}) as { error?: unknown; retryAfter?: unknown };
  const out: ApiResult = { ok: false, status: r.status, error: typeof o.error === 'string' ? o.error : 'error' };
  if (typeof o.retryAfter === 'number') out.retryAfter = o.retryAfter;
  return out;
}

async function send(
  method: 'POST' | 'PUT' | 'DELETE', path: string, body: unknown, how: { timeoutMs?: number; keepalive?: boolean } = {},
): Promise<ApiResult> {
  try {
    return await resultOf(await fetch(path, {
      method, credentials: 'same-origin', headers: JSON_HEADERS, body: JSON.stringify(body),
      ...(how.keepalive ? { keepalive: true } : {}),
      ...(how.timeoutMs !== undefined && typeof AbortSignal.timeout === 'function'
        ? { signal: AbortSignal.timeout(how.timeoutMs) } : {}),
    }));
  } catch {
    return NO_ANSWER;
  }
}

/**
 * A GET that never throws, like the writes below. Every GET is answered with JSON, so a 200 without any broke off on
 * the way: no answer, as is one the caller called off through `signal`.
 */
export async function apiGet(path: string, signal?: AbortSignal): Promise<ApiResult> {
  try {
    const r = await resultOf(await getWithTimeout(path, signal));
    return r.ok && r.body === null ? NO_ANSWER : r;
  } catch {
    return NO_ANSWER;
  }
}

export const apiPost = (path: string, body: unknown): Promise<ApiResult> => send('POST', path, body);
export const apiPut = (path: string, body: unknown): Promise<ApiResult> => send('PUT', path, body);
export const apiDelete = (path: string, body: unknown): Promise<ApiResult> => send('DELETE', path, body);

/**
 * Timed out like postSync: the prefs store sends one request at a time, so a hung one would hold back every later
 * change. Kept alive, because the last change goes out as the page is hidden, which may be on its way to another page.
 */
export const putPrefs = async (patch: PrefsPatch): Promise<boolean> =>
  (await send('PUT', '/api/prefs', patch, { timeoutMs: PREFS_TIMEOUT_MS, keepalive: true })).ok;

export interface SharedLink { code: string; url: string; name: string; termKey: string; createdAt: string; expiresAt: string }
export interface SharedDoc { name: string; plan: PlanState; version: number; expiresAt: string }

/**
 * GET a public shared-plan route. Only a 404 means "this link is dead"; a rate limit, a 5xx or a dropped
 * connection says nothing about the link, so those come back null and the caller can offer a retry.
 */
async function getShared(path: string): Promise<unknown | 'not-found' | null> {
  try {
    const r = await getWithTimeout(path);
    if (r.status === 404) return 'not-found';
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

export async function fetchSharedPlan(code: string): Promise<SharedDoc | 'not-found' | null> {
  const b = await getShared(`/api/s/${encodeURIComponent(code)}`);
  if (b === 'not-found' || b === null) return b;
  const d = b as Partial<SharedDoc>;
  return d && typeof d === 'object' && d.plan && typeof d.name === 'string'
    && typeof d.version === 'number' && typeof d.expiresAt === 'string'
    ? (d as SharedDoc) : null;
}

/** The cheap poll: viewers compare this against the version they hold before downloading the plan again. */
export async function fetchSharedVersion(code: string): Promise<number | 'not-found' | null> {
  const b = await getShared(`/api/s/${encodeURIComponent(code)}/version`);
  if (b === 'not-found' || b === null) return b;
  const v = (b as { version?: unknown }).version;
  return typeof v === 'number' ? v : null;
}

/** Switch a course to another section of the same course; the server's new version comes back. */
export async function selectSharedOption(
  code: string, courseId: string, optionId: string,
): Promise<number | 'not-found' | 'invalid' | null> {
  const r = await apiPost(`/api/s/${encodeURIComponent(code)}/select`, { courseId, optionId });
  if (r.ok) {
    const v = (r.body as { version?: unknown } | null)?.version;
    return typeof v === 'number' ? v : null;
  }
  if (r.status === 404) return 'not-found';
  if (r.status === 400) return 'invalid';
  return null;
}

/** null = could not load. */
export async function listSharedPlans(): Promise<SharedLink[] | null> {
  try {
    const r = await getWithTimeout('/api/shared');
    if (!r.ok) return null;
    const b = (await r.json()) as { shared?: unknown };
    return Array.isArray(b.shared) ? (b.shared as SharedLink[]) : null;
  } catch {
    return null;
  }
}

/** On failure `error` is the server's code (too_many_shares, doc_too_large, rate_limited, ...), 'network', or 'server'. */
export async function createSharedPlan(
  name: string, plan: PlanState,
): Promise<{ code: string; url: string; expiresAt: string } | { error: string }> {
  const r = await apiPost('/api/shared', { name, plan });
  if (!r.ok) return { error: r.status >= 500 || r.error === 'error' ? 'server' : r.error };
  const b = (r.body ?? {}) as { code?: unknown; url?: unknown; expiresAt?: unknown };
  return typeof b.code === 'string' && typeof b.url === 'string' && typeof b.expiresAt === 'string'
    ? { code: b.code, url: b.url, expiresAt: b.expiresAt } : { error: 'server' };
}

export interface CalendarLinks { https: string; webcal: string }

/**
 * One term's feed under the account's link: `<secret>.ics` → `<secret>/<year>-<period>.ics`. Each term is a
 * subscription of its own, named after the term, so subscribing to Winter never brings Fall along.
 */
export function termCalendarLinks(links: CalendarLinks, key: string): CalendarLinks {
  const file = `/${key.replace('|', '-')}.ics`;
  const at = (url: string) => url.replace(/\.ics$/, file);
  return { https: at(links.https), webcal: at(links.webcal) };
}

/**
 * Google's "add a calendar by URL", with the feed already filled in. Google keeps a copy of a feed per URL and
 * answers a re-add from it for hours, so each link adds the feed under a URL of its own: the server ignores the
 * `v` query, and Google fetches what the feed holds now.
 */
export const googleCalendarUrl = (webcal: string, v: string = Date.now().toString(36)): string =>
  `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(`${webcal}?v=${v}`)}`;
export interface CalendarState {
  https: string | null;
  webcal: string | null;
  /** termKey → the plan id the student picked for it. */
  terms: Record<string, string>;
  /** Term keys whose picked plan is gone (or moved to another term); the feed leaves them out. */
  missing: string[];
}

/** null = could not load; callers show a retry-able message rather than an empty calendar. */
export async function fetchCalendar(): Promise<CalendarState | null> {
  try {
    const r = await getWithTimeout('/api/calendar');
    if (!r.ok) return null;
    const b = (await r.json()) as Partial<CalendarState>;
    const str = (v: unknown) => (typeof v === 'string' ? v : null);
    return {
      https: str(b.https),
      webcal: str(b.webcal),
      terms: b.terms && typeof b.terms === 'object' ? b.terms : {},
      missing: Array.isArray(b.missing) ? b.missing : [],
    };
  } catch {
    return null;
  }
}

/** The server replaces the whole map, so callers always send every pick, not just the one that changed. */
export async function saveCalendarTerms(terms: Record<string, string>): Promise<boolean> {
  return (await apiPut('/api/calendar', { terms })).ok;
}

function links(r: ApiResult): CalendarLinks | null {
  if (!r.ok) return null;
  const b = (r.body ?? {}) as { https?: unknown; webcal?: unknown };
  return typeof b.https === 'string' && typeof b.webcal === 'string' ? { https: b.https, webcal: b.webcal } : null;
}

/** Idempotent: an existing link comes back unchanged. */
export const createCalendarLink = async (): Promise<CalendarLinks | null> => links(await apiPost('/api/calendar/link', {}));
/** A NEW secret; the old link stops working at once. */
export const resetCalendarLink = async (): Promise<CalendarLinks | null> => links(await apiPost('/api/calendar/reset', {}));

const RMP_MAX_NAMES = 20; // the server's per-request limit
const rmpCache = new Map<string, RmpLookup>();
/** Tests only: the cache is page-session state, so each test starts from nothing. */
export const clearRmpCache = (): void => rmpCache.clear();

/**
 * Ratings change monthly, so a name looked up once stays answered for the page session.
 * Failures are never cached: the next click should get another try. null = the lookup
 * failed (signed out, offline, server error); callers fall back to RMP's search.
 */
export async function lookupRmp(names: string[]): Promise<RmpLookup[] | null> {
  const wanted = names.map((n) => n.trim());
  const missing = [...new Set(wanted.filter((n) => !rmpCache.has(n)))];
  try {
    for (let i = 0; i < missing.length; i += RMP_MAX_NAMES) {
      const q = new URLSearchParams();
      const chunk = missing.slice(i, i + RMP_MAX_NAMES);
      for (const n of chunk) q.append('name', n);
      const r = await getWithTimeout(`/api/rmp?${q}`);
      if (!r.ok) return null;
      const b = (await r.json()) as { results?: unknown };
      if (!Array.isArray(b.results)) return null;
      // Results come back in request order; key by what we asked, not by what the server echoes.
      const results = b.results as RmpLookup[];
      chunk.forEach((n, j) => { if (results[j]) rmpCache.set(n, results[j]); });
    }
  } catch {
    return null;
  }
  const out: RmpLookup[] = [];
  for (const n of wanted) {
    const hit = rmpCache.get(n);
    if (!hit) return null;
    out.push(hit);
  }
  return out;
}
