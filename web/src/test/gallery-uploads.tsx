/** The gallery with a server that takes uploads: for the tests of the page they are added on. */
import { act, StrictMode } from 'react';
import type { Root } from 'react-dom/client';
import { vi } from 'vitest';
import GalleryApp from '../components/gallery/GalleryApp';
import type { Account, Me } from '../lib/cloud/api';
import type { OwnUpload } from '../lib/gallery/own-uploads';

export const SAM: Me = { email: 'sam@ucsd.edu', hasPassword: true, hasGoogle: false };
export const ANA: Me = { email: 'ana@ucsd.edu', hasPassword: true, hasGoogle: true };
export const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

export const upload = (id: string, status: OwnUpload['status'], more: Partial<OwnUpload> = {}): OwnUpload => ({
  id, course: 'MATH 20D', quarter: 'WI27', kind: 'slides', title: `Lecture ${id}`, instructors: ['Dana Whitfield'], format: 'pdf', status, ...more,
});

/** A file on its way up. fetch does not say how far it has got, so the page sends them with an XMLHttpRequest. */
export class Put {
  static all: Put[] = [];
  upload: { onprogress?: (e: { loaded: number }) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  onabort?: () => void;
  status = 0;
  responseText = '';
  url = '';
  aborted = false;
  open(_method: string, url: string) { this.url = url; }
  setRequestHeader() {}
  send() { Put.all.push(this); }
  abort() {
    this.aborted = true;
    this.onabort?.();
  }
  progress = (loaded: number) => act(async () => { this.upload.onprogress?.({ loaded }); });
  answer = (status: number, body: unknown = { ok: true }) => act(async () => {
    this.status = status;
    this.responseText = JSON.stringify(body);
    this.onload?.();
    await settled();
  });
  fail = () => act(async () => {
    this.onerror?.();
    await settled();
  });
}
const settled = async () => { for (let i = 0; i < 8; i++) await new Promise<void>((r) => { setImmediate(r); }); };
export const settle = () => act(settled);

export function startServer() {
  const srv = {
    who: SAM as Me | null,
    access: { access: true, owner: false, questions: 0 },
    /** What the list of one's own uploads says. */
    uploads: [] as OwnUpload[],
    /** The courses somebody has had, and who taught them. */
    known: { 'MATH-20D': ['Dana Whitfield', 'Marcus Oyelaran'], 'CSE-12': [] } as Record<string, string[]>,
    /** Answers instead of the usual ones, by 'GET /path' under /api/gallery. */
    instead: {} as Record<string, () => Response | Promise<Response>>,
    calls: [] as string[],
    /** What was announced. */
    sent: [] as Record<string, unknown>[],
  };
  Put.all = [];
  vi.stubGlobal('XMLHttpRequest', Put);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace('/api/gallery', '');
    const call = `${init?.method ?? 'GET'} ${path}`;
    srv.calls.push(call);
    const instead = srv.instead[call];
    if (instead) return instead();
    if (call === 'POST /api/auth/logout') srv.who = null;
    if (url === '/api/me') return srv.who ? json(200, { ...srv.who, gallery: true }) : json(401, { error: 'unauthorized', gallery: true });
    if (path === '/courses') return json(200, { courses: [{ course: 'MATH 20D', syllabi: 1, slides: 1, quarters: ['WI27', 'FA26'] }] });
    if (path.startsWith('/courses/')) return json(200, { course: 'MATH 20D', quarters: ['WI27', 'FA26'].map((quarter) => ({ quarter, instructors: [] })) });
    if (!srv.who) return json(401, { error: 'unauthorized' });
    if (path === '/access') return json(200, srv.access);
    if (call === 'GET /uploads') return json(200, { uploads: srv.uploads });
    if (call === 'POST /uploads') {
      srv.sent.push(JSON.parse(init!.body as string));
      return json(200, { id: `up-${srv.sent.length}` });
    }
    if (path.startsWith('/suggest?course=')) {
      const names = srv.known[path.slice('/suggest?course='.length)];
      return json(200, { course: 'as asked', known: names !== undefined, instructors: names ?? [] });
    }
    if (path.startsWith('/suggest/')) return json(200, []);
    return json(200, { ok: true });
  }));
  return srv;
}

export async function openGallery(root: Root, path: string, onClosed: (account: Account) => void = () => {}) {
  window.history.replaceState(null, '', path);
  await act(async () => { root.render(<StrictMode><GalleryApp onClosed={onClosed} /></StrictMode>); });
  await settle();
}

export const onAPhone = () =>
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: media.includes('760px'), addEventListener() {}, removeEventListener() {} }));

const label = (el: Element) => el.getAttribute('aria-label') ?? el.textContent!.trim();
export const controls = (root: ParentNode = document.body) => [...root.querySelectorAll<HTMLElement>('button, a')];
export const named = (name: string) => controls().find((el) => label(el) === name);
export async function click(name: string) {
  const el = named(name);
  if (!el) throw new Error(`no "${name}" in: ${controls().map(label).join(' | ')}`);
  await act(async () => {
    el.focus();
    el.click();
  });
  await settle();
}
export const field = (name: string) => {
  const of = [...document.body.querySelectorAll('label')].find((l) => l.textContent!.startsWith(name));
  return (of?.querySelector('input') ?? document.getElementById(of?.htmlFor ?? '') ??
    document.body.querySelector(`input[aria-label="${name}"]`)) as HTMLInputElement;
};
export const type = (input: HTMLInputElement, text: string) => act(async () => {
  input.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
export const said = (el: Element | null | undefined) =>
  (el?.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join('');

/** A file of so many bytes, without them. */
export function file(name: string, size = 6_200_000): File {
  const f = new File(['x'], name, { lastModified: size });
  Object.defineProperty(f, 'size', { value: size });
  return f;
}
export const chosen = (...files: File[]) => act(async () => {
  const input = document.body.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  input.dispatchEvent(new Event('change', { bubbles: true }));
});
/** As a browser tells of files that are dragged over or dropped on something. */
export async function drag(type: 'dragover' | 'dragenter' | 'dragleave' | 'drop', target: Element, files: File[], types = ['Files']) {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(e, { dataTransfer: { files, types, dropEffect: 'copy' } });
  await act(async () => { target.dispatchEvent(e); });
  return e as Event & { dataTransfer: DataTransfer };
}
