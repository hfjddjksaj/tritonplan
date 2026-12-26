import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { resetAnswersForTests } from '../../../lib/gallery/answers';
import { useFile } from '../../../lib/gallery/file';
import { fileId, heldFile, layOut, pass, startReview, type Review } from '../../../test/gallery-review';
import { ANA, click, controls, named } from '../../../test/gallery-uploads';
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
  expect([approve().disabled, pagesOf(1)]).toEqual([true, 0]);
  await click('Show pages');
  await pass(1000);
  expect(approve().disabled).toBe(false);
  const shown = pagesOf(1);
  expect(shown).toBeGreaterThan(0);
  await click('Refuse');
  expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  await open(2);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  await open(1);
  await pass(5000);
  expect([approve().disabled, named('Show pages') !== undefined, pagesOf(1)]).toEqual([true, true, shown]);
});

it('asks for the list itself: a file that is like another says so, and can be approved', async () => {
  srv = startReview([heldFile(1, { like: { state: 'blocked', course: 'MATH 20D', quarter: 'FA26', kind: 'slides', title: 'Lecture 2' } })]);
  await open(1);
  expect(container.textContent).toContain('Like a file you took down: MATH 20D, Fall 2026, Lecture 2.');
  await click('Approve');
  expect(srv.sent.map((s) => s.action)).toEqual(['approve']);
});

it('one that is in the gallery has nothing over its pages', async () => {
  srv.end(2, 'shown');
  await open(2);
  expect([container.querySelector('.gal-why'), controls(container.querySelector('.gal-acts')!).length]).toEqual([null, 3]);
});
