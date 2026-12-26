import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { nav } from '../nav';
import { ask, forget, forgetAccount, hold, renew, resetAnswersForTests, retry, useAnswer } from './answers';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Every request in the order it was sent; each is answered by the test, whenever it likes. */
interface Sent { path: string; signal: AbortSignal; answer(status: number, body?: unknown): Promise<void>; drop(): Promise<void> }
let sent: Sent[];
const paths = () => sent.map((r) => r.path);

let container: HTMLDivElement;
let root: Root;
let assign: ReturnType<typeof vi.spyOn>;

/** Lets what has been answered be read and shown. */
const settle = () => act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); });
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  sent = [];
  vi.stubGlobal('fetch', vi.fn((url: string, init: RequestInit) => new Promise<Response>((resolve, reject) => {
    const signal = init.signal!;
    signal.addEventListener('abort', () => reject(signal.reason));
    sent.push({
      path: url.replace(/^\/api\/gallery/, ''),
      signal,
      answer: (status, body = {}) => { resolve(new Response(JSON.stringify(body), { status })); return settle(); },
      drop: () => { reject(new TypeError('Failed to fetch')); return settle(); },
    });
  })));
  assign = vi.spyOn(nav, 'assign').mockImplementation(() => {});
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  resetAnswersForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

let again: Record<string, () => void> = {};
/** What it has shown, render by render. */
let shown: string[] = [];
function User({ path, name = path ?? 'none' }: { path: string | null; name?: string }) {
  const a = useAnswer<{ n: number }>(path);
  again[name] = a.again;
  const text = `${a.value ? a.value.n : '-'}${a.failed ? ` failed ${a.failed.status}` : ''}`;
  shown.push(text);
  return <p title={name}>{text}</p>;
}
const says = (name: string) => container.querySelector(`[title="${name}"]`)?.textContent;
const render = async (node: ReactNode) => { act(() => root.render(node)); await settle(); };
beforeEach(() => { again = {}; shown = []; });

describe('ask', () => {
  it('is a GET under /api/gallery that never throws', async () => {
    const good = ask<{ n: number }>('/courses/MATH-20D');
    await sent[0]!.answer(200, { n: 1 });
    expect(await good).toEqual({ ok: true, body: { n: 1 } });
    expect(vi.mocked(fetch).mock.calls[0]![0]).toBe('/api/gallery/courses/MATH-20D');
    const ctl = new AbortController();
    const off = ask('/files/1', ctl.signal);
    ctl.abort();
    expect(await off).toEqual({ ok: false, status: 0, error: 'network' });
  });

  it('no list of courses: the gallery has been closed, and the planner is all there is', async () => {
    void ask('/courses/MATH-20D');
    void ask('/files/1');
    await sent[0]!.answer(404, { error: 'not_found' });
    await sent[1]!.answer(404, { error: 'not_found' });
    expect(assign).not.toHaveBeenCalled();
    void ask('/courses');
    await sent[2]!.answer(404, { error: 'not_found' });
    expect(assign.mock.calls).toEqual([['/']]);
  });
});

describe('useAnswer', () => {
  it('two that show the same share one request', async () => {
    await render(<StrictMode><User path="/courses" name="a" /><User path="/courses" name="b" /></StrictMode>);
    expect(paths()).toEqual(['/courses']);
    expect([says('a'), says('b')]).toEqual(['-', '-']);
    await sent[0]!.answer(200, { n: 1 });
    expect([says('a'), says('b')]).toEqual(['1', '1']);
  });

  it('what is known is there at once, and is asked for again from 60 s on, the old one staying meanwhile', async () => {
    await render(<User path="/courses" />);
    await sent[0]!.answer(200, { n: 1 });
    await render(null);
    await pass(59_999);
    shown = [];
    await render(<User path="/courses" />);
    expect(shown).toEqual(['1']);
    expect(sent).toHaveLength(1);
    await render(null);
    await pass(1);
    shown = [];
    await render(<User path="/courses" />);
    expect(shown).toEqual(['1']);
    expect(sent).toHaveLength(2);
    await sent[1]!.answer(200, { n: 2 });
    expect(says('/courses')).toBe('2');
  });

  it('forgotten, it is asked for again: now by whoever shows it, else by the next one to', async () => {
    await render(<><User path="/uploads" /><User path="/uploads/7" /><User path="/courses" /></>);
    for (const r of [...sent]) await r.answer(200, { n: 1 });
    await render(<><User path="/uploads" /><User path="/courses" /></>);
    sent = [];
    act(() => forget('/uploads'));
    await settle();
    expect(paths()).toEqual(['/uploads']);
    expect(says('/uploads')).toBe('1');
    await sent[0]!.answer(200, { n: 2 });
    expect(says('/uploads')).toBe('2');
    await render(<User path="/uploads/7" />);
    expect(paths()).toEqual(['/uploads', '/uploads/7']);
    act(() => forget());
    await settle();
    expect(paths().slice(2)).toEqual(['/uploads/7']);
  });

  it('forgotten twice in one go it is asked for once', async () => {
    await render(<User path="/owner/queue" />);
    await sent[0]!.answer(200, { n: 1 });
    act(() => { forget('/owner/queue'); forget('/owner/'); });
    await settle();
    expect(sent).toHaveLength(2);
  });

  it('a request that fails leaves the old value; asking again helps, and the failure goes with the next answer', async () => {
    await render(<User path="/uploads" />);
    await sent[0]!.answer(200, { n: 1 });
    act(() => again['/uploads']!());
    await settle();
    await sent[1]!.drop();
    expect(says('/uploads')).toBe('1 failed 0');
    shown = [];
    act(() => again['/uploads']!());
    await settle();
    expect(shown).toEqual([]); // a poll while the server is away does not make the page blink
    await sent[2]!.answer(500, { error: 'server' });
    expect(says('/uploads')).toBe('1 failed 500');
    act(() => again['/uploads']!());
    await settle();
    await sent[3]!.answer(200, { n: 2 });
    expect(says('/uploads')).toBe('2');
  });

  it('with nothing to show, asking again reads as asking and not as failed', async () => {
    await render(<User path="/uploads" />);
    await sent[0]!.answer(502);
    expect(says('/uploads')).toBe('- failed 502');
    act(() => again['/uploads']!());
    await settle();
    expect(says('/uploads')).toBe('-');
    await sent[1]!.answer(200, { n: 1 });
    expect(says('/uploads')).toBe('1');
  });

  it('asking again while the answer is on its way waits for that one', async () => {
    await render(<User path="/uploads" />);
    act(() => again['/uploads']!());
    await settle();
    act(() => again['/uploads']!());
    await settle();
    expect(sent).toHaveLength(1);
    await sent[0]!.answer(200, { n: 1 });
    act(() => again['/uploads']!());
    await settle();
    expect(sent).toHaveLength(2);
  });

  it('forgotten while an answer is on its way, that one may be too old: another is sent, and the newer one stands', async () => {
    await render(<User path="/uploads" />);
    act(() => forget('/uploads'));
    await settle();
    expect(sent).toHaveLength(2);
    await sent[1]!.answer(200, { n: 2 });
    await sent[0]!.answer(200, { n: 1 });
    expect(says('/uploads')).toBe('2');
    await render(null);
    await render(<User path="/uploads" />);
    expect(sent).toHaveLength(2); // the late one did not make it stale either
  });

  it('answers in their order are both shown, however often it is forgotten', async () => {
    await render(<User path="/uploads" />);
    for (let i = 0; i < 3; i++) {
      act(() => forget('/uploads'));
      await settle();
    }
    expect(sent).toHaveLength(4);
    await sent[0]!.answer(200, { n: 1 });
    expect(says('/uploads')).toBe('1');
    await sent[2]!.drop(); // not the last one: no news about the last
    expect(says('/uploads')).toBe('1');
    await sent[1]!.answer(200, { n: 2 });
    expect(says('/uploads')).toBe('2');
    await sent[3]!.answer(200, { n: 4 });
    expect(says('/uploads')).toBe('4');
    await render(null);
    await render(<User path="/uploads" />);
    expect(sent).toHaveLength(4);
  });

  it.each([[500, 'server'], [404, 'not_found']])('requests that cross: a %s from before an answer does not stand beside it, one from after it does', async (status, error) => {
    await render(<User path="/uploads" />);
    await sent[0]!.answer(status, { error });
    for (let i = 0; i < 3; i++) {
      act(() => forget('/uploads'));
      await settle();
    }
    expect([says('/uploads'), sent.length]).toEqual([`- failed ${status}`, 4]);
    await sent[1]!.answer(200, { n: 1 });
    expect(says('/uploads')).toBe('1');
    await sent[3]!.drop();
    await sent[2]!.answer(200, { n: 2 });
    expect(says('/uploads')).toBe('2 failed 0');
  });

  it('the same failure again counts from the last time', async () => {
    await render(<User path="/uploads" />);
    await sent[0]!.drop();
    for (let i = 0; i < 2; i++) {
      act(() => forget('/uploads'));
      await settle();
    }
    await sent[2]!.drop();
    await sent[1]!.answer(200, { n: 1 });
    expect(says('/uploads')).toBe('1 failed 0');
  });

  it('coming and going while the answer is on its way neither loses nor doubles it', async () => {
    const complain = vi.spyOn(console, 'error');
    for (let i = 0; i < 3; i++) {
      await render(<User path="/courses" />);
      await render(null);
    }
    expect(sent).toHaveLength(1);
    shown = [];
    await sent[0]!.answer(200, { n: 1 });
    expect(shown).toEqual([]);
    await render(<User path="/courses" />);
    expect(shown).toEqual(['1']);
    expect(sent).toHaveLength(1);
    expect(complain).not.toHaveBeenCalled();
  });

  it('gone again at once, it is not asked for at all; nor by an `again` nobody waits for', async () => {
    act(() => root.render(<User path="/courses" />));
    const late = again['/courses']!;
    act(() => root.render(null));
    // The request goes out once all that happens in one go has happened.
    late();
    await settle();
    expect(sent).toEqual([]);
    late();
    await settle();
    expect(sent).toEqual([]);
  });

  it('a page that shows its failure in another component does not ask in a circle; later it does ask', async () => {
    function Page() {
      const { failed } = useAnswer('/courses');
      return failed ? <User key="b" path="/courses" name="error" /> : <User key="a" path="/courses" name="list" />;
    }
    await render(<Page />);
    await sent[0]!.answer(500);
    await settle();
    expect(says('error')).toBe('- failed 500');
    expect(sent).toHaveLength(1);
    await render(null);
    await pass(3_000);
    await render(<User path="/courses" />);
    expect(sent).toHaveLength(2);
  });

  it('nothing is asked for null, and another path never shows the answer of the one before', async () => {
    await render(<User path={null} name="u" />);
    expect(says('u')).toBe('-');
    act(() => again.u!());
    await settle();
    expect(sent).toEqual([]);
    await render(<User path="/courses/MATH-20D" name="u" />);
    await sent[0]!.answer(200, { n: 20 });
    expect(says('u')).toBe('20');
    shown = [];
    await render(<User path="/courses/MATH-18" name="u" />);
    expect(shown).toEqual(['-']);
    await render(<User path="/courses/MATH-20D" name="u" />);
    await sent[1]!.answer(200, { n: 18 });
    expect(says('u')).toBe('20');
    expect(sent).toHaveLength(2);
  });

  it('says whether the answer was asked for since one has come to it: neither a kept one nor one on its way was', async () => {
    let anew: boolean | null = null;
    function Opens({ path }: { path: string }) {
      ({ anew } = useAnswer(path));
      return null;
    }
    await render(<Opens path="/files/1" />);
    expect(anew).toBe(false);
    await sent[0]!.answer(200, { n: 1 });
    expect(anew).toBe(true);
    act(() => forget('/files/1'));
    await settle();
    // Away and back, with that request still out.
    await render(<Opens path="/files/2" />);
    expect(anew).toBe(false);
    await sent[2]!.answer(200, { n: 2 });
    expect(anew).toBe(true);
    await render(<Opens path="/files/1" />);
    expect(anew).toBe(false);
    await sent[1]!.answer(200, { n: 1 });
    expect(anew).toBe(false);
    act(() => forget('/files/1'));
    await settle();
    await sent[3]!.answer(200, { n: 1 });
    expect([anew, sent.length]).toEqual([true, 4]);
  });

  it('an answer that breaks off on the way is given up on after a minute', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_: string, { signal }: RequestInit) => new Response(new ReadableStream({
      start: (c) => { signal!.addEventListener('abort', () => c.error(signal!.reason)); },
    }), { status: 200 })));
    await render(<User path="/courses" />);
    await pass(59_999);
    expect(says('/courses')).toBe('-');
    await pass(1);
    await settle();
    expect(says('/courses')).toBe('- failed 0');
  });
});

describe('an answer that is no longer new', () => {
  let current: boolean;
  function Now() { ({ current } = useAnswer('/courses/CSE-130')); return null; }
  const look = async () => { await render(null); await render(<Now />); return current; };

  it('says so from 60 s on, after a change of ours and after a failure, until the next answer', async () => {
    await render(<Now />);
    expect(current).toBe(false); // there is none
    await sent[0]!.answer(200, { n: 1 });
    expect(current).toBe(true);
    await pass(59_999);
    expect(await look()).toBe(true);
    await pass(1);
    expect(await look()).toBe(false);
    await sent[1]!.answer(200, { n: 1 });
    expect(current).toBe(true);
    act(() => forget('/courses'));
    expect(await look()).toBe(false);
    await sent[2]!.drop();
    expect(current).toBe(false);
    expect(await look()).toBe(false);
  });

  it('of no use to somebody, it is asked for at once, and only its failure goes off the screen', async () => {
    await render(<User path="/courses/CSE-130" />);
    await sent[0]!.answer(200, { n: 1 });
    act(() => retry('/courses/CSE-130'));
    await settle();
    expect([says('/courses/CSE-130'), sent.length]).toEqual(['1', 2]);
    await sent[1]!.drop();
    expect(says('/courses/CSE-130')).toBe('1 failed 0');
    act(() => retry('/courses/CSE-130'));
    act(() => retry('/courses/CSE-130'));
    await settle();
    expect([says('/courses/CSE-130'), sent.length]).toEqual(['1', 3]);
    await sent[2]!.answer(200, { n: 2 });
    expect(says('/courses/CSE-130')).toBe('2');
  });

  it('does not stand beside a 404, which says that it is gone', async () => {
    await render(<User path="/courses/CSE-130" />);
    await sent[0]!.answer(200, { n: 1 });
    act(() => forget('/courses'));
    await settle();
    act(() => forget('/courses'));
    await settle();
    await sent[2]!.answer(404, { error: 'not_found' });
    expect(says('/courses/CSE-130')).toBe('- failed 404');
    await sent[1]!.answer(200, { n: 1 }); // asked before it
    expect(says('/courses/CSE-130')).toBe('- failed 404');
  });
});

describe('renew', () => {
  it('asks once for each answer on screen that is no longer new, and shows the old one until then', async () => {
    await render(<><User path="/courses" name="a" /><User path="/courses" name="b" /><User path="/uploads" /></>);
    await sent[0]!.answer(200, { n: 1 });
    await pass(5_000);
    await sent[1]!.answer(200, { n: 2 });
    await pass(55_000);
    sent = [];
    act(() => { renew(); renew(); });
    await settle();
    expect(paths()).toEqual(['/courses']);
    expect(says('a')).toBe('1');
    renew(); // it is on its way
    await settle();
    expect(sent).toHaveLength(1);
    await sent[0]!.answer(200, { n: 3 });
    expect([says('a'), says('b'), says('/uploads')]).toEqual(['3', '3', '2']);
  });

  it('asks again for what has failed, and for nothing that is not on screen', async () => {
    await render(<><User path="/courses" /><User path="/uploads" /></>);
    await sent[0]!.answer(200, { n: 1 });
    await sent[1]!.answer(500);
    await render(<User path="/uploads" />);
    await pass(60_000);
    sent = [];
    renew();
    await settle();
    expect(paths()).toEqual(['/uploads']);
  });

  /** A page as they are written: loading, failed with something under it to type into, or what there is. */
  let states: string[];
  let typed: string;
  let type: (text: string) => void;
  function Under() {
    [typed, type] = useState('');
    return null;
  }
  function Page() {
    const { value, failed, again: retry } = useAnswer<{ n: number }>('/courses/CSE-130');
    again.page = retry;
    const state = value ? `value ${value.n}` : failed ? `failed ${failed.status} ${failed.error}` : 'loading';
    states.push(state);
    return value || !failed ? <p>{state}</p> : <div>{state}<Under /></div>;
  }
  /** The page shows its failure, somebody has typed under it, and four seconds later it is renewed. */
  async function renewed() {
    states = [];
    await render(<Page />);
    await sent[0]!.answer(404, { error: 'not_found' });
    expect(states).toEqual(['loading', 'failed 404 not_found']);
    act(() => type('half a report'));
    await pass(4_000);
    states = [];
    act(() => renew());
    await settle();
    expect(sent).toHaveLength(2);
    expect(states).toEqual([]);
  }

  it('a failure with nothing beside it stays on screen until there is an answer', async () => {
    await renewed();
    await sent[1]!.answer(200, { n: 1 });
    expect(states).toEqual(['value 1']);
  });

  it('the same failure again changes nothing on screen', async () => {
    await renewed();
    await sent[1]!.answer(404, { error: 'not_found' });
    expect(states).toEqual([]);
    expect(typed).toBe('half a report');
    // Nor beside a value.
    await render(<User path="/uploads" />);
    await sent[2]!.answer(200, { n: 1 });
    for (const r of [3, 4]) {
      shown = [];
      act(() => again['/uploads']!());
      await settle();
      await sent[r]!.drop();
      expect(shown).toEqual(r === 3 ? ['1 failed 0'] : []);
    }
  });

  it('another failure takes its place, without a gap', async () => {
    await renewed();
    await sent[1]!.answer(429, { error: 'rate_limited', retryAfter: 60 });
    expect(states).toEqual(['failed 429 rate_limited']);
    expect(typed).toBe('half a report');
    await pass(4_000);
    act(() => renew());
    await settle();
    let failed: unknown;
    function Wait() { failed = useAnswer('/courses/CSE-130').failed; return null; }
    await render(<><Page /><Wait /></>);
    await sent[2]!.answer(429, { error: 'rate_limited', retryAfter: 700 }); // the wait is part of what it says
    expect(failed).toMatchObject({ status: 429, retryAfter: 700 });
  });

  it('Try again does read as asking, also while the answer is on its way already', async () => {
    await renewed();
    act(() => again.page!());
    await settle();
    expect(states).toEqual(['loading']);
    expect(sent).toHaveLength(2);
    await sent[1]!.answer(404, { error: 'not_found' });
    expect(states).toEqual(['loading', 'failed 404 not_found']);
  });

  it('a page that opens anew reads as asking; one more beside a page that shows the failure takes nothing from it', async () => {
    await renewed();
    await sent[1]!.answer(404, { error: 'not_found' });
    await pass(4_000);
    await render(<><Page /><User path="/courses/CSE-130" name="beside" /></>);
    expect(sent).toHaveLength(3);
    expect(says('beside')).toBe('- failed 404');
    expect(states).not.toContain('loading');
    expect(typed).toBe('half a report');
    await sent[2]!.answer(404, { error: 'not_found' });
    await render(null);
    await pass(4_000);
    await render(<Page />);
    expect(states.at(-1)).toBe('loading');
    expect(sent).toHaveLength(4);
  });

  it('after a change of ours the failure stays as well until there is news', async () => {
    await renewed();
    await sent[1]!.answer(404, { error: 'not_found' });
    act(() => forget('/courses'));
    await settle();
    expect(sent).toHaveLength(3);
    expect(states).toEqual([]);
    await sent[2]!.answer(200, { n: 1 });
    expect(states).toEqual(['value 1']);
  });
});

describe('another account', () => {
  it('sees nothing of the one before, not even an answer still on its way; the public lists stay', async () => {
    const page = <><User path="/courses" /><User path="/courses/MATH-20D" /><User path="/uploads" /><User path="/files/1" /></>;
    await render(page);
    const [list, course, uploads, file] = sent as [Sent, Sent, Sent, Sent];
    await list.answer(200, { n: 1 });
    await course.answer(200, { n: 2 });
    await uploads.answer(200, { n: 3 });
    sent = [];
    act(() => forgetAccount());
    expect(says('/uploads')).toBe('-');
    await file.answer(200, { n: 4 }); // asked for by the account before
    expect(says('/files/1')).toBe('-');
    expect([says('/courses'), says('/courses/MATH-20D')]).toEqual(['1', '2']);
    expect(paths().sort()).toEqual(['/files/1', '/uploads']);
    for (const r of [...sent]) await r.answer(200, { n: 9 });
    expect([says('/uploads'), says('/files/1')]).toEqual(['9', '9']);
  });

  it('is asked about afresh where the one before was refused', async () => {
    await render(<User path="/files/1" />);
    await sent[0]!.answer(401, { error: 'unauthorized' });
    expect(says('/files/1')).toBe('- failed 401');
    act(() => forgetAccount());
    expect(says('/files/1')).toBe('-');
    await settle();
    await sent[1]!.answer(200, { n: 1 });
    expect(says('/files/1')).toBe('1');
  });
});

describe('while an answer is held', () => {
  it('it is not asked for, whatever becomes of it on the server, and is once it is let go', async () => {
    await render(<User path="/files/1" />);
    await sent[0]!.answer(200, { n: 1 });
    const letGo = hold('/files/1');
    forget('/files/');
    again['/files/1']!();
    await pass(60_000);
    renew();
    await settle();
    expect(sent).toHaveLength(1);
    expect(says('/files/1')).toBe('1');
    letGo();
    letGo();
    await settle();
    expect(paths()).toEqual(['/files/1', '/files/1']);
    const other = hold('/files/1');
    letGo(); // it has given up its own, not that of another
    await sent[1]!.answer(200, { n: 2 });
    expect(says('/files/1')).toBe('1');
    other();
    await settle();
    await sent[2]!.answer(404, { error: 'not_found' });
    expect(says('/files/1')).toBe('- failed 404');
  });

  it('nor does one that was on its way take it off the screen; it is asked for again', async () => {
    await render(<User path="/files/1" />);
    await sent[0]!.answer(200, { n: 1 });
    again['/files/1']!();
    await settle();
    const letGo = hold('/files/1');
    await sent[1]!.answer(404, { error: 'not_found' });
    expect(says('/files/1')).toBe('1');
    letGo();
    await settle();
    expect(sent).toHaveLength(3);
  });

  it('others are not, and one that is new enough is not asked for afterwards', async () => {
    await render(<><User path="/files/1" /><User path="/owner/queue" /></>);
    await sent[0]!.answer(200, { n: 1 });
    await sent[1]!.answer(200, { n: 2 });
    const letGo = hold('/files/1');
    forget('/owner/');
    await settle();
    expect(paths().slice(2)).toEqual(['/owner/queue']);
    letGo();
    await settle();
    expect(sent).toHaveLength(3);
  });
});
