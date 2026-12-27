import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ReportDialog, type Reported } from './ReportDialog';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = '0b0e1a52-7c1f-4d7e-9a55-3f1f6d1c2b3a';
const FILE: Reported = { id: ID, course: 'MATH 20D', quarter: 'WI27', kind: 'syllabus', title: null, instructors: ['Dana Whitfield'] };
let container: HTMLDivElement;
let root: Root;
let answer: () => Response | Promise<Response>;
let sent: [url: string, body: unknown][];
let onClose: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  sent = [];
  answer = () => new Response('{"ok":true}', { status: 200 });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    sent.push([`${init.method} ${url}`, JSON.parse(init.body as string)]);
    return answer();
  }));
  onClose = vi.fn<() => void>();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
const show = (file: Reported = FILE) => act(() => root.render(<ReportDialog file={file} onClose={onClose} />));
const dialog = () => document.body.querySelector<HTMLElement>('[role="dialog"]')!;
const reasons = () => [...dialog().querySelectorAll<HTMLInputElement>('input[type="radio"]')];
const box = () => dialog().querySelector('textarea')!;
const email = () => dialog().querySelector<HTMLInputElement>('input[type="email"]')!;
const send = () => [...dialog().querySelectorAll('button')].find((b) => b.textContent === 'Send report')!;
const type = (el: HTMLInputElement | HTMLTextAreaElement, value: string) => act(() => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
const press = () => act(async () => send().click());

describe('ReportDialog', () => {
  it('calls one of several syllabi what it is called beside its pages', () => {
    show({ ...FILE, number: 2 });
    expect(dialog().querySelector('.mappop__meta')!.textContent).toBe('MATH 20D syllabus, 2027 Winter, Dana Whitfield, Syllabus 2');
  });

  it('asks for a reason, none of them chosen, a message, and an address if one likes', () => {
    show();
    expect(dialog().getAttribute('aria-label')).toBe('Report this file');
    expect(dialog().querySelector('.mappop__meta')!.textContent).toBe('MATH 20D syllabus, 2027 Winter, Dana Whitfield');
    expect(dialog().querySelector('[role="radiogroup"]')!.getAttribute('aria-label')).toBe('Reason');
    expect(reasons().map((r) => [r.value, r.checked, r.labels![0]!.textContent])).toEqual([
      ['instructor', false, 'I teach this course and want it taken down'],
      ['wrong', false, "It's wrong or out of date"],
      ['exam', false, "It's an exam, homework or answers"],
      ['other', false, 'Something else'],
    ]);
    expect(new Set(reasons().map((r) => r.name)).size).toBe(1);
    expect([box(), email()].map((el) => [el.labels![0]!.textContent, el.required])).toEqual([
      ['What should we know?', true],
      ["Email, if you'd like an answer", false],
    ]);
    expect(dialog().querySelector('.mappop__hint')!.textContent).toBe("This goes to the person who runs TritonPlan. You don't need an account.");
  });

  it.each<[Partial<Reported>, string | null]>([
    [{ kind: 'slides', title: 'Lecture 9: Hash tables', course: 'CSE 12', quarter: 'S127', instructors: ['Priyanka Venkataraman', 'Joon Haneul'] },
      'CSE 12 slides, 2027 Summer I, Priyanka Venkataraman, Joon Haneul, Lecture 9: Hash tables'],
    [{ instructors: undefined }, 'MATH 20D syllabus, 2027 Winter'],
    [{ kind: undefined, course: undefined, quarter: undefined, title: undefined, instructors: undefined }, null],
  ])('says what it is about as far as it knows: %o', (part, meta) => {
    show({ ...FILE, ...part });
    expect(dialog().querySelector('.mappop__meta')?.textContent ?? null).toBe(meta);
  });

  it('goes only with a reason and a message that is more than spaces', async () => {
    show();
    expect(send().disabled).toBe(true);
    type(box(), 'Please remove it.');
    expect(send().disabled).toBe(true);
    act(() => reasons()[1]!.click());
    expect(send().disabled).toBe(false);
    type(box(), ' \n ');
    expect(send().disabled).toBe(true);
    await act(async () => { dialog().querySelector('form')!.requestSubmit(); });
    expect(sent).toEqual([]);
  });

  it('sends what was filled in, without an address when there is none, and once however often it is pressed', async () => {
    let arrives!: () => void;
    answer = () => new Promise((r) => { arrives = () => r(new Response('{"ok":true}', { status: 200 })); });
    show();
    act(() => reasons()[0]!.click());
    type(box(), '  These are my materials.\n');
    type(email(), '  ');
    act(() => send().focus());
    await press();
    await press();
    await act(async () => { dialog().querySelector('form')!.requestSubmit(); });
    expect(sent).toEqual([[`POST /api/gallery/files/${ID}/report`, { reason: 'instructor', message: 'These are my materials.' }]]);
    await act(async () => arrives());
    expect(dialog().getAttribute('aria-label')).toBe('Report sent');
    expect([...dialog().children].slice(1).map((el) => el.textContent)).toEqual([
      'Report sent', "The person who runs TritonPlan will read it. If you left an email, that's where an answer goes.", 'Done',
    ]);
    expect(document.activeElement).toBe(dialog());
    expect(onClose).not.toHaveBeenCalled();
    act(() => [...dialog().querySelectorAll('button')].at(-1)!.click());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('an address goes along if one is given', async () => {
    show();
    act(() => reasons()[3]!.click());
    type(box(), 'Lecture 3 is another course.');
    type(email(), 'dana@example.edu');
    await press();
    expect(sent.map(([, body]) => body)).toEqual([{ reason: 'other', message: 'Lecture 3 is another course.', contact: 'dana@example.edu' }]);
  });

  it('takes no more than the server does', () => {
    show();
    expect([box().maxLength, email().maxLength]).toEqual([2000, 200]);
  });

  it.each<[string, () => Response, string]>([
    ['429', () => new Response('{"error":"rate_limited","retryAfter":3000}', { status: 429 }), "That's all the reports we can take from here for now. Try again in an hour."],
    ['404', () => new Response('{"error":"not_found"}', { status: 404 }), 'This file is no longer in the gallery.'],
    ['502 without JSON', () => new Response('<html>', { status: 502 }), 'Something went wrong. Please try again.'],
    ['no answer', () => { throw new TypeError('x'); }, "Can't reach the gallery right now."],
  ])('%s: says so, keeps what was typed, and can be tried again', async (_, fails, words) => {
    answer = fails;
    show();
    act(() => reasons()[2]!.click());
    type(box(), 'It is a midterm.');
    await press();
    expect(dialog().querySelector('[role="alert"]')!.textContent).toBe(words);
    expect(box().value).toBe('It is a midterm.');
    answer = () => new Response('{"ok":true}', { status: 200 });
    await press();
    expect(sent).toHaveLength(2);
    expect(dialog().getAttribute('aria-label')).toBe('Report sent');
  });
});
