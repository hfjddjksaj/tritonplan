import { describe, expect, it } from 'vitest';
import { failedText, fileSize, pageTitle, thanksLine, tooManyPages, uploadLine } from './copy';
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
    [{ page: 'course', course: 'MATH 20D', quarter: 'S126' }, 'MATH 20D 2026 Summer I'],
    [{ page: 'file', id: 'x' }, null],
    [{ page: 'upload', course: 'MATH 20D' }, 'Upload'],
    [{ page: 'uploads' }, 'Your uploads'],
    [{ page: 'review', tab: 'reports', id: null }, 'Review'],
  ] as const)('%o', (route, title) => {
    expect(pageTitle(route)).toBe(title);
  });
});

describe('uploadLine', () => {
  const TRY_AGAIN = 'Something went wrong. Please try again.';
  it.each([
    ['working', "We're getting it ready"],
    ['question', 'We have a question about this one'],
    ['review', "We're taking a closer look at this one"],
    ['done', 'In the gallery'],
    ['removed', 'No longer in the gallery'],
    ['failed', TRY_AGAIN],
    ['refused', 'Not added.'],
  ] as const)('%s', (status, line) => {
    expect(uploadLine({ status, format: 'pdf' })).toBe(line);
  });

  it.each([
    ['locked', 'This file needs a password. Upload a copy without one.'],
    ['broken', "We couldn't open this file. Check that it opens on your computer, then upload it again."],
    ['too_many_pages', 'This file has more than 400 pages. Upload it in parts.'],
    ['another one', TRY_AGAIN],
    ['toString', TRY_AGAIN],
  ])('failed, %s', (reason, line) => {
    expect(uploadLine({ status: 'failed', reason, format: 'pptx' })).toBe(line);
  });

  it.each(['too_heavy', 'too_slow'])('failed, %s: what helps depends on what it was', (reason) => {
    const said = (format: Parameters<typeof uploadLine>[0]['format']) => uploadLine({ status: 'failed', reason, format });
    expect(said('ppt')).toBe('This file was too big to convert. Save it as PPTX or PDF and try again.');
    expect(said('doc')).toBe('This file was too big to convert. Save it as DOCX or PDF and try again.');
    for (const format of ['pptx', 'docx'] as const) expect(said(format)).toBe('This file was too big to convert. Save it as a PDF and try again.');
    expect(said('pdf')).toBe('This file was too big to convert. Upload it in parts.');
  });

  it.each([
    ['exam', "Not added. Exams, quizzes, homework and answers can't go in the gallery."],
    ['personal', "Not added. It shows students' personal information."],
    ['unrelated', "Not added. It doesn't look like a syllabus or slides."],
    ['explicit', "Not added. It has images that can't go in the gallery."],
    ['taken_down', "Not added. This document was taken down and can't be added again."],
    ['another one', 'Not added.'],
    ['toString', 'Not added.'],
  ])('refused, %s', (reason, line) => {
    expect(uploadLine({ status: 'refused', reason, format: 'pdf' })).toBe(line);
  });

  it('what a newer server says and this page does not know reads like the plainest', () => {
    expect(uploadLine({ status: 'resting' as 'working', format: 'pdf' })).toBe("We're getting it ready");
    expect(uploadLine({ status: 'failed', reason: 'too_heavy', format: 'key' as 'pdf' })).toBe('This file was too big to convert. Upload it in parts.');
  });
});

it('thanksLine', () => {
  expect(thanksLine({ course: 'MATH 20D', quarter: 'WI27', kind: 'syllabus' })).toBe('Thanks! The MATH 20D syllabus for 2027 Winter is in the gallery.');
  expect(thanksLine({ course: 'MATH 20D', quarter: 'WI27', kind: 'slides' })).toBe('Thanks! The MATH 20D slides for 2027 Winter are in the gallery.');
});

it.each([
  [1, '1 KB'], [1_400, '1 KB'], [340_000, '340 KB'], [999_499, '999 KB'], [999_500, '1 MB'], [6_200_000, '6.2 MB'], [6_049_999, '6 MB'],
  [99_900_000, '99.9 MB'], [99_960_000, '100 MB'], [123_400_000, '123 MB'], [500_000_000, '500 MB'],
])('a file of %d bytes is %s', (bytes, size) => {
  expect(fileSize(bytes)).toBe(size);
});
