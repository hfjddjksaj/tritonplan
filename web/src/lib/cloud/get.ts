/**
 * The reads only the gallery makes. Apart from `api.ts`, which is part of the planner's first load: these load with the
 * gallery.
 */
import type { UserPrefs } from '@triton/shared';
import { getWithTimeout, NO_ANSWER, resultOf, type ApiResult } from './api';

/**
 * A GET that never throws, like `apiPost`. Every GET is answered with JSON, so a 200 without any broke off on the way:
 * no answer, as is one the caller called off through `signal`.
 */
export async function apiGet(path: string, signal?: AbortSignal): Promise<ApiResult> {
  const ctl = new AbortController();
  const callOff = () => ctl.abort(signal?.reason);
  if (signal?.aborted) callOff();
  signal?.addEventListener('abort', callOff);
  try {
    const r = await resultOf(await getWithTimeout(path, ctl));
    return r.ok && r.body === null ? NO_ANSWER : r;
  } catch {
    return NO_ANSWER;
  } finally {
    signal?.removeEventListener('abort', callOff);
  }
}

/** The appearance settings alone, for a page without the planner's state. null: signed out; no answer throws, as in `fetchMe`. */
export async function fetchPrefs(): Promise<UserPrefs | null> {
  const r = await getWithTimeout('/api/prefs');
  if (r.status === 401) return null;
  if (!r.ok) throw new Error(`GET /api/prefs failed: ${r.status}`);
  return (await r.json()) as UserPrefs;
}
