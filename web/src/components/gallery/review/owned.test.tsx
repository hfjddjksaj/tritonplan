import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { forget, resetAnswersForTests } from '../../../lib/gallery/answers';
import { useFile } from '../../../lib/gallery/file';
import { fileId, heldFile, layOut, pass, startReview, type Review } from '../../../test/gallery-review';
import { ANA, click, controls, json, named } from '../../../test/gallery-uploads';
import { Pages } from '../Pages';
import { SessionContext, type Session } from '../session';
import { useOwned } from './owned';
import { OwnerActions } from './OwnerActions';
import { WhyHeld } from './WhyHeld';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A page that goes from file to file and stays itself, as the one that everybody opens a file on does. */
function Open({ id }: { id: string }) {
  const opened = useFile(id);
  const owned = useOwned(id, opened);
  const whatToDo = useRef<() => void>(null);
  return owned && (
    <>
      <OwnerActions owned={owned} whatToDo={whatToDo} onDone={() => {}} />
      <WhyHeld owned={owned} onShow={() => {}} onWhatToDo={() => whatToDo.current!()} />
      {opened.file && <Pages file={owned.file} withheld={owned.withheld} />}
    </>
  );
}

let srv: Review;
let container: HTMLDivElement;
let root: Root;
const session = { me: ANA, access: true, owner: true, refresh: async () => {}, expired: async () => {}, say: () => {} } as unknown as Session;
const open = async (n: number) => {
  act(() => root.render(<SessionContext.Provider value={session}><Open id={fileId(n)} /></SessionContext.Provider>));
  await pass(0); // the answers
  await pass(1000);
};
const pagesOf = (n: number) => srv.calls.filter((c) => c.includes(`${fileId(n)}/pages/`)).length;
const approve = () => named('Approve') as HTMLButtonElement;
const off = () => approve().getAttribute('aria-disabled') === 'true';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  layOut();
  srv = startReview([heldFile(1, { reason: 'explicit' }), heldFile(2)]);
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

it('nothing allowed for one file, or begun with it, is there with the next, nor when one comes back', async () => {
  await open(1);
  expect([off(), pagesOf(1)]).toEqual([true, 0]);
  await click('Show pages');
  await pass(1000);
  expect(off()).toBe(false);
  const shown = pagesOf(1);
  expect(shown).toBeGreaterThan(0);
  await click('Refuse');
  expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  await open(2);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  await open(1);
  await pass(5000);
  expect([off(), named('Show pages') !== undefined, pagesOf(1)]).toEqual([true, true, shown]);
});

it('asks for the list itself: a file that is like another says so, and can be approved', async () => {
  srv = startReview([heldFile(1, { like: { state: 'blocked', course: 'MATH 20D', quarter: 'FA26', kind: 'slides', title: 'Lecture 2' } })]);
  await open(1);
  expect(container.textContent).toContain('Like a file you took down: MATH 20D, 2026 Fall, Lecture 2.');
  await click('Approve');
  expect(srv.sent.map((s) => s.action)).toEqual(['approve']);
});

it('one that is in the gallery has nothing over its pages', async () => {
  srv.end(2, 'shown');
  await open(2);
  expect([container.querySelector('.gal-why'), controls(container.querySelector('.gal-acts')!).length]).toEqual([null, 3]);
});

/** Another tab, or the server, has it checked again. */
function checkAgain(n: number) {
  srv.held = srv.held.filter((h) => h.id !== fileId(n));
  srv.files.set(fileId(n), { ...srv.files.get(fileId(n))!, state: 'checking', reason: null });
}
const asksFor = (n: number) => srv.calls.filter((c) => c === `GET /files/${fileId(n)}`).length;

it('one that was checked again and is held once more is said to be held for what it is held for now', async () => {
  await open(2);
  expect(container.textContent).toContain('looks like an exam or homework');
  checkAgain(2);
  await act(async () => forget('/files/'));
  await pass(1000);
  expect(container.textContent).toContain('Claude is checking it.');
  srv.held = [heldFile(2, { reason: 'personal' })];
  srv.files.set(fileId(2), { ...srv.files.get(fileId(2))!, state: 'held', reason: 'personal' });
  await pass(5000);
  await pass(1000);
  expect(container.textContent).toContain("may show students' personal information");
  expect(container.textContent).not.toContain('exam');
  expect(off()).toBe(false);
});

it('while it is being checked, a refusal for too many requests is waited out, and other failures are asked about ever more rarely', async () => {
  checkAgain(2);
  await open(2);
  const call = `GET /files/${fileId(2)}`;
  srv.instead[call] = () => json(429, { error: 'rate_limited', retryAfter: 600 });
  await pass(5000);
  const refused = asksFor(2);
  await pass(590_000);
  expect(asksFor(2)).toBe(refused);
  await pass(15_000);
  expect(asksFor(2)).toBe(refused + 1);

  srv.instead[call] = () => json(502, null);
  await pass(600_000);
  const failing = asksFor(2);
  await pass(300_000);
  // No more than once a minute in the long run, and never given up.
  expect(asksFor(2) - failing).toBeGreaterThanOrEqual(4);
  expect(asksFor(2) - failing).toBeLessThanOrEqual(6);

  delete srv.instead[call];
  await pass(60_000);
  const answering = asksFor(2);
  await pass(20_000);
  expect(asksFor(2) - answering).toBeGreaterThanOrEqual(3);
});
