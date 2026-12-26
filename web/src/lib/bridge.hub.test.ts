import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BRIDGE_SOURCE,
  DEFERRED_ADDS_KEY,
  PENDING_ADDS_KEY,
  deferPlanAdds,
  installBridgeHub,
  installBridgeListener,
  installApptTimesListener,
  postForgetCourses,
  resetBridgeHubForTests,
  subscribeBridge,
  undeferPlanAdds,
} from './bridge';
import { makeCourse } from './fixtures';

const APPT = {
  academicYear: '2026',
  academicSession: '2',
  yearText: '2026/2027',
  sessionText: 'Fall Quarter',
  capturedAt: '2026-07-25T12:00:00Z',
  windows: [],
};

const planAdd = (id: string) => ({
  source: BRIDGE_SOURCE,
  type: 'plan-add',
  version: 1,
  payload: { course: makeCourse(id), selectedOptionId: `${id}-opt` },
});
const apptMsg = { source: BRIDGE_SOURCE, type: 'appt-times', version: 1, payload: [APPT] };
const bookedMsg = { source: BRIDGE_SOURCE, type: 'booked', version: 1, payload: [], captured: false };
const coursesMsg = (...ids: string[]) => ({ source: BRIDGE_SOURCE, type: 'courses', version: 1, payload: ids.map((id) => makeCourse(id)) });
const idOf = (d: unknown) => (d as { payload: { course: { id: string } } }).payload.course.id;

/** Synchronous stand-in for postMessage: source === window, origin === location.origin. */
function post(data: unknown, init: Partial<MessageEventInit> = {}) {
  window.dispatchEvent(
    new MessageEvent('message', { data, source: window, origin: window.location.origin, ...init }),
  );
}

beforeEach(() => {
  resetBridgeHubForTests();
  sessionStorage.clear();
  localStorage.removeItem(DEFERRED_ADDS_KEY);
});
afterEach(() => {
  vi.restoreAllMocks();
  resetBridgeHubForTests();
  sessionStorage.clear();
  localStorage.removeItem(DEFERRED_ADDS_KEY);
});

const deferredIds = () => (JSON.parse(localStorage.getItem(DEFERRED_ADDS_KEY) ?? '[]') as unknown[]).map(idOf);

describe('bridge hub', () => {
  it('a plan-add posted before anyone listens is delivered when usePlan subscribes', () => {
    installBridgeHub();
    post(planAdd('A'));
    const onPlanAdd = vi.fn();
    const off = installBridgeListener({ onCourses: vi.fn(), onPlanAdd });
    expect(onPlanAdd).toHaveBeenCalledTimes(1);
    expect(onPlanAdd.mock.calls[0][0].id).toBe('A');
    off();
  });

  it('appt-times waits for its own listener and is not swallowed by the plan listener', () => {
    installBridgeHub();
    post(apptMsg);
    const onPlanAdd = vi.fn();
    const offPlan = installBridgeListener({ onCourses: vi.fn(), onPlanAdd });
    expect(onPlanAdd).not.toHaveBeenCalled();
    const onAppt = vi.fn();
    const offAppt = installApptTimesListener(onAppt);
    expect(onAppt).toHaveBeenCalledTimes(1);
    expect(onAppt.mock.calls[0][0]).toEqual([APPT]);
    offPlan();
    offAppt();
  });

  it('after subscribing, live messages arrive exactly once', () => {
    installBridgeHub();
    installBridgeHub(); // idempotent: still one listener
    const handler = vi.fn();
    const off = subscribeBridge(['plan-add'], handler);
    post(planAdd('A'));
    expect(handler).toHaveBeenCalledTimes(1);
    off();
    post(planAdd('B'));
    expect(handler).toHaveBeenCalledTimes(1);
    // B queued for the next subscriber, delivered once.
    const second = vi.fn();
    subscribeBridge(['plan-add'], second)();
    expect(second).toHaveBeenCalledTimes(1);
    const third = vi.fn();
    subscribeBridge(['plan-add'], third);
    expect(third).not.toHaveBeenCalled();
  });

  it('replays queued messages in arrival order', () => {
    installBridgeHub();
    post(planAdd('A'));
    post(planAdd('B'));
    const seen: string[] = [];
    subscribeBridge(['plan-add'], (d) => seen.push(idOf(d)));
    expect(seen).toEqual(['A', 'B']);
  });

  it('StrictMode subscribe/unsubscribe/subscribe neither loses nor duplicates', () => {
    installBridgeHub();
    post(planAdd('A'));
    const h = vi.fn();
    subscribeBridge(['plan-add'], h)();
    subscribeBridge(['plan-add'], h);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('a queued plan-add survives a reload (Google sign-in round trip)', () => {
    installBridgeHub();
    post(planAdd('A'));
    expect(sessionStorage.getItem(PENDING_ADDS_KEY)).not.toBeNull();
    resetBridgeHubForTests(); // full-page navigation: memory gone, sessionStorage stays
    installBridgeHub();
    const h = vi.fn();
    subscribeBridge(['plan-add'], h);
    expect(h).toHaveBeenCalledTimes(1);
    expect(idOf(h.mock.calls[0][0])).toBe('A');
    expect(sessionStorage.getItem(PENDING_ADDS_KEY)).toBeNull();
  });

  it('drops invalid restored entries', () => {
    sessionStorage.setItem(PENDING_ADDS_KEY, JSON.stringify([{ type: 'plan-add' }, 5, null]));
    installBridgeHub();
    const h = vi.fn();
    subscribeBridge(['plan-add'], h);
    expect(h).not.toHaveBeenCalled();
    sessionStorage.setItem(PENDING_ADDS_KEY, '{not json');
    resetBridgeHubForTests();
    expect(() => installBridgeHub()).not.toThrow();
  });

  it('messages from another origin or another window are ignored', () => {
    installBridgeHub();
    post(planAdd('A'), { origin: 'https://evil.example' });
    post(planAdd('B'), { source: null });
    post({ ...planAdd('C'), source: 'other' });
    post({ source: BRIDGE_SOURCE, type: 'plan-add', version: 1, payload: {} });
    const h = vi.fn();
    subscribeBridge(['plan-add'], h);
    expect(h).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(PENDING_ADDS_KEY)).toBeNull();
  });

  it('works in memory when sessionStorage throws', () => {
    for (const m of ['setItem', 'getItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, m).mockImplementation(() => {
        throw new Error('blocked');
      });
    }
    installBridgeHub();
    post(planAdd('A'));
    const h = vi.fn();
    subscribeBridge(['plan-add'], h);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('unsubscribing during replay keeps the rest queued for the next subscriber', () => {
    installBridgeHub();
    post(planAdd('A'));
    post(planAdd('B'));
    post(planAdd('C'));
    const first: string[] = [];
    // The handler cannot hold its own unsubscribe before subscribeBridge returns, so a
    // teardown mid-replay (sign-out) is simulated by dropping every subscriber.
    subscribeBridge(['plan-add'], (d) => {
      first.push(idOf(d));
      resetBridgeHubForTests();
    });
    expect(first).toEqual(['A']);
    expect(JSON.parse(sessionStorage.getItem(PENDING_ADDS_KEY) as string)).toHaveLength(2);
    const next: string[] = [];
    subscribeBridge(['plan-add'], (d) => next.push(idOf(d)));
    expect(next).toEqual(['B', 'C']);
    expect(sessionStorage.getItem(PENDING_ADDS_KEY)).toBeNull();
  });

  it('a handler that throws keeps the plan-add queued and mirrored for the next subscriber', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    installBridgeHub();
    post(planAdd('A'));
    const off = subscribeBridge(['plan-add'], () => {
      throw new Error('boom');
    });
    expect(sessionStorage.getItem(PENDING_ADDS_KEY)).not.toBeNull();
    off();
    const h = vi.fn();
    subscribeBridge(['plan-add'], h);
    expect(h).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(PENDING_ADDS_KEY)).toBeNull();
  });

  it('keeps only the latest booked / appt-times snapshot', () => {
    installBridgeHub();
    post(apptMsg);
    post({ ...apptMsg, payload: [{ ...APPT, sessionText: 'Winter Quarter' }] });
    const h = vi.fn();
    subscribeBridge(['appt-times'], h);
    expect(h).toHaveBeenCalledTimes(1);
    expect(h.mock.calls[0][0].payload[0].sessionText).toBe('Winter Quarter');
  });

  it('keeps only the latest courses push: each one is the whole captured pool', () => {
    installBridgeHub();
    const courses = (...ids: string[]) => ({ source: BRIDGE_SOURCE, type: 'courses', version: 1, payload: ids.map((id) => makeCourse(id)) });
    post(courses('a'));
    post(courses('a', 'b'));
    post(planAdd('A'));
    const seen: unknown[] = [];
    const off = installBridgeListener({ onCourses: (c) => seen.push(c.map((x) => x.id)), onPlanAdd: vi.fn() });
    expect(seen).toEqual([['a', 'b']]);
    off();
  });

  it('a planner that mounts again still hears the latest courses, booked and appt-times', () => {
    // The tab came back and the planner remounted on newer server state: the extension does not
    // push again until the next page load, so the new planner must hear what the old one heard.
    installBridgeHub();
    const kinds = ['courses', 'booked', 'appt-times'] as const;
    const first = vi.fn();
    const off = subscribeBridge([...kinds], first);
    post(coursesMsg('a'));
    post(bookedMsg);
    post(apptMsg);
    expect(first).toHaveBeenCalledTimes(3);
    off();
    const second = vi.fn();
    subscribeBridge([...kinds], second);
    expect(second.mock.calls.map((c) => (c[0] as { type: string }).type)).toEqual([...kinds]);
  });

  it('courses the planner forgot are not handed to a planner that mounts later', () => {
    installBridgeHub();
    const off = subscribeBridge(['courses'], vi.fn());
    post(coursesMsg('a', 'b'));
    off();
    postForgetCourses(['a']);
    const seen: string[][] = [];
    installBridgeListener({ onCourses: (c) => seen.push(c.map((x) => x.id)), onPlanAdd: vi.fn() });
    expect(seen).toEqual([['b']]);
  });

  it('a keeping subscriber hears every plan-add but leaves them all for the planner after sign-in', () => {
    installBridgeHub();
    post(planAdd('A'));
    const kept: string[] = [];
    const off = installBridgeListener({ onCourses: vi.fn(), onPlanAdd: (c) => kept.push(c.id) }, { keep: true });
    post(planAdd('B'));
    expect(kept).toEqual(['A', 'B']);
    expect(JSON.parse(sessionStorage.getItem(PENDING_ADDS_KEY) as string).map(idOf)).toEqual(['A', 'B']);
    off();
    // The signed-in planner still gets every click, once.
    const taken: string[] = [];
    installBridgeListener({ onCourses: vi.fn(), onPlanAdd: (c) => taken.push(c.id) });
    post(planAdd('C'));
    expect(taken).toEqual(['A', 'B', 'C']);
    const late = vi.fn();
    subscribeBridge(['plan-add'], late);
    expect(late).not.toHaveBeenCalled();
  });

  it('a keeping subscriber gets the latest snapshots like any other', () => {
    installBridgeHub();
    post(coursesMsg('a', 'b'));
    const onCourses = vi.fn();
    installBridgeListener({ onCourses, onPlanAdd: vi.fn() }, { keep: true });
    expect(onCourses).toHaveBeenCalledWith([makeCourse('a'), makeCourse('b')]);
  });

  it('evicting one kind never drops another, and warns once without data', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    installBridgeHub();
    post(apptMsg);
    for (let i = 0; i < 210; i++) post(planAdd(`k${i}`));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).not.toContain('k0');
    const a = vi.fn();
    subscribeBridge(['appt-times'], a);
    expect(a).toHaveBeenCalledTimes(1);
  });

  it('mirrors only the newest 50 plan-adds and clears a mirror it cannot write', () => {
    installBridgeHub();
    for (let i = 0; i < 60; i++) post(planAdd(`m${i}`));
    const mirrored = JSON.parse(sessionStorage.getItem(PENDING_ADDS_KEY) as string);
    expect(mirrored).toHaveLength(50);
    expect(idOf(mirrored[0])).toBe('m10');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    post(planAdd('late'));
    expect(sessionStorage.getItem(PENDING_ADDS_KEY)).toBeNull();
    const ids: string[] = [];
    subscribeBridge(['plan-add'], (d) => ids.push(idOf(d)));
    expect(ids).toHaveLength(61);
  });

  it('caps each kind queue at the latest 200 messages', () => {
    installBridgeHub();
    for (let i = 0; i < 205; i++) post(planAdd(`c${i}`));
    const ids: string[] = [];
    subscribeBridge(['plan-add'], (d) => ids.push(idOf(d)));
    expect(ids).toHaveLength(200);
    expect(ids[0]).toBe('c5');
  });

  it('on a shared plan, queued and later plan-adds go to localStorage for the own planner, not to this page', () => {
    installBridgeHub();
    post(planAdd('A'));
    deferPlanAdds();
    post(planAdd('B'));
    expect(deferredIds()).toEqual(['A', 'B']);
    expect(sessionStorage.getItem(PENDING_ADDS_KEY)).toBeNull();
    const h = vi.fn();
    subscribeBridge(['plan-add'], h);
    expect(h).not.toHaveBeenCalled();
  });

  it('deferring adds to what another shared tab already left there', () => {
    installBridgeHub();
    localStorage.setItem(DEFERRED_ADDS_KEY, JSON.stringify([planAdd('X')]));
    deferPlanAdds();
    post(planAdd('A'));
    expect(deferredIds()).toEqual(['X', 'A']);
  });

  it('the next page load takes deferred plan-adds into its queue, after its own, and clears the key', () => {
    sessionStorage.setItem(PENDING_ADDS_KEY, JSON.stringify([planAdd('S')]));
    localStorage.setItem(DEFERRED_ADDS_KEY, JSON.stringify([planAdd('D'), { type: 'plan-add' }]));
    installBridgeHub();
    expect(localStorage.getItem(DEFERRED_ADDS_KEY)).toBeNull();
    // Mirrored in this tab at once: a sign-in round trip before anyone subscribes must not lose them.
    expect((JSON.parse(sessionStorage.getItem(PENDING_ADDS_KEY)!) as unknown[]).map(idOf)).toEqual(['S', 'D']);
    const ids: string[] = [];
    subscribeBridge(['plan-add'], (d) => ids.push(idOf(d)));
    expect(ids).toEqual(['S', 'D']);
  });

  it('a plan-add stays queued in this tab when localStorage cannot take it', () => {
    installBridgeHub();
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === DEFERRED_ADDS_KEY) throw new Error('blocked');
      setItem.call(this, key, value);
    });
    deferPlanAdds();
    post(planAdd('A'));
    const ids: string[] = [];
    subscribeBridge(['plan-add'], (d) => ids.push(idOf(d)));
    expect(ids).toEqual(['A']);
  });
});

describe('deferring for a page that wants to know (the gallery)', () => {
  /** What was heard, with whether the browser had it by then. */
  const listener = () => {
    const heard: [string, boolean][] = [];
    return { heard, hear: (add: unknown, stored: boolean) => { heard.push([idOf(add), stored && deferredIds().includes(idOf(add))]); } };
  };
  const refuse = () => {
    const setItem = Storage.prototype.setItem;
    return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === DEFERRED_ADDS_KEY) throw new Error('full');
      setItem.call(this, key, value);
    });
  };
  const queued = () => {
    const ids: string[] = [];
    subscribeBridge(['plan-add'], (d) => ids.push(idOf(d)))();
    return ids;
  };
  /** The page is loaded there. */
  const at = (path: string) => window.history.replaceState(null, '', path);
  beforeEach(() => at('/gallery'));
  afterEach(() => at('/'));

  it('tells of each add of this page load, posted before the call or after it, once it is stored', () => {
    const { heard, hear } = listener();
    installBridgeHub();
    post(planAdd('A'));
    post(coursesMsg('x'));
    deferPlanAdds(hear);
    expect(heard).toEqual([['A', true]]);
    post(planAdd('B'));
    post(bookedMsg);
    expect(heard).toEqual([['A', true], ['B', true]]);
    expect(deferredIds()).toEqual(['A', 'B']);
  });

  it('never of one that an earlier page left, in this tab or for any', () => {
    sessionStorage.setItem(PENDING_ADDS_KEY, JSON.stringify([planAdd('S')]));
    localStorage.setItem(DEFERRED_ADDS_KEY, JSON.stringify([planAdd('D')]));
    const { heard, hear } = listener();
    installBridgeHub();
    post(planAdd('A'));
    deferPlanAdds(hear);
    expect(heard).toEqual([['A', true]]);
    expect(deferredIds()).toEqual(['S', 'D', 'A']);
  });

  it.each(['/gallery', '/gallery/', '/gallery/MATH-20D/FA26'])(
    'at %s all of them wait for any planner from the start, also while the page is only loading, or never gets further', (path) => {
      sessionStorage.setItem(PENDING_ADDS_KEY, JSON.stringify([planAdd('S')]));
      localStorage.setItem(DEFERRED_ADDS_KEY, JSON.stringify([planAdd('D')]));
      at(path);
      installBridgeHub();
      expect(deferredIds()).toEqual(['S', 'D']);
      post(planAdd('A'));
      expect(deferredIds()).toEqual(['S', 'D', 'A']);
      expect(sessionStorage.getItem(PENDING_ADDS_KEY)).toBeNull();
      // The planner, in another tab.
      resetBridgeHubForTests();
      at('/');
      installBridgeHub();
      expect(queued()).toEqual(['S', 'D', 'A']);
      expect(localStorage.getItem(DEFERRED_ADDS_KEY)).toBeNull();
    });

  it.each(['/', '/galleryx', '/x/gallery'])('at %s, which is the planner, they are this page\'s as ever', (path) => {
    localStorage.setItem(DEFERRED_ADDS_KEY, JSON.stringify([planAdd('D')]));
    at(path);
    installBridgeHub();
    post(planAdd('A'));
    expect(localStorage.getItem(DEFERRED_ADDS_KEY)).toBeNull();
    expect(queued()).toEqual(['D', 'A']);
  });

  it('called again (StrictMode), says nothing twice, whatever became of the add', () => {
    const { heard, hear } = listener();
    installBridgeHub();
    refuse();
    post(planAdd('A'));
    deferPlanAdds(hear);
    post(planAdd('B'));
    deferPlanAdds(hear);
    expect(heard).toEqual([['A', false], ['B', false]]);
    expect(queued()).toEqual(['A', 'B']); // the browser would not take them, so this page still has them
  });

  it('taken back, the planner of this page gets what is parked, what was refused, and what comes after', () => {
    localStorage.setItem(DEFERRED_ADDS_KEY, JSON.stringify([planAdd('D')]));
    const { heard, hear } = listener();
    installBridgeHub();
    deferPlanAdds(hear);
    post(planAdd('A'));
    const refusing = refuse();
    post(planAdd('B'));
    refusing.mockRestore();
    expect(deferredIds()).toEqual(['D', 'A']);
    undeferPlanAdds();
    expect(localStorage.getItem(DEFERRED_ADDS_KEY)).toBeNull();
    post(planAdd('C'));
    expect(heard).toHaveLength(2);
    // Until the planner is there they are this tab's, and outlive a sign-in like any other.
    expect((JSON.parse(sessionStorage.getItem(PENDING_ADDS_KEY)!) as unknown[]).map(idOf)).toEqual(['D', 'A', 'B', 'C']);
    expect(queued()).toEqual(['D', 'A', 'B', 'C']);
    expect(sessionStorage.getItem(PENDING_ADDS_KEY)).toBeNull();
  });
});
