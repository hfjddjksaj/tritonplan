import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { enqueue } from './queue';

const ID = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
let dir: string;
let queue: string;
let from: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tp-queue-'));
  queue = join(dir, 'queue');
  from = join(dir, 'original.pdf');
  writeFileSync(from, '%PDF-1.7 hello');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

test('puts a copy in in/, which it makes when missing, and leaves the original', async () => {
  await enqueue(queue, ID, 'pdf', from);
  expect(readdirSync(join(queue, 'in'))).toEqual([`${ID}.pdf`]);
  expect(readFileSync(join(queue, 'in', `${ID}.pdf`), 'utf8')).toBe('%PDF-1.7 hello');
  expect(readFileSync(from, 'utf8')).toBe('%PDF-1.7 hello');
});

test('queueing the same file again replaces the copy, also over a half-made one', async () => {
  mkdirSync(join(queue, 'in'), { recursive: true });
  writeFileSync(join(queue, 'in', `${ID}.pdf`), 'old and much longer than the new one');
  writeFileSync(join(queue, 'in', `${ID}.pdf.part`), 'left by a crash, longer than the new one');
  await enqueue(queue, ID, 'pdf', from);
  expect(readdirSync(join(queue, 'in'))).toEqual([`${ID}.pdf`]);
  expect(readFileSync(join(queue, 'in', `${ID}.pdf`), 'utf8')).toBe('%PDF-1.7 hello');
});

test('a copy that fails rejects and leaves nothing for the converter to find', async () => {
  await expect(enqueue(queue, ID, 'pdf', join(dir, 'missing.pdf'))).rejects.toThrow();
  expect(readdirSync(join(queue, 'in'))).toEqual([]);
});

test.skipIf(process.platform === 'win32')('the converter, another user of the same group, may read and move it (POSIX modes)', async () => {
  await enqueue(queue, ID, 'pdf', from);
  expect(statSync(join(queue, 'in', `${ID}.pdf`)).mode & 0o777).toBe(0o660);
  expect(statSync(join(queue, 'in')).mode & 0o070).toBe(0o070);
});
