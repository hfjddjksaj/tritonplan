import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPageLoader, KEEP_BYTES, type PageLoader } from './page-loader';

interface Asked { page: number; signal: AbortSignal; answer(r: Response): Promise<void>; fail(): Promise<void> }

let asked: Asked[];
let made: string[];
let revoked: string[];
let loader: PageLoader;
/** Lets everything that waits for an answer go on. */
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

beforeEach(() => {
  asked = [];
  made = [];
  revoked = [];
  vi.useFakeTimers();
  vi.stubGlobal('fetch', vi.fn((url: string, { signal }: { signal: AbortSignal }) => new Promise<Response>((resolve, reject) => {
    const page = Number(/^\/api\/gallery\/files\/f1\/pages\/(\d+)$/.exec(url)![1]);
    signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    asked.push({
      page, signal,
      answer: (r) => { resolve(r); return settle(); },
      fail: () => { reject(new TypeError('Failed to fetch')); return settle(); },
    });
  })));
  vi.stubGlobal('URL', Object.assign(URL, {
    createObjectURL: () => { made.push(`blob:${made.length + 1}`); return made.at(-1)!; },
    revokeObjectURL: (url: string) => { revoked.push(url); },
  }));
  loader = createPageLoader({ id: 'f1', pages: 40 });
});
afterEach(() => {
  loader.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Only the blob is read of an image. `bytes`: how large it says it is. */
const image = (bytes = 1000) => ({ ok: true, status: 200, blob: async () => ({ size: bytes }) }) as unknown as Response;
const refusal = (status: number, body: unknown = { error: 'x' }) => new Response(JSON.stringify(body), { status });
/** The pages being asked for that nobody has called off or answered. */
const pages = () => asked.map((a) => a.page);
const open = () => asked.filter((a) => !a.signal.aborted).map((a) => a.page);
const last = (page: number) => asked.filter((a) => a.page === page).at(-1)!;
const arrive = (page: number, bytes?: number) => last(page).answer(image(bytes));
const states = (...of: number[]) => of.map((n) => loader.page(n).state);

describe('what it asks for', () => {
  it('is what is in view and two pages on either side, four at a time, the view first', async () => {
    loader.want(5, 6);
    expect(pages()).toEqual([5, 6, 7, 4]);
    await arrive(6);
    expect(pages()).toEqual([5, 6, 7, 4, 8]);
    await arrive(5);
    await arrive(7);
    expect(pages()).toEqual([5, 6, 7, 4, 8, 3]);
    await arrive(3);
    await arrive(4);
    await arrive(8);
    expect(pages()).toHaveLength(6);
    expect(states(2, 3, 4, 5, 6, 7, 8, 9)).toEqual(['waiting', 'ready', 'ready', 'ready', 'ready', 'ready', 'ready', 'waiting']);
  });

  it('ends where the file does', () => {
    loader.want(40, 40);
    expect(pages()).toEqual([40, 39, 38]);
  });

  it('calls off what has been passed, and goes on with what is in view now', async () => {
    loader.want(1, 1);
    expect(pages()).toEqual([1, 2, 3]);
    await arrive(2);
    loader.want(50, 50); // of 40
    loader.want(30, 30);
    expect(asked.slice(0, 3).map((a) => a.signal.aborted)).toEqual([true, false, true]);
    expect(open()).toEqual([2, 30, 31, 29, 32]);
    await arrive(30);
    expect(open()).toEqual([2, 30, 31, 29, 32, 28]);
    expect(states(1, 2, 3, 30)).toEqual(['waiting', 'ready', 'waiting', 'ready']);
  });

  it('keeps what is still wanted on its way when the view moves by a page', () => {
    loader.want(5, 6);
    loader.want(6, 7);
    expect(asked.map((a) => a.signal.aborted)).toEqual([false, false, false, false]);
    loader.want(9, 9);
    expect(open()).toEqual([7, 9, 10, 8]);
  });

  it('never asks twice for a page that has come', async () => {
    loader.want(1, 1);
    for (const n of [1, 2, 3]) await arrive(n);
    const { url } = loader.page(1);
    loader.want(20, 20);
    loader.want(1, 1);
    expect(pages().filter((n) => n <= 3)).toEqual([1, 2, 3]);
    expect(loader.page(1)).toEqual({ state: 'ready', url });
    expect(revoked).toEqual([]);
  });

  it('gives a page the same answer until there is news of it, and says when there is', async () => {
    const tell = vi.fn();
    const stop = loader.subscribe(tell);
    loader.want(1, 1);
    expect(tell).not.toHaveBeenCalled();
    await arrive(1);
    expect(tell).toHaveBeenCalledTimes(1);
    expect(loader.page(1)).toBe(loader.page(1));
    expect(loader.page(2)).toBe(loader.page(3));
    stop();
    await arrive(2);
    expect(tell).toHaveBeenCalledTimes(1);
  });
});

describe('a page that does not come', () => {
  it.each<[string, (a: Asked) => Promise<void>]>([
    ['no answer', (a) => a.fail()],
    ['a 502', (a) => a.answer(refusal(502))],
    ['a 500', (a) => a.answer(refusal(500))],
    ['an image that breaks off', (a) => a.answer({ ok: true, status: 200, blob: () => Promise.reject(new TypeError('x')) } as unknown as Response)],
  ])('%s: fails alone, the others come, and it is asked for again only when told to', async (_, breakIt) => {
    loader.want(1, 1);
    await breakIt(last(1));
    await arrive(2);
    expect(states(1, 2, 3)).toEqual(['failed', 'ready', 'waiting']);
    expect(loader.stopped()).toBeNull();
    loader.want(30, 30);
    loader.want(1, 1);
    expect(pages().filter((n) => n === 1)).toHaveLength(1);
    loader.again(1);
    expect(pages().filter((n) => n === 1)).toHaveLength(2);
    expect(states(1)).toEqual(['waiting']);
    await arrive(1);
    expect(states(1)).toEqual(['ready']);
  });

  it('is given up after a minute, also when its answer has begun', async () => {
    loader.want(1, 1);
    let cut!: () => void;
    await last(1).answer({ ok: true, status: 200, blob: () => new Promise((_, reject) => { cut = () => reject(new DOMException('x', 'AbortError')); }) } as unknown as Response);
    vi.advanceTimersByTime(59_000);
    expect(last(1).signal.aborted).toBe(false);
    vi.advanceTimersByTime(2_000);
    expect(last(1).signal.aborted).toBe(true);
    cut();
    await settle();
    expect(states(1)).toEqual(['failed']);
  });
});

describe('a refusal that is about more than the page', () => {
  it.each([
    [401, { error: 'unauthorized' }, { why: 'signed-out' }],
    [403, { error: 'ucsd_only' }, { why: 'signed-out' }],
    [404, { error: 'not_found' }, { why: 'gone' }],
    [429, { error: 'rate_limited', retryAfter: 1500 }, { why: 'too-many', minutes: 25 }],
    [429, { error: 'rate_limited', retryAfter: 61 }, { why: 'too-many', minutes: 2 }],
  ])('%i %o stops everything', async (status, body, stopped) => {
    const tell = vi.fn();
    loader.want(1, 1);
    await arrive(1);
    loader.want(10, 10);
    await arrive(11);
    loader.subscribe(tell);
    await last(10).answer(refusal(status, body));
    expect(loader.stopped()).toEqual(stopped);
    expect(loader.stopped()).toBe(loader.stopped());
    expect(tell).toHaveBeenCalledTimes(1);
    expect(asked.filter((a) => a.page !== 1 && a.page !== 11 && a.page !== 10 && !a.signal.aborted)).toEqual([]);
    expect(states(1, 11)).toEqual(['ready', 'ready']); // what is there stays
    const before = asked.length;
    loader.want(20, 20);
    expect(asked).toHaveLength(before);
    loader.again();
    expect(loader.stopped()).toBeNull();
    expect(pages().slice(before)).toEqual([20, 21, 19, 22]);
  });

  it('too many: all that is in view is asked for again, what had failed too, and it may be refused again', async () => {
    loader.want(1, 1);
    await last(3).fail();
    await last(1).answer(refusal(429, { error: 'rate_limited', retryAfter: 60 }));
    expect(states(1, 3)).toEqual(['waiting', 'failed']);
    loader.again();
    expect(pages().slice(3)).toEqual([1, 2, 3]);
    await last(1).answer(refusal(429, { error: 'rate_limited', retryAfter: 30 }));
    expect(loader.stopped()).toEqual({ why: 'too-many', minutes: 1 });
  });

  it('gone, and yet the file is still there: that page alone has failed, and nothing goes round in a circle', async () => {
    loader.want(1, 1);
    await last(1).answer(refusal(404));
    loader.again();
    expect(pages().slice(3)).toEqual([2, 3]);
    expect(states(1)).toEqual(['failed']);
    await last(2).answer(refusal(404)); // nor for the next one
    expect(loader.stopped()).toBeNull();
    expect(states(1, 2, 3)).toEqual(['failed', 'failed', 'waiting']);
    await arrive(3);
    loader.again(1); // told to: the file may have gone by now
    await last(1).answer(refusal(404));
    expect(loader.stopped()).toEqual({ why: 'gone' });
  });

  it('refused, though the account may: the page fails, instead of asking who this is for ever', async () => {
    loader.want(1, 1);
    await last(1).answer(refusal(401));
    expect(states(1)).toEqual(['waiting']);
    loader.again();
    await last(1).answer(refusal(401));
    expect(loader.stopped()).toBeNull();
    expect(states(1)).toEqual(['failed']);
    await arrive(2); // from here on a refusal is news again
    await last(3).answer(refusal(401));
    expect(loader.stopped()).toEqual({ why: 'signed-out' });
  });
});

describe('the images', () => {
  it('are let go at the end, and one that comes later is not made', async () => {
    loader.want(1, 1);
    await arrive(1);
    await arrive(2);
    loader.close();
    expect(last(3).signal.aborted).toBe(true);
    expect(revoked).toEqual(made);
    await arrive(3);
    expect(made).toHaveLength(2);
    loader.want(10, 10);
    loader.again();
    expect(pages()).toEqual([1, 2, 3]);
  });

  it('one that comes after it was called off is not made either', async () => {
    let come!: () => void;
    loader.want(1, 1);
    await last(1).answer({ ok: true, status: 200, blob: () => new Promise((r) => { come = () => r({ size: 1 } as Blob); }) } as unknown as Response);
    loader.want(20, 20);
    come();
    await settle();
    expect(made).toEqual([]);
    expect(states(1)).toEqual(['waiting']);
  });

  it('weigh so much at most: the farthest from the view go, and are asked for again when they come back', async () => {
    const quarter = KEEP_BYTES / 4;
    loader.want(1, 1);
    for (const n of [1, 2, 3]) await arrive(n, quarter);
    loader.want(8, 8);
    await arrive(8, quarter);
    expect(revoked).toEqual([]);
    await arrive(9, quarter);
    expect(states(1, 2, 3, 8, 9)).toEqual(['waiting', 'ready', 'ready', 'ready', 'ready']);
    expect(revoked).toEqual(['blob:1']);
    await arrive(7, quarter);
    expect(states(2, 3)).toEqual(['waiting', 'ready']);
    loader.want(1, 1);
    expect(pages().slice(-2)).toEqual([1, 2]);
  });

  it('it goes by where the view is, not by where it last rested', async () => {
    const quarter = KEEP_BYTES / 4;
    loader.want(1, 1);
    for (const n of [1, 2, 3]) await arrive(n, quarter);
    loader.want(30, 30);
    expect(pages().slice(3)).toEqual([30, 31, 29, 32]);
    loader.see(1, 1);
    expect(last(30).signal.aborted).toBe(false); // it may be back at once
    for (const n of [30, 31, 29]) await arrive(n, quarter);
    expect(states(1, 2, 3)).toEqual(['ready', 'ready', 'ready']);
    expect(pages()).toHaveLength(7); // what one has scrolled away from is not asked for any more, least of all again
    loader.want(1, 1);
    expect(open()).toEqual([1, 2, 3, 30, 31, 29]);
    expect(pages()).toHaveLength(7);
  });

  it('back where it rested before it had moved on, it goes on with that', async () => {
    loader.want(10, 10);
    loader.see(30, 30);
    await arrive(10);
    expect(pages()).toEqual([10, 11, 9, 12]);
    loader.see(10, 10);
    expect(pages()).toEqual([10, 11, 9, 12, 8]);
  });

  it('those in view and beside it stay, whatever they weigh', async () => {
    loader.want(5, 5);
    for (const n of [5, 6, 4, 7, 3]) await arrive(n, KEEP_BYTES);
    expect(revoked).toEqual([]);
  });
});
