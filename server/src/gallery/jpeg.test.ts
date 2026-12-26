import { describe, expect, test } from 'vitest';
import { jpegBytes } from '../test-helpers';
import { jpegSize } from './jpeg';

const SOI = [0xff, 0xd8];
/** A marker segment that gives its own length. */
const segment = (marker: number, body: Buffer | number[], length = body.length + 2) =>
  Buffer.concat([Buffer.from([0xff, marker, length >> 8, length & 0xff]), Buffer.from(body)]);
/** Precision, height 2000, width 1545, one component. */
const FRAME = [8, 0x07, 0xd0, 0x06, 0x09, 1, 1, 0x11, 0];
const image = (...parts: (Buffer | number[])[]) => Buffer.concat([SOI, ...parts].map((part) => Buffer.from(part)));

describe('jpegSize', () => {
  test.each([
    ['baseline', 0xc0],
    ['progressive', 0xc2],
  ])('reads a %s header', (_what, marker) => {
    expect(jpegSize(image(segment(marker, FRAME)))).toEqual([1545, 2000]);
  });

  test('reads past a long segment and fill bytes', () => {
    expect(jpegSize(image(segment(0xe1, Buffer.alloc(59_998)), segment(0xc0, FRAME)))).toEqual([1545, 2000]);
    expect(jpegSize(image([0xff], segment(0xc0, FRAME)))).toEqual([1545, 2000]);
  });

  test.each([0xc4, 0xc8, 0xcc])('does not take marker %i for a frame', (marker) => {
    const other = segment(marker, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
    expect(jpegSize(image(other))).toBeNull();
    expect(jpegSize(image(other, segment(0xc0, FRAME)))).toEqual([1545, 2000]);
  });

  test('a size of 0 is none', () => {
    expect(jpegSize(jpegBytes(0, 2000))).toBeNull();
    expect(jpegSize(jpegBytes(1545, 0))).toBeNull();
  });

  test.each([0, 1])('a segment that gives its length as %i ends the search', (length) => {
    expect(jpegSize(image(segment(0xe1, [], length), segment(0xc0, FRAME)))).toBeNull();
    expect(jpegSize(image(segment(0xc0, FRAME, length)))).toBeNull();
  });

  test('a frame header too short to hold a size is none', () => {
    expect(jpegSize(image(segment(0xc0, [8, 0, 1]), Buffer.alloc(20, 1)))).toBeNull();
  });

  test('what is no JPEG, or starts its picture without a frame header, has no size', () => {
    for (const head of [Buffer.from('<html>'), Buffer.alloc(0), image([0x00], segment(0xc0, FRAME)), image(segment(0xda, [0]), segment(0xc0, FRAME)), image([0xff, 0xd9])]) {
      expect(jpegSize(head)).toBeNull();
    }
    expect(jpegSize(Buffer.from([0x89, 0x50, ...segment(0xc0, FRAME)]))).toBeNull();
    expect(jpegSize(image(Buffer.alloc(100_000, 0xff)))).toBeNull();
  });

  test('every shorter start of a header is none, without an error', () => {
    const head = image(segment(0xe0, Buffer.alloc(14)), [0xff], segment(0xc0, FRAME));
    expect(jpegSize(head)).toEqual([1545, 2000]);
    for (let n = 0; n < head.length; n++) expect(jpegSize(head.subarray(0, n)), `${n} bytes`).toBeNull();
  });

  test('jpegBytes is a header of the size asked for, then the tail', () => {
    expect(jpegSize(jpegBytes(12, 34, 'tail'))).toEqual([12, 34]);
    expect(jpegBytes(12, 34, 'tail').subarray(-4).toString()).toBe('tail');
  });
});
