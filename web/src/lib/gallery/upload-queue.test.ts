import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GalleryPlacement } from '@triton/shared';
import type { ApiResult } from '../cloud/api';
import { createUploadQueue, type QueueDeps, type UploadQueue } from './upload-queue';

const placement: GalleryPlacement = { course: 'MATH 20D', quarter: 'WI27', kind: 'slides', instructors: ['Dana Whitfield'], title: 'Lecture 1' };
const MB = 1_000_000;
const ok = (body: unknown = {}): ApiResult => ({ ok: true, body });
const no = (status: number, error = 'error', retryAfter?: number): ApiResult => ({ ok: false, status, error, ...(retryAfter && { retryAfter }) });
const CUT = no(0, 'network');
/** What the question is answered when nothing is against the file. */
const FREE = no(400, 'incomplete');
const BUSY = no(409, 'already_uploading');
const said = (r: ApiResult) => ({ done: Promise.resolve(r), abort: () => {} });
const aFile = (name = 'lec1.pdf', size = MB) => {
  const file = new File(['%PDF-'], name);
  Object.defineProperty(file, 'size', { value: size });
  return file;
};
const files = (n: number, newCourse = false) =>
  Array.from({ length: n }, (_, i) => ({ placement, newCourse, file: aFile(`lec${i + 1}.pdf`) }));

interface Put { id: string; file: File; onSent(bytes: number): void; answer(r: ApiResult): void; abort: ReturnType<typeof vi.fn> }

/** A server that says yes to every announcement and drop, and leaves each file on its way until the test answers. */
function fakes(over: Partial<QueueDeps> = {}) {
  const puts: Put[] = [];
  let n = 0;
  const deps = Object.assign({
    register: vi.fn<QueueDeps['register']>(async () => ok({ id: `id-${++n}` })),
    send: vi.fn<QueueDeps['send']>((id, file, onSent) => {
      let answer!: (r: ApiResult) => void;
      const done = new Promise<ApiResult>((resolve) => { answer = resolve; });
      const abort = vi.fn(() => answer(CUT));
      puts.push({ id, file, onSent, answer, abort });
      return { done, abort };
    }),
    ask: vi.fn<QueueDeps['ask']>(() => said(FREE)),
    drop: vi.fn<QueueDeps['drop']>(async () => ok({ ok: true })),
    onTaken: vi.fn<QueueDeps['onTaken']>(),
  }, over);
  return { deps, puts };
}

const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const made: UploadQueue[] = [];
function start(n = 1, over: Partial<QueueDeps> = {}) {
  const f = fakes(over);
  const queue = createUploadQueue(f.deps);
  made.push(queue);
  queue.add(files(n));
  return { ...f, queue };
}
const states = (queue: UploadQueue) => queue.items().map((i) => i.state);
const only = (queue: UploadQueue) => queue.items()[0]!;
const leaving = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  for (const q of made.splice(0)) q.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('three at a time', () => {
  it('announces a file only when its turn has come', async () => {
    const { queue, deps, puts } = start(5);
    await tick();
    expect(deps.register).toHaveBeenCalledTimes(3);
    expect(puts.map((p) => p.id)).toEqual(['id-1', 'id-2', 'id-3']);
    expect(states(queue)).toEqual(['sending', 'sending', 'sending', 'waiting', 'waiting']);

    puts[1]!.answer(ok({ status: 'working' }));
    await tick();
    expect(deps.register).toHaveBeenCalledTimes(4);
    expect(puts.map((p) => p.id)).toEqual(['id-1', 'id-2', 'id-3', 'id-4']);
    expect(deps.onTaken).toHaveBeenCalledTimes(1);

    for (let i = 0; i < 5; i++) { puts[i]?.answer(ok()); await tick(); }
    expect(queue.items()).toEqual([]);
    expect(deps.onTaken).toHaveBeenCalledTimes(5);
  });

  it('announces the labels, the name and the size, and says so of a new course', async () => {
    const f = fakes();
    const queue = createUploadQueue(f.deps);
    made.push(queue);
    queue.add([...files(1, true), ...files(1)]);
    await tick();
    expect(f.deps.register.mock.calls[0]![0]).toStrictEqual({ ...placement, fileName: 'lec1.pdf', bytes: MB, newCourse: true });
    expect(f.deps.register.mock.calls[1]![0]).toStrictEqual({ ...placement, fileName: 'lec1.pdf', bytes: MB });
    expect(f.puts[0]!.file.name).toBe('lec1.pdf');
    expect(queue.items()[0]).toMatchObject({ placement, newCourse: true, id: 'id-1', sent: 0, problem: null });
    expect(new Set(queue.items().map((i) => i.key)).size).toBe(2);
  });

  it('adds what comes later behind what is there', async () => {
    const { queue, deps } = start(3);
    queue.add(files(1));
    await tick();
    expect(deps.register).toHaveBeenCalledTimes(3);
    expect(states(queue)).toEqual(['sending', 'sending', 'sending', 'waiting']);
  });
});

describe('what the list tells', () => {
  it('hands out the same array until something has changed', async () => {
    const { queue, puts } = start();
    await tick();
    const before = queue.items();
    expect(queue.items()).toBe(before);
    puts[0]!.onSent(10);
    expect(queue.items()).not.toBe(before);
    expect(only(queue).sent).toBe(10);
  });

  it('moves with the progress, telling at most ten times a second and always at the end', async () => {
    const { queue, puts } = start();
    await tick();
    const heard = vi.fn();
    const stop = queue.subscribe(heard);
    for (let i = 1; i <= 100; i++) {
      puts[0]!.onSent(i * 1000);
      await tick(10);
    }
    expect(heard.mock.calls.length).toBeGreaterThanOrEqual(9);
    expect(heard.mock.calls.length).toBeLessThanOrEqual(11);
    expect(only(queue).sent).toBe(100_000);
    puts[0]!.onSent(150_000); // kept back
    puts[0]!.onSent(MB);
    expect(only(queue).sent).toBe(MB);
    stop();
    heard.mockClear();
    puts[0]!.answer(ok());
    await tick();
    expect(heard).not.toHaveBeenCalled();
  });

  it('shows the last progress of a pause without being asked again', async () => {
    const { queue, puts } = start();
    await tick();
    puts[0]!.onSent(10);
    puts[0]!.onSent(20);
    expect(only(queue).sent).toBe(10);
    await tick(100);
    expect(only(queue).sent).toBe(20);
  });
});

describe('a file the server does not take yet', () => {
  it.each([[429, 'too_many_open'], [409, 'already_uploading']])('%i %s: waits ten seconds and asks by itself', async (status, error) => {
    const { queue, deps, puts } = start(4);
    await tick();
    puts[0]!.onSent(500);
    puts[0]!.answer(no(status, error));
    await tick();
    expect(only(queue)).toMatchObject({ state: 'waiting', problem: null, sent: 0, id: 'id-1' });
    expect(deps.register).toHaveBeenCalledTimes(3); // its turn is not over: the fourth is not announced to wait as well
    await tick(9_999);
    expect(puts).toHaveLength(3);
    expect(deps.ask).not.toHaveBeenCalled();
    await tick(1);
    expect(deps.ask).toHaveBeenCalledExactlyOnceWith('id-1', expect.any(File));
    expect(puts[3]!.id).toBe('id-1');
    expect(only(queue).state).toBe('sending');
    expect(deps.register).toHaveBeenCalledTimes(3);
  });

  it('announces again when the wait was so long that the server has cleared the id away', async () => {
    const { deps, puts } = start();
    await tick();
    puts[0]!.answer(no(429, 'too_many_open'));
    deps.ask.mockReturnValueOnce(said(no(404, 'not_found')));
    await tick(10_000);
    expect(deps.register).toHaveBeenCalledTimes(2);
    expect(puts[1]!.id).toBe('id-2');
  });

  it('counts one that is there already as taken', async () => {
    const { queue, deps, puts } = start();
    await tick();
    puts[0]!.answer(no(409, 'already_uploaded'));
    await tick();
    expect(queue.items()).toEqual([]);
    expect(deps.onTaken).toHaveBeenCalledTimes(1);
  });
});

describe('a file that stops', () => {
  it.each([
    ['the connection breaks', CUT],
    ['the body ends early', no(400, 'incomplete')],
    ['the server fails', no(500, 'server')],
    ['a 502 with a page of HTML', no(502)],
  ])('%s: the upload stopped, and trying again sends to the same id', async (_, answer) => {
    const { queue, deps, puts } = start();
    await tick();
    puts[0]!.onSent(500);
    puts[0]!.answer(answer);
    await tick();
    expect(only(queue)).toMatchObject({ state: 'stopped', problem: 'The upload stopped.', again: true, sent: 0, id: 'id-1' });
    await tick(60_000);
    expect(puts).toHaveLength(1); // never by itself

    queue.again(only(queue).key);
    await tick();
    expect(only(queue)).toMatchObject({ state: 'sending', problem: null, again: false });
    expect(puts[1]!.id).toBe('id-1');
    expect(deps.register).toHaveBeenCalledTimes(1);
  });

  it('announces once more when the server has forgotten the id, and only once', async () => {
    const { queue, deps, puts } = start();
    await tick();
    puts[0]!.answer(CUT);
    await tick();
    deps.ask.mockReturnValueOnce(said(no(404, 'not_found')));
    queue.again(only(queue).key);
    await tick();
    expect(deps.register).toHaveBeenCalledTimes(2);
    expect(puts[1]!.id).toBe('id-2');
    puts[1]!.answer(no(404, 'not_found'));
    await tick();
    expect(only(queue)).toMatchObject({ state: 'stopped', again: true });
    expect(deps.register).toHaveBeenCalledTimes(2);
  });

  it('stops the same way when the announcement gets no answer, or one without an id', async () => {
    for (const answer of [CUT, no(502), ok(null)]) {
      const { queue, puts } = start(1, { register: async () => answer });
      await tick();
      expect(only(queue)).toMatchObject({ state: 'stopped', problem: 'The upload stopped.', again: true, id: null });
      expect(puts).toHaveLength(0);
    }
  });

  it('takes a call that throws like a broken connection', async () => {
    const gone = () => { throw new Error('gone'); };
    const first = start(1, { send: gone });
    const second = start(1, { register: async () => gone() });
    await tick();
    for (const { queue } of [first, second]) expect(only(queue)).toMatchObject({ state: 'stopped', problem: 'The upload stopped.', again: true });
  });

  it('a file the browser can no longer read fails each time it is tried, without a loop, and can be cancelled', async () => {
    const { queue, deps } = start(1, { send: vi.fn(() => ({ done: Promise.resolve(CUT), abort: () => {} })) });
    await tick(60_000);
    queue.again(only(queue).key);
    await tick(60_000);
    expect(deps.send).toHaveBeenCalledTimes(2);
    queue.cancel(only(queue).key);
    expect(queue.items()).toEqual([]);
  });

  it.each([
    [429, 'daily_limit', "That's as much as one person can add in a day. Try again tomorrow.", false],
    [403, 'uploads_off', 'Uploading is turned off for this account.', false],
    [413, 'too_large', 'This file is over 500 MB.', false],
    [413, 'error', 'This file is over 500 MB.', false],
    [400, 'bad_type', "This isn't a PDF, PowerPoint or Word file.", false],
    [503, 'full', "The gallery can't take more files right now. Try again later.", true],
    [401, 'unauthorized', "You're signed out. Sign in from another tab, then try again.", true],
    [403, 'ucsd_only', 'Your UCSD account now opens the gallery for another TritonPlan account. Confirm this one from another tab, then try again.', true],
    [429, 'rate_limited', 'Too many requests from this network. Try again in 2 minutes.', true],
    [409, 'unknown_course', 'Something went wrong. Please try again.', false],
  ] as const)('%i %s: says so, and the files behind it go on', async (status, error, problem, again) => {
    const refusal = no(status, error, error === 'rate_limited' ? 90 : undefined);
    for (const at of ['register', 'send'] as const) {
      const f = fakes();
      if (at === 'register') f.deps.register.mockResolvedValueOnce(refusal);
      const queue = createUploadQueue(f.deps);
      made.push(queue);
      queue.add(files(4));
      await tick();
      if (at === 'send') { f.puts[0]!.answer(refusal); await tick(); }
      expect(only(queue)).toMatchObject({ state: 'stopped', problem, again });
      expect(f.deps.register).toHaveBeenCalledTimes(4);
      expect(states(queue)).toEqual(['stopped', 'sending', 'sending', 'sending']);
      const calls = f.deps.send.mock.calls.length;
      queue.again(only(queue).key);
      await tick();
      expect(only(queue).state).toBe(again ? 'waiting' : 'stopped'); // the other three have the turns
      expect(f.deps.send.mock.calls.length).toBe(calls);
    }
  });
});

describe('a line that breaks every time', () => {
  /** Every whole file that is sent is lost on the way. */
  async function broken(answers: ApiResult[] = [], file = aFile()) {
    let answer = FREE;
    const send = vi.fn<QueueDeps['send']>(() => said(CUT));
    const ask = vi.fn<QueueDeps['ask']>(() => {
      answer = answers.shift() ?? answer;
      return said(answer);
    });
    const f = fakes({ send, ask });
    const queue = createUploadQueue(f.deps);
    made.push(queue);
    queue.add([{ placement, newCourse: false, file }]);
    await tick();
    return { queue, send, ask, deps: f.deps };
  }

  it('stops at once when nothing is against the file, and Try again asks first and sends once', async () => {
    const { queue, send, ask } = await broken();
    expect(only(queue)).toMatchObject({ state: 'stopped', problem: 'The upload stopped.', again: true });
    await tick(60_000);
    expect([send.mock.calls.length, ask.mock.calls.length]).toEqual([1, 1]);
    queue.again(only(queue).key);
    await tick(60_000);
    expect([send.mock.calls.length, ask.mock.calls.length]).toEqual([2, 3]);
    expect(ask.mock.invocationCallOrder[1]).toBeLessThan(send.mock.invocationCallOrder[1]!);
    expect(only(queue).state).toBe('stopped');
  });

  it.each(['already_uploading', 'too_many_open'])('%s: only asks while it waits, and sends the whole file once more at most', async (error) => {
    const held = no(error === 'too_many_open' ? 429 : 409, error);
    const answers = [held];
    const { queue, send, ask } = await broken(answers);
    await tick(60_000);
    expect(only(queue)).toMatchObject({ state: 'waiting', problem: null });
    expect([send.mock.calls.length, ask.mock.calls.length]).toEqual([1, 7]);
    answers.push(FREE, held); // free; then, the file sent and lost, held again
    await tick(10_000);
    expect(only(queue)).toMatchObject({ state: 'stopped', problem: 'The upload stopped.', again: true });
    await tick(600_000);
    expect(send).toHaveBeenCalledTimes(2);
    expect(ask).toHaveBeenCalledTimes(9);
    answers.push(FREE);
    queue.again(only(queue).key);
    await tick(600_000);
    expect(send).toHaveBeenCalledTimes(3); // the new press has its own
  });

  it('goes on reading "waiting" while it only asks', async () => {
    const { queue } = await broken([BUSY]);
    const told: string[] = [];
    queue.subscribe(() => told.push(...states(queue)));
    await tick(30_000);
    expect(told).not.toContain('sending');
    expect(only(queue).state).toBe('waiting');
  });

  it('does not send a third time however the server answers the second', async () => {
    const f = fakes();
    f.deps.send.mockImplementation(() => said(no(429, 'too_many_open')));
    const queue = createUploadQueue(f.deps);
    made.push(queue);
    queue.add(files(1));
    await tick(600_000);
    expect(f.deps.send).toHaveBeenCalledTimes(2);
    expect(only(queue)).toMatchObject({ state: 'stopped', again: true });
  });

  it('stops when the question gets no answer either', async () => {
    const { queue, send, ask } = await broken([CUT]);
    await tick(60_000);
    expect([send.mock.calls.length, ask.mock.calls.length]).toEqual([1, 1]);
    expect(only(queue).problem).toBe('The upload stopped.');
  });

  it('stops when the line goes while it waits', async () => {
    const { queue, send, ask } = await broken([BUSY, CUT]);
    await tick(60_000);
    expect([send.mock.calls.length, ask.mock.calls.length]).toEqual([1, 2]);
    expect(only(queue)).toMatchObject({ state: 'stopped', problem: 'The upload stopped.', again: true });
  });

  it.each([
    [413, 'too_large', 'This file is over 500 MB.', false],
    [400, 'bad_type', "This isn't a PDF, PowerPoint or Word file.", false],
    [403, 'uploads_off', 'Uploading is turned off for this account.', false],
    [429, 'daily_limit', "That's as much as one person can add in a day. Try again tomorrow.", false],
    [503, 'full', "The gallery can't take more files right now. Try again later.", true],
  ] as const)('%i %s from the question says so', async (status, error, problem, again) => {
    const { queue, send } = await broken([no(status, error)]);
    await tick(60_000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(only(queue)).toMatchObject({ state: 'stopped', problem, again });
  });

  it('takes a file that is whole in the question, once', async () => {
    const { queue, send, deps } = await broken([ok({ status: 'working' })], aFile('a.pdf', 1000));
    await tick(60_000);
    expect(queue.items()).toEqual([]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(deps.onTaken).toHaveBeenCalledTimes(1);
  });
});

describe('labels the server will not have', () => {
  it.each([
    [409, 'unknown_course'], [400, 'bad_course'], [400, 'bad_quarter'], [400, 'bad_instructor'],
    [400, 'title_required'], [400, 'bad_title'], [400, 'invalid_request'],
  ])('%i %s: nothing to try again, and nothing to hold up leaving', async (status, error) => {
    const { queue } = start(1, { register: async () => no(status, error) });
    await tick();
    expect(only(queue)).toMatchObject({ state: 'stopped', problem: 'Something went wrong. Please try again.', again: false });
    expect([queue.busy(), leaving()]).toEqual([false, false]);
  });
});

describe('a server that does not answer', () => {
  it('is given up on after 30 seconds when announcing, and an id that comes later is dropped', async () => {
    let answer!: (r: ApiResult) => void;
    const { queue, deps, puts } = start(1, { register: () => new Promise((resolve) => { answer = resolve; }) });
    await tick(29_999);
    expect(only(queue).state).toBe('sending');
    await tick(1);
    expect(only(queue)).toMatchObject({ state: 'stopped', problem: 'The upload stopped.', again: true, id: null });
    answer(ok({ id: 'late' }));
    await tick();
    expect(deps.drop).toHaveBeenCalledExactlyOnceWith('late');
    expect(puts).toHaveLength(0);
  });

  it('is given up on when dropping: the answer that comes later changes nothing', async () => {
    let answer!: (r: ApiResult) => void;
    const { queue, deps } = start(1, { drop: () => new Promise((resolve) => { answer = resolve; }) });
    await tick();
    queue.cancel(only(queue).key);
    await tick(30_000);
    answer(no(409, 'already_uploaded'));
    await tick();
    expect(deps.onTaken).not.toHaveBeenCalled();
  });
});

describe('a subscriber that calls back', () => {
  /** Does `act` the first time the queue is told to look like this. */
  function when(queue: UploadQueue, state: string, act: () => void) {
    let done = false;
    queue.subscribe(() => {
      if (done || queue.items()[0]?.state !== state) return;
      done = true;
      act();
    });
  }

  it.each(['cancel', 'close'] as const)('%s on "waiting" leaves no timer, and nothing is told later', async (how) => {
    const { queue, puts } = start();
    await tick();
    when(queue, 'waiting', () => (how === 'cancel' ? queue.cancel(only(queue).key) : queue.close()));
    const heard = vi.fn();
    queue.subscribe(heard);
    puts[0]!.answer(no(429, 'too_many_open'));
    await tick();
    expect(queue.items()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
    heard.mockClear();
    await tick(60_000);
    expect(heard).not.toHaveBeenCalled();
  });

  it('add while told is sent once, in its turn', async () => {
    const f = fakes();
    const queue = createUploadQueue(f.deps);
    made.push(queue);
    when(queue, 'waiting', () => queue.add(files(3)));
    queue.add(files(1));
    await tick();
    expect(f.deps.register).toHaveBeenCalledTimes(3);
    expect(states(queue)).toEqual(['sending', 'sending', 'sending', 'waiting']);
  });

  it('cancel on "sending" asks the server for nothing', async () => {
    const f = fakes();
    const queue = createUploadQueue(f.deps);
    made.push(queue);
    when(queue, 'sending', () => queue.cancel(only(queue).key));
    queue.add(files(1));
    await tick();
    expect(queue.items()).toEqual([]);
    expect(f.deps.register).not.toHaveBeenCalled();
  });
});

describe('pressed twice, or cancelled while waiting', () => {
  it('again twice tries once', async () => {
    const { queue, deps, puts } = start();
    await tick();
    puts[0]!.answer(CUT);
    await tick();
    queue.again(only(queue).key);
    queue.again(only(queue).key);
    await tick();
    expect(deps.ask).toHaveBeenCalledTimes(2); // after the break, and before this try
    expect(puts).toHaveLength(2);
  });

  it('gives the turn of one cancelled during its wait to the next', async () => {
    const { queue, puts } = start(4);
    await tick();
    puts[0]!.answer(no(429, 'too_many_open'));
    await tick();
    queue.cancel(only(queue).key);
    await tick();
    expect(puts.map((p) => p.id)).toEqual(['id-1', 'id-2', 'id-3', 'id-4']);
  });
});

describe('cancel', () => {
  it('of one that waits asks for nothing', async () => {
    const { queue, deps } = start(4);
    await tick();
    queue.cancel(queue.items()[3]!.key);
    await tick();
    expect(queue.items()).toHaveLength(3);
    expect(deps.drop).not.toHaveBeenCalled();
    expect(deps.register).toHaveBeenCalledTimes(3);
  });

  it('of one on its way aborts it, drops it on the server and gives the turn to the next', async () => {
    const { queue, deps, puts } = start(4);
    await tick();
    queue.cancel(only(queue).key);
    await tick();
    expect(puts[0]!.abort).toHaveBeenCalled();
    expect(deps.drop).toHaveBeenCalledExactlyOnceWith('id-1');
    expect(queue.items()).toHaveLength(3);
    expect(puts).toHaveLength(4);
    expect(deps.onTaken).not.toHaveBeenCalled();
  });

  it('of one that is being announced drops it as soon as it has an id', async () => {
    const { queue, deps, puts } = start();
    queue.cancel(only(queue).key);
    expect(queue.items()).toEqual([]);
    await tick();
    expect(deps.drop).toHaveBeenCalledExactlyOnceWith('id-1');
    expect(puts).toHaveLength(0);
  });

  it('of one that waits to be tried again drops it, and it is not tried', async () => {
    const { queue, deps, puts } = start();
    await tick();
    puts[0]!.answer(no(429, 'too_many_open'));
    await tick();
    queue.cancel(only(queue).key);
    await tick(20_000);
    expect(puts).toHaveLength(1);
    expect(deps.drop).toHaveBeenCalledExactlyOnceWith('id-1');
  });

  it('of a stopped one with an id drops it', async () => {
    const { queue, deps, puts } = start();
    await tick();
    puts[0]!.answer(CUT);
    await tick();
    queue.cancel(only(queue).key);
    await tick();
    expect(queue.items()).toEqual([]);
    expect(deps.drop).toHaveBeenCalledExactlyOnceWith('id-1');
  });

  it('that came too late, as the server has the whole file, says that it was taken', async () => {
    const { queue, deps } = start(1, { drop: async () => no(409, 'already_uploaded') });
    await tick();
    queue.cancel(only(queue).key);
    await tick();
    expect(deps.onTaken).toHaveBeenCalledTimes(1);
  });
});

describe('leaving the page', () => {
  it('is held up exactly while something is still to be sent', async () => {
    const f = fakes();
    const queue = createUploadQueue(f.deps);
    made.push(queue);
    expect([queue.busy(), leaving()]).toEqual([false, false]);
    queue.add(files(1));
    expect([queue.busy(), leaving()]).toEqual([true, true]);
    await tick();
    f.puts[0]!.answer(CUT);
    await tick();
    expect([queue.busy(), leaving()]).toEqual([true, true]); // it can be tried again, and the list would be lost
    queue.again(only(queue).key);
    await tick();
    f.puts[1]!.answer(ok());
    await tick();
    expect([queue.busy(), leaving()]).toEqual([false, false]);
  });

  it('is not held up by what can never be sent', async () => {
    const { queue } = start(1, { register: async () => no(429, 'daily_limit') });
    await tick();
    expect([queue.busy(), leaving()]).toEqual([false, false]);
  });

  it('close lets go of everything', async () => {
    const { queue, deps, puts } = start(5);
    await tick();
    puts[1]!.answer(no(429, 'too_many_open'));
    await tick();
    const heard = vi.fn();
    queue.subscribe(heard);
    queue.close();
    expect([queue.busy(), leaving(), queue.items()]).toEqual([false, false, []]);
    expect(puts[0]!.abort).toHaveBeenCalled();
    expect(puts[2]!.abort).toHaveBeenCalled();
    queue.add(files(1));
    await tick(20_000);
    expect(queue.items()).toEqual([]);
    expect(puts).toHaveLength(3);
    expect(deps.register).toHaveBeenCalledTimes(3);
    expect(deps.drop).not.toHaveBeenCalled(); // the session is somebody else's by now
    expect(deps.onTaken).not.toHaveBeenCalled();
  });
});

describe('over the wire', () => {
  class FakeXhr {
    static last: FakeXhr;
    upload: { onprogress?: (e: { loaded: number }) => void } = {};
    onload?: () => void;
    onerror?: () => void;
    onabort?: () => void;
    status = 0;
    responseText = '';
    headers: Record<string, string> = {};
    method = '';
    url = '';
    body: unknown;
    constructor() { FakeXhr.last = this; }
    open(method: string, url: string) { this.method = method; this.url = url; }
    setRequestHeader(name: string, value: string) { this.headers[name] = value; }
    send(body: unknown) { this.body = body; }
    abort() { this.onabort?.(); }
    answer(status: number, text: string) { this.status = status; this.responseText = text; this.onload?.(); }
  }

  async function wire(file = aFile()) {
    const fetch = vi.fn(async (_path: string, init: RequestInit) =>
      new Response(init.method === 'POST' ? '{"id":"abc"}' : '{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const queue = createUploadQueue();
    made.push(queue);
    queue.add([{ placement, newCourse: false, file }]);
    await tick();
    return { queue, fetch, file, xhr: FakeXhr.last };
  }

  it('announces as JSON and sends the file as bytes, with its progress', async () => {
    const { queue, fetch, file, xhr } = await wire();
    expect(fetch.mock.calls[0]![0]).toBe('/api/gallery/uploads');
    expect(JSON.parse(fetch.mock.calls[0]![1].body as string)).toEqual({ ...placement, fileName: 'lec1.pdf', bytes: MB });
    expect([xhr.method, xhr.url]).toEqual(['PUT', '/api/gallery/uploads/abc/file']);
    expect(xhr.headers).toEqual({ 'Content-Type': 'application/octet-stream' });
    expect(xhr.body).toBe(file);
    xhr.upload.onprogress!({ loaded: 1234 });
    expect(only(queue).sent).toBe(1234);
    xhr.answer(200, '{"status":"working"}');
    await tick();
    expect(queue.items()).toEqual([]);
  });

  it.each([
    [429, '{"error":"rate_limited","retryAfter":30}', 'Too many requests from this network. Try again in 1 minute.'],
    [413, '<html>too big</html>', 'This file is over 500 MB.'],
    [502, '<html>bad gateway</html>', 'The upload stopped.'],
  ])('reads a %i', async (status, text, problem) => {
    const { queue, xhr } = await wire();
    xhr.answer(status, text);
    await tick();
    expect(only(queue).problem).toBe(problem);
  });

  // A browser that is still sending does not get to see a refusal: it reports a broken connection.
  async function broken(size = 5000) {
    const w = await wire(new File([new Uint8Array(size)], 'lec1.pdf'));
    w.xhr.onerror!();
    await tick();
    return { ...w, asked: FakeXhr.last };
  }

  it('after a broken connection sends the first 1024 bytes to the same id, to hear what the server says', async () => {
    const { queue, xhr, asked } = await broken();
    expect(asked).not.toBe(xhr);
    expect([asked.method, asked.url]).toEqual(['PUT', '/api/gallery/uploads/abc/file']);
    expect(asked.headers).toEqual({ 'Content-Type': 'application/octet-stream' });
    expect((asked.body as Blob).size).toBe(1024);
    asked.answer(400, '{"error":"incomplete"}'); // nothing against it: it was the connection
    await tick();
    expect(only(queue)).toMatchObject({ state: 'stopped', problem: 'The upload stopped.', again: true });
  });

  it.each([
    [401, 'unauthorized', 'stopped', "You're signed out. Sign in from another tab, then try again."],
    [400, 'bad_type', 'stopped', "This isn't a PDF, PowerPoint or Word file."],
    [429, 'too_many_open', 'waiting', null],
  ])('and takes a %i %s from that', async (status, error, state, problem) => {
    const { queue, asked } = await broken();
    asked.answer(status, JSON.stringify({ error }));
    await tick();
    expect(only(queue)).toMatchObject({ state, problem });
  });

  it('counts it as taken when the server has had it all along', async () => {
    const { queue, asked } = await broken();
    asked.answer(409, '{"error":"already_uploaded"}');
    await tick();
    expect(queue.items()).toEqual([]);
  });

  it('stays stopped when that does not get through either', async () => {
    const { queue, asked } = await broken();
    asked.onerror!();
    await tick();
    expect(FakeXhr.last).toBe(asked);
    expect(only(queue).problem).toBe('The upload stopped.');
  });

  it('cancel calls the question off too', async () => {
    const { queue, asked } = await broken();
    const abort = vi.spyOn(asked, 'abort');
    queue.cancel(only(queue).key);
    await tick();
    expect(abort).toHaveBeenCalled();
    expect(FakeXhr.last).toBe(asked);
  });

  it('a connection error stops it, and cancel aborts and deletes', async () => {
    const { queue, fetch, xhr } = await wire();
    xhr.onerror!();
    await tick();
    FakeXhr.last.answer(400, '{"error":"incomplete"}');
    await tick();
    expect(only(queue).problem).toBe('The upload stopped.');
    queue.again(only(queue).key);
    await tick();
    const abort = vi.spyOn(FakeXhr.last, 'abort');
    queue.cancel(only(queue).key);
    await tick();
    expect(abort).toHaveBeenCalled();
    const [path, init] = fetch.mock.calls[1]!;
    expect([path, init.method, init.body]).toEqual(['/api/gallery/uploads/abc', 'DELETE', '{}']);
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
  });
});
