/** The gallery with a server that holds files, for the tests of what its owner does about them. */
import { act } from 'react';
import { vi } from 'vitest';
import type { FileView } from '../lib/gallery/file';
import type { Did, HeldFile, OwnerAction, OwnerQueue } from '../lib/gallery/owner';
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
      if (file && (state === 'hidden' || state === 'shown')) srv.files.set(fileId(n), { ...file, state, reason: state === 'hidden' ? file.reason : null });
      else srv.files.delete(fileId(n));
    },
  };
  const queue = (): OwnerQueue => ({ held: srv.held, heldTotal: srv.held.length + srv.beyond, reports: [], reportsTotal: srv.reportsTotal });

  function act(id: string, body: { action: OwnerAction; placement?: Partial<HeldFile> }): Response {
    srv.sent.push({ id, ...body });
    const file = srv.files.get(id);
    if (!file) return json(404, { error: 'not_found' });
    const { action, placement } = body;
    const more = srv.also.shift();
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
