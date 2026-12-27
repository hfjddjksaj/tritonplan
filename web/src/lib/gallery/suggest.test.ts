import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NO_ANSWER } from '../cloud/api';
import { aboutCourse, resetSuggestionsForTests } from './suggest';

let asked: string[];
/** What the server says; null: nothing, for as long as one waits. */
let says: unknown;

beforeEach(() => {
  vi.useFakeTimers();
  asked = [];
  says = { known: true, instructors: ['Dana Whitfield'] };
  vi.stubGlobal('fetch', vi.fn((url: string, init: RequestInit) => {
    asked.push(url);
    return says
      ? Promise.resolve(new Response(JSON.stringify(says)))
      : new Promise((_, reject) => { init.signal!.addEventListener('abort', () => reject(init.signal!.reason)); });
  }));
});
afterEach(() => {
  resetSuggestionsForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('a course is asked about once', async () => {
  expect(await aboutCourse('MATH 20D')).toEqual({ ok: true, body: says });
  await vi.advanceTimersByTimeAsync(60_000);
  await aboutCourse('MATH 20D');
  expect(asked).toEqual(['/api/gallery/suggest?course=MATH-20D']);
});

it('one that nobody has had is asked about again: by then somebody may have', async () => {
  says = { known: false, instructors: [] };
  await aboutCourse('MATH 20D');
  says = { known: true, instructors: [] };
  expect(await aboutCourse('MATH 20D')).toEqual({ ok: true, body: says });
  await aboutCourse('MATH 20D');
  expect(asked).toHaveLength(2);
});

it('without a word for 10 s there is no answer, and the next one asks again', async () => {
  says = null;
  let answer: unknown;
  void aboutCourse('MATH 20D').then((r) => { answer = r; });
  await vi.advanceTimersByTimeAsync(9_900);
  expect(answer).toBeUndefined();
  await vi.advanceTimersByTimeAsync(200);
  expect(answer).toEqual(NO_ANSWER);
  says = { known: false, instructors: [] };
  expect(await aboutCourse('MATH 20D')).toEqual({ ok: true, body: says });
  expect(asked).toHaveLength(2);
});
