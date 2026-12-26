import { describe, expect, it } from 'vitest';
import { failedText, pageTitle, tooManyPages } from './copy';
import type { Failed } from './answers';

const failed = (status: number, error = 'error', retryAfter?: number): Failed => ({ ok: false, status, error, retryAfter });

describe('failedText', () => {
  it.each([
    [700, 'Too many requests from this network. Try again in 12 minutes.'],
    [60, 'Too many requests from this network. Try again in 1 minute.'],
    [1, 'Too many requests from this network. Try again in 1 minute.'],
    [undefined, 'Too many requests from this network. Try again in 1 minute.'],
  ])('too many requests, %s seconds to go', (retryAfter, text) => {
    expect(failedText(failed(429, 'rate_limited', retryAfter))).toBe(text);
  });

  it('no answer at all: the gallery cannot be reached', () => {
    expect(failedText(failed(0, 'network'))).toBe("Can't reach the gallery right now.");
  });

  it.each([
    [502, 'error'], [500, 'server'], [400, 'bad_request'], [404, 'not_found'], [403, 'ucsd_only'],
  ])('anything else, a %s, as everywhere', (status, error) => {
    expect(failedText(failed(status, error))).toBe('Something went wrong. Please try again.');
  });
});

it('how long it takes until more pages can be opened', () => {
  expect(tooManyPages(1)).toBe("You've opened a lot of pages this hour. Try again in 1 minute.");
  expect(tooManyPages(25)).toBe("You've opened a lot of pages this hour. Try again in 25 minutes.");
});

describe('pageTitle', () => {
  it.each([
    [{ page: 'home' }, null],
    [{ page: 'course', course: 'MATH 20D', quarter: null }, 'MATH 20D'],
    [{ page: 'course', course: 'MATH 20D', quarter: 'S126' }, 'MATH 20D Summer I 2026'],
    [{ page: 'file', id: 'x' }, null],
    [{ page: 'upload', course: 'MATH 20D' }, 'Upload'],
    [{ page: 'uploads' }, 'Your uploads'],
    [{ page: 'review', tab: 'reports', id: null }, 'Review'],
  ] as const)('%o', (route, title) => {
    expect(pageTitle(route)).toBe(title);
  });
});
