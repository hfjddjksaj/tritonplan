/** The gallery with a server that holds files, for the tests of what its owner does about them. */
import { act } from 'react';
import { vi } from 'vitest';
import type { FileView } from '../lib/gallery/file';
import type { Did, HeldFile, OpenReport, OwnerAction, OwnerQueue, StateFile } from '../lib/gallery/owner';
import { ANA, json, settle } from './gallery-uploads';

export const fileId = (n: number) => `0b0e1a52-7c1f-4d7e-9a55-${String(n).padStart(12, '0')}`;

export const heldFile = (n: number, more: Partial<HeldFile> = {}): HeldFile => ({
  id: fileId(n), course: 'CSE 12', quarter: 'FA26', kind: 'slides', title: `Lecture ${n}`, instructors: ['Theo Lindqvist'],
  pages: 8, reason: 'exam', addedOn: '2027-01-10', fromSame: 0, like: null, ...more,
});
const viewOf = ({ id, course, quarter, kind, title, instructors, pages, reason, addedOn }: HeldFile): FileView => ({
  id, course, quarter, kind, title, instructors, pages: pages!, sizes: [], addedOn, reason, state: 'held',
});

const ENDS: Record<OwnerAction, Did['state']> = {
  approve: 'shown', restore: 'held', refuse: 'refused', refuse_ban: 'refused', hide: 'hidden', block: 'blocked', remove: null, move: 'held',
};

export function startReview(held: HeldFile[], reportsTotal = 2) {
  const srv = {
    who: ANA as typeof ANA | null,
    owner: true,
    held,
    /** How many there are of them, when that is more than the list has. */
    beyond: 0,
    reportsTotal,
    /** The open reports that the list has. `reportsTotal` counts those beyond it too. */
    reports: [] as OpenReport[],
    /** Those that have been ended, whose pages are deleted. */
    ended: [] as (StateFile & { state: 'blocked' | 'refused' })[],
    /** How many there are of a state, where that is more than its list has. */
    totals: {} as Partial<Record<string, number>>,
    /** Every file there is, held or not. */
    files: new Map(held.map((h) => [h.id, viewOf(h)])),
    /** What the next answers to an action say beside the usual. */
    also: [] as Partial<Did>[],
    /** Answers instead of the usual ones, by 'GET /path' under /api/gallery. */
    instead: {} as Record<string, () => Response | Promise<Response>>,
    calls: [] as string[],
    /** The bodies of what was sent, with the file they were about. */
    sent: [] as Record<string, unknown>[],
    /** What another tab, or the server, does meanwhile. */
    change(n: number, more: Partial<HeldFile>) {
      srv.held = srv.held.map((h) => (h.id === fileId(n) ? { ...h, ...more } : h));
      const now = srv.held.find((h) => h.id === fileId(n));
      if (now) srv.files.set(now.id, viewOf(now));
    },
    end(n: number, state: FileView['state'] | null) {
      srv.held = srv.held.filter((h) => h.id !== fileId(n));
      const file = srv.files.get(fileId(n));
      if (file && (state === 'blocked' || state === 'refused')) srv.ended.unshift({ ...rowOf(file), state });
      if (state === 'blocked' || state === 'refused' || state === null) {
        srv.reportsTotal -= srv.reports.filter((r) => r.fileId === fileId(n)).length;
        srv.reports = srv.reports.filter((r) => r.fileId !== fileId(n));
      }
      if (file && (state === 'hidden' || state === 'shown')) srv.files.set(fileId(n), { ...file, state, reason: state === 'hidden' ? file.reason : null });
      else srv.files.delete(fileId(n));
    },
  };
  const queue = (): OwnerQueue => ({ held: srv.held, heldTotal: srv.held.length + srv.beyond, reports: srv.reports, reportsTotal: srv.reportsTotal });
  const rowOf = ({ id, course, quarter, kind, title, instructors, pages, reason, addedOn }: FileView): StateFile => ({
    id, course, quarter, kind, title, instructors, pages, reason: reason ?? null, addedOn: addedOn!, changedOn: '2027-01-11',
  });
  function list(state: string) {
    const of = (s: string) =>
      s === 'blocked' || s === 'refused' ? srv.ended.filter((f) => f.state === s) : [...srv.files.values()].filter((f) => f.state === s).map(rowOf);
    const totals = Object.fromEntries(['shown', 'hidden', 'blocked', 'refused'].map((s) => [s, srv.totals[s] ?? of(s).length]));
    return { files: of(state), totals };
  }

  function act(id: string, body: { action: OwnerAction; placement?: Partial<HeldFile> }): Response {
    srv.sent.push({ id, ...body });
    const file = srv.files.get(id);
    const { action, placement } = body;
    const more = srv.also.shift();
    if (!file && action === 'remove' && srv.ended.some((f) => f.id === id)) {
      srv.ended = srv.ended.filter((f) => f.id !== id);
      return json(200, { state: null, alsoBlocked: [], ...more }); // as the server answers for one that was taken down
    }
    if (!file) return json(404, { error: 'not_found' });
    if (action === 'move') {
      srv.files.set(id, { ...file, ...(placement as Partial<FileView>) });
      srv.held = srv.held.map((h) => (h.id === id ? { ...h, ...placement, question: undefined } : h));
      return json(200, { state: file.state, ...more });
    }
    if (file.state !== 'held' && (action === 'approve' || action === 'refuse')) return json(409, { error: 'wrong_state' });
    const state = ENDS[action];
    srv.end(Number(id.slice(-12)), state as FileView['state']);
    return json(200, { state, ...((action === 'hide' || action === 'block') && { alsoShown: [] }), ...more });
  }

  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace('/api/gallery', '');
    const call = `${init?.method ?? 'GET'} ${path}`;
    srv.calls.push(call);
    const instead = srv.instead[call];
    if (instead) return instead();
    if (url === '/api/me') return srv.who ? json(200, { ...srv.who, gallery: true }) : json(401, { error: 'unauthorized', gallery: true });
    if (path === '/courses') return json(200, { courses: [{ course: 'CSE 12', syllabi: 1, slides: 1, quarters: ['FA26'] }] });
    if (path.startsWith('/courses/')) return json(200, { course: 'CSE 12', quarters: [{ quarter: 'FA26', instructors: [] }] });
    if (!srv.who) return json(401, { error: 'unauthorized' });
    if (path === '/access') return json(200, { access: true, owner: srv.owner, questions: 0, waiting: srv.owner ? srv.held.length + srv.beyond + srv.reportsTotal : 0 });
    const page = /^\/files\/([^/]+)\/pages\/\d+$/.exec(path);
    if (page) return srv.files.has(page[1]!) ? ({ ok: true, status: 200, blob: async () => ({ size: 1000 }) } as unknown as Response) : json(404, { error: 'not_found' });
    const file = /^\/files\/([^/]+)$/.exec(path);
    if (file) return srv.files.has(file[1]!) ? json(200, srv.files.get(file[1]!)) : json(404, { error: 'not_found' });
    if (path.startsWith('/suggest')) return json(200, { course: 'CSE 12', known: true, instructors: [] });
    if (!path.startsWith('/owner/')) return json(200, {});
    if (!srv.owner) return json(404, { error: 'not_found' });
    if (path === '/owner/queue') return json(200, queue());
    if (path.startsWith('/owner/files?state=')) return json(200, list(path.split('=')[1]!));
    if (path === '/owner/reports/close') {
      const { ids } = JSON.parse(init!.body as string) as { ids: string[] };
      srv.sent.push({ closed: ids });
      srv.reportsTotal -= srv.reports.filter((r) => ids.includes(r.id)).length;
      srv.reports = srv.reports.filter((r) => !ids.includes(r.id));
      return json(200, { ok: true });
    }
    if (path === '/owner/recheck') {
      const count = srv.held.filter((h) => h.reason === 'unavailable').length;
      srv.held = srv.held.filter((h) => h.reason !== 'unavailable');
      return json(200, { count });
    }
    return act(path.slice('/owner/files/'.length), JSON.parse(init!.body as string));
  }));
  return srv;
}
export type Review = ReturnType<typeof startReview>;

/** Lets time go by. For `vi.useFakeTimers` with setTimeout and Date alone. */
export async function pass(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms));
  await settle();
}

/** A page laid out in jsdom, which has no sizes of its own: 820 wide, in a view of 782. */
export function layOut() {
  Element.prototype.scrollIntoView = vi.fn(); // not in jsdom
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x/1', revokeObjectURL: () => {} }));
  const size = (name: 'clientWidth' | 'clientHeight', of: string, px: number) =>
    vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) { return this.matches(of) ? px : 0; });
  size('clientWidth', '.gal-pages', 820);
  size('clientHeight', '.gal-view', 782);
}
