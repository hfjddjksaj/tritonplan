import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOwnUploads, type OwnUpload, type OwnUploads } from './own-uploads';

const forgotten = vi.hoisted(() => vi.fn());
vi.mock('./answers', async (importOriginal) => ({ ...(await importOriginal<typeof import('./answers')>()), forget: forgotten }));

const row = (id: string, status: OwnUpload['status'], more: Partial<OwnUpload> = {}): OwnUpload => ({
  id, course: 'MATH 20D', quarter: 'WI27', kind: 'slides', title: `Lecture ${id}`, instructors: ['Dana Whitfield'], format: 'pdf', status, ...more,
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

let list: OwnUpload[];
/** Instead of the list. */
let instead: (() => Response | Promise<Response>) | null;
let asked: number;
let own: OwnUploads;
let told: number;
let leave: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  list = [];
  instead = null;
  asked = told = 0;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    expect(url).toBe('/api/gallery/uploads');
    asked += 1;
    return instead ? instead() : json(200, { uploads: list });
  }));
  own = createOwnUploads();
  leave = own.subscribe(() => { told += 1; });
});
afterEach(() => {
  own.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  forgotten.mockReset();
});

const after = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);
/** How often it is asked for in so many seconds. */
async function askedIn(seconds: number): Promise<number> {
  const before = asked;
  await after(seconds);
  return asked - before;
}
function tabIs(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('the list', () => {
  it('is asked for when somebody wants it, and not before', async () => {
    expect(await askedIn(60)).toBe(0);
    expect([own.rows(), own.failed(), own.thanks()]).toEqual([null, null, null]);
    list = [row('1', 'done'), row('2', 'question')];
    await own.refresh();
    expect(own.rows()).toEqual(list);
    expect(own.rows()).toBe(own.rows());
    expect(told).toBe(1);
    expect(await askedIn(600)).toBe(0); // nothing in it is under way
  });

  it('is the one from after the call, also if another is on its way, and that is one more request however many ask', async () => {
    let answer!: (r: Response) => void;
    instead = () => new Promise((r) => { answer = r; });
    const first = own.refresh();
    const second = own.refresh();
    const third = own.refresh();
    instead = null;
    list = [row('1', 'working')];
    answer(json(200, { uploads: [] }));
    await first;
    expect(own.rows()).toEqual([]);
    await Promise.all([second, third]);
    expect(own.rows()).toEqual(list);
    expect(asked).toBe(2);
  });

  it('an answer without one is an empty list', async () => {
    for (const body of [{}, null, { uploads: 'none' }]) {
      instead = () => json(200, body);
      await own.refresh();
      expect(own.rows()).toEqual([]);
    }
  });

  it('says why it could not be had, once; the last one stays', async () => {
    instead = () => json(500, { error: 'server' });
    await own.refresh();
    expect(own.failed()).toMatchObject({ status: 500 });
    expect(own.rows()).toBeNull();
    const same = own.failed();
    await own.refresh();
    expect(own.failed()).toBe(same);
    expect(await askedIn(60)).toBe(0); // there is a button for that
    instead = null;
    list = [row('1', 'done')];
    await own.refresh();
    expect(own.failed()).toBeNull();

    instead = () => { throw new TypeError('Failed to fetch'); };
    await own.refresh();
    expect(own.rows()).toEqual(list);
    expect(own.failed()).toMatchObject({ status: 0 });
    expect(await askedIn(60)).toBe(0); // nothing in it was under way
    instead = null;
    await own.refresh();
    expect(own.failed()).toBeNull();
  });

  it('is asked for on without an answer while something in the last one is under way', async () => {
    list = [row('1', 'working')];
    await own.refresh();
    instead = () => json(500, { error: 'server' });
    expect(await askedIn(60)).toBe(4);
    instead = null;
    list = [row('1', 'done')];
    await after(15);
    expect(own.rows()).toEqual(list);
    expect(await askedIn(60)).toBe(0);
  });

  it('after too many requests waits as long as it is told, also when one comes back to the tab', async () => {
    const tooMany = (retryAfter?: number) => () => json(429, { error: 'rate_limited', retryAfter });
    instead = tooMany(40);
    await own.refresh();
    expect(await askedIn(39)).toBe(0);
    list = [row('1', 'working')];
    instead = null;
    expect(await askedIn(1)).toBe(1);
    expect(own.rows()).toEqual(list);

    instead = tooMany(100);
    expect(await askedIn(15)).toBe(1);
    await after(30);
    tabIs('hidden');
    await after(20);
    tabIs('visible');
    expect(await askedIn(49)).toBe(0);
    instead = tooMany(3); // no sooner than it would have been
    expect(await askedIn(1)).toBe(1);
    expect(await askedIn(14)).toBe(0);
    instead = tooMany();
    expect(await askedIn(1)).toBe(1);
    instead = null;
    expect(await askedIn(15)).toBe(1);
    instead = tooMany(100);
    await own.refresh();
    instead = null;
    await own.refresh(); // somebody has asked for it
    expect(await askedIn(15)).toBe(1);
  });

  it.each([401, 403])('after a %d nobody asks on: it is up to the account now', async (status) => {
    list = [row('1', 'working')];
    await own.refresh();
    instead = () => json(status, { error: 'no' });
    expect(await askedIn(60)).toBe(1);
    expect(own.failed()).toMatchObject({ status });
    expect(own.rows()).toEqual(list);
    instead = null;
    await own.refresh();
    expect(await askedIn(15)).toBe(1);
  });
});

describe('while something is under way', () => {
  it('asks every 15 s, and no more once nothing is', async () => {
    list = [row('1', 'working'), row('2', 'done')];
    await own.refresh();
    expect(await askedIn(14)).toBe(0);
    expect(await askedIn(1)).toBe(1);
    expect(await askedIn(60)).toBe(4);
    list = [row('1', 'review'), row('2', 'done')];
    expect(await askedIn(15)).toBe(1);
    expect(await askedIn(60)).toBe(0);
  });

  it('every 5 s in the two minutes after something was sent', async () => {
    list = [row('1', 'working')];
    await own.refresh();
    list = [row('2', 'working'), row('1', 'working')];
    await own.refresh();
    expect(await askedIn(119)).toBe(23);
    await after(6);
    expect(await askedIn(60)).toBe(4);
    // And after a question of the server has been answered.
    list = [row('2', 'question'), row('1', 'working')];
    await after(15);
    list = [row('2', 'working'), row('1', 'working')];
    await own.refresh();
    expect(await askedIn(15)).toBe(3);
  });

  it('every 5 s after something was sent also if there has been no list before', async () => {
    instead = () => json(500, { error: 'server' });
    await own.refresh();
    expect(await askedIn(60)).toBe(0);
    instead = null;
    list = [row('1', 'working')];
    await own.refresh(true);
    expect(await askedIn(119)).toBe(23);
    await after(6);
    expect(await askedIn(60)).toBe(4);
  });

  it('what was sent is under way until a list has it, however many fail', async () => {
    list = [row('1', 'done')];
    await own.refresh();
    let answer!: (r: Response) => void;
    instead = () => new Promise((r) => { answer = r; });
    void own.refresh();
    void own.refresh(true); // the one on its way was read before
    instead = () => json(500, { error: 'server' });
    answer(json(200, { uploads: list }));
    await after(0);
    expect(own.failed()).toMatchObject({ status: 500 });
    expect(await askedIn(60)).toBe(12);
    instead = null;
    list = [row('2', 'question'), row('1', 'done')];
    await after(5);
    expect(await askedIn(60)).toBe(0);
  });

  it('not while the tab is hidden, and at once when it is back', async () => {
    list = [row('1', 'working')];
    await own.refresh();
    tabIs('hidden');
    expect(await askedIn(300)).toBe(0);
    const before = asked;
    tabIs('visible');
    await after(0);
    expect(asked - before).toBe(1);
    expect(await askedIn(15)).toBe(1);
  });

  it('a list nobody has asked for is not asked for by coming back to the tab', async () => {
    tabIs('hidden');
    tabIs('visible');
    expect(await askedIn(60)).toBe(0);
  });

  it('not when nobody is there to see it', async () => {
    list = [row('1', 'working')];
    await own.refresh();
    leave();
    expect(await askedIn(60)).toBe(0);
    leave = own.subscribe(() => {});
    expect(await askedIn(15)).toBe(1);
  });
});

describe('a file that comes into the gallery', () => {
  it('is thanked for if one was there to see it; those that were in it from the start are not', async () => {
    list = [row('2', 'working', { kind: 'slides' }), row('1', 'done')];
    await own.refresh();
    expect(own.thanks()).toBeNull();
    list = [row('2', 'done'), row('1', 'done')];
    await after(15);
    expect(own.thanks()).toBe('Thanks! The MATH 20D slides for 2027 Winter are in the gallery.');
    list = [row('3', 'working', { kind: 'syllabus', title: null }), ...list];
    await own.refresh();
    expect(own.thanks()).toBe('Thanks! The MATH 20D slides for 2027 Winter are in the gallery.');
    list = [row('3', 'done', { kind: 'syllabus', title: null }), row('2', 'done'), row('1', 'done')];
    await after(5);
    expect(own.thanks()).toBe('Thanks! The MATH 20D syllabus for 2027 Winter is in the gallery.');
  });

  it('three at once are one line', async () => {
    list = [row('3', 'working'), row('2', 'working'), row('1', 'working')];
    await own.refresh();
    list = list.map((r) => ({ ...r, status: 'done' }));
    await after(15);
    expect(own.thanks()).toBe('Thanks! The MATH 20D slides for 2027 Winter are in the gallery.');
  });

  it('is not thanked for any more once it is gone again', async () => {
    list = [row('1', 'working')];
    await own.refresh();
    list = [row('1', 'done')];
    await own.refresh();
    list = [row('1', 'removed')];
    await own.refresh();
    expect(own.thanks()).toBeNull();
  });

  it('makes the courses old before anybody can press View, and only then', async () => {
    let known: number | null = null;
    own.subscribe(() => { known = forgotten.mock.calls.length; });
    list = [row('2', 'working'), row('1', 'review')];
    await own.refresh();
    expect(forgotten).not.toHaveBeenCalled();
    list = [row('2', 'done'), row('1', 'review')];
    await own.refresh();
    expect(forgotten.mock.calls).toEqual([['/courses']]);
    expect(known).toBe(1);
    await own.refresh();
    expect(forgotten).toHaveBeenCalledTimes(1);
  });

  it('one that has got there before the list was first looked at does so too', async () => {
    list = [row('1', 'done')];
    await own.refresh();
    expect(forgotten.mock.calls).toEqual([['/courses']]);
  });
});

it('closed, nothing is left of it and nothing is asked any more', async () => {
  list = [row('1', 'working')];
  await own.refresh();
  list = [row('1', 'done')];
  await own.refresh();
  list = [row('1', 'working')];
  const late = own.refresh();
  told = 0;
  own.close();
  expect(told).toBe(1);
  await late;
  expect([own.rows(), own.failed(), own.thanks()]).toEqual([null, null, null]);
  await own.refresh();
  tabIs('visible');
  expect(await askedIn(60)).toBe(0);
  expect(own.rows()).toBeNull();
});
