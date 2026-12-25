import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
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

test('a file of any size arrives whole', async () => {
  const big = Buffer.alloc(2_500_000, 'some text ');
  writeFileSync(from, big);
  await enqueue(queue, ID, 'pdf', from);
  expect(readFileSync(join(queue, 'in', `${ID}.pdf`)).equals(big)).toBe(true);
});

test.skipIf(process.platform === 'win32')('a link the converter left under the name of the copy is replaced and not written through (symlinks)', async () => {
  const accounts = join(dir, 'tritonplan.db');
  writeFileSync(accounts, 'accounts');
  mkdirSync(join(queue, 'in'), { recursive: true });
  symlinkSync(accounts, join(queue, 'in', `${ID}.pdf.part`));
  symlinkSync(accounts, join(queue, 'in', `${ID}.pdf`));
  await enqueue(queue, ID, 'pdf', from);
  expect(readFileSync(accounts, 'utf8')).toBe('accounts');
  expect(statSync(accounts).mode & 0o777).not.toBe(0o660);
  expect(readdirSync(join(queue, 'in'))).toEqual([`${ID}.pdf`]);
  expect(readFileSync(join(queue, 'in', `${ID}.pdf`), 'utf8')).toBe('%PDF-1.7 hello');
});

test.each(['in', 'busy', 'out'])('with a link in the place of %s/ nothing is queued', async (name) => {
  mkdirSync(queue);
  const elsewhere = join(dir, 'elsewhere');
  mkdirSync(elsewhere);
  symlinkSync(elsewhere, join(queue, name), 'junction'); // which Windows lets anybody make
  await expect(enqueue(queue, ID, 'pdf', from)).rejects.toThrow('cannot be used');
  expect(readdirSync(elsewhere)).toEqual([]);
  expect(name === 'in' || !existsSync(join(queue, 'in'))).toBe(true);
});

test('two copies of one file at once: the converter never sees half of it', async () => {
  const big = Buffer.alloc(80_000_000, 'some text ');
  writeFileSync(from, big);
  const to = join(queue, 'in', `${ID}.pdf`);
  const first = enqueue(queue, ID, 'pdf', from);
  await vi.waitFor(() => expect(existsSync(`${to}.part`)).toBe(true), { interval: 1 });
  let seen = 0;
  const look = setInterval(() => (seen ||= statSync(to, { throwIfNoEntry: false })?.size ?? 0), 1);
  await Promise.all([first, enqueue(queue, ID, 'pdf', from)]);
  await vi.waitFor(() => expect(seen).toBe(big.length));
  clearInterval(look);
  expect(readdirSync(join(queue, 'in'))).toEqual([`${ID}.pdf`]);

  // Nothing is remembered once they are over.
  rmSync(to);
  await enqueue(queue, ID, 'pdf', from);
  expect(statSync(to).size).toBe(big.length);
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
