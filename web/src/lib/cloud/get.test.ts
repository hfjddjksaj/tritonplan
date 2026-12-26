import { afterEach, describe, expect, it, vi } from 'vitest';
import { slowServer, track, useSlowClock } from '../../test/slow-server';
import { apiGet, fetchPrefs } from './get';

const res = (status: number, body: unknown = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const stub = (fn: (...a: unknown[]) => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(fn));
const calls = () => (fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls;
afterEach(() => vi.unstubAllGlobals());

describe('apiGet', () => {
  it('gives the body, or the error with its status and how long to wait', async () => {
    stub(async () => res(200, { a: 1 }));
    expect(await apiGet('/api/x?a=1')).toEqual({ ok: true, body: { a: 1 } });
    const [url, init] = calls()[0]!;
    expect(url).toBe('/api/x?a=1');
    expect(init).toMatchObject({ credentials: 'same-origin' });
    expect(init.method).toBeUndefined();
    expect(init.body).toBeUndefined();
    stub(async () => res(429, { error: 'rate_limited', retryAfter: 7 }));
    expect(await apiGet('/api/x')).toEqual({ ok: false, status: 429, error: 'rate_limited', retryAfter: 7 });
    stub(async () => res(502, '<html></html>')); // the seconds of a deploy
    expect(await apiGet('/api/x')).toEqual({ ok: false, status: 502, error: 'error' });
  });
  it('never throws: no answer, or one that breaks off, is a network failure', async () => {
    const network = { ok: false, status: 0, error: 'network' };
    stub(async () => { throw new TypeError('x'); });
    expect(await apiGet('/api/x')).toEqual(network);
    stub(async () => res(200, '{"a":'));
    expect(await apiGet('/api/x')).toEqual(network);
    // Called off before it began.
    stub(async (...a) => {
      const { signal } = a[1] as RequestInit;
      if (signal!.aborted) throw signal!.reason;
      return res(200, {});
    });
    expect(await apiGet('/api/x', AbortSignal.abort())).toEqual(network);
  });
});

describe('apiGet on a slow or hung server', () => {
  useSlowClock();

  it('no headers within 15 s is a network failure; a body may take longer', async () => {
    slowServer(null, 0, {});
    const hung = track(apiGet('/api/x'));
    await vi.advanceTimersByTimeAsync(14_999);
    expect(hung.settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(hung.value).toEqual({ ok: false, status: 0, error: 'network' });

    slowServer(200, 20_000, { a: 1 });
    const slow = track(apiGet('/api/x'));
    await vi.advanceTimersByTimeAsync(20_200);
    expect(slow.value).toEqual({ ok: true, body: { a: 1 } });
  });

  it('the caller can call it off, before the headers and in the middle of the body', async () => {
    const network = { ok: false, status: 0, error: 'network' };
    slowServer(null, 0, {});
    const early = new AbortController();
    const waiting = track(apiGet('/api/x', early.signal));
    await vi.advanceTimersByTimeAsync(10);
    early.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(waiting.value).toEqual(network);

    slowServer(10, 5_000, { a: 1 });
    const late = new AbortController();
    const reading = track(apiGet('/api/x', late.signal));
    await vi.advanceTimersByTimeAsync(100);
    expect(reading.settled).toBe(false);
    late.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(reading.value).toEqual(network);
  });
});

describe('fetchPrefs', () => {
  it('200 → the preferences, 401 → null (signed out), other → throws', async () => {
    stub(async () => res(200, { skin: 'winter' }));
    expect(await fetchPrefs()).toEqual({ skin: 'winter' });
    expect(calls().map((c) => c[0])).toEqual(['/api/prefs']);
    stub(async () => res(200, {}));
    expect(await fetchPrefs()).toEqual({}); // signed in, nothing chosen yet
    stub(async () => res(401, { error: 'unauthorized' }));
    expect(await fetchPrefs()).toBeNull();
    stub(async () => res(500));
    await expect(fetchPrefs()).rejects.toThrow();
    stub(async () => { throw new TypeError('offline'); });
    await expect(fetchPrefs()).rejects.toThrow();
  });
});
