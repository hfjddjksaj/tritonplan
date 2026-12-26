import { afterEach, beforeEach, vi } from 'vitest';

/** Fake timers for the tests of the calling `describe`. */
export function useSlowClock(): void {
  beforeEach(() => {
    vi.useFakeTimers();
    // Any AbortSignal.timeout runs on the fake clock too, so the test holds for either way of timing out.
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms: number) => {
      const c = new AbortController();
      setTimeout(() => c.abort(new DOMException('The operation timed out.', 'TimeoutError')), ms);
      return c.signal;
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
}

/**
 * Like a real fetch: headers after `headersMs` (never, if null), then the body after
 * `bodyMs` more; aborting the signal fails whichever is still outstanding.
 */
export function slowServer(headersMs: number | null, bodyMs: number, body: unknown, status = 200) {
  vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => {
    const signal = init.signal!;
    return new Promise<Response>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason));
      if (headersMs === null) return;
      setTimeout(() => {
        let done = false;
        const stream = new ReadableStream<Uint8Array>({
          start(c) {
            signal.addEventListener('abort', () => { if (!done) { done = true; c.error(signal.reason); } });
            setTimeout(() => {
              if (done) return;
              done = true;
              c.enqueue(new TextEncoder().encode(JSON.stringify(body)));
              c.close();
            }, bodyMs);
          },
        });
        resolve(new Response(stream, { status }));
      }, headersMs);
    });
  }));
}

/** How a promise stands, without waiting for it. */
export function track(p: Promise<unknown>) {
  const t: { settled: boolean; value?: unknown; error?: unknown } = { settled: false };
  p.then((v) => { t.settled = true; t.value = v; }, (e: unknown) => { t.settled = true; t.error = e; });
  return t;
}
