import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterEach, beforeEach, expect, test, vi, type MockInstance } from 'vitest';
import { enqueue } from '../gallery/queue';
import { Stopped, type Run } from './job';
import { convertQueue } from './loop';

const id = (n: number) => `1b4e28ba-2fa1-41d2-883f-00000000000${n}`;
let queue: string;
let stop: AbortController;
let loop: Promise<void> | undefined;
let log: MockInstance<typeof console.log>;
beforeEach(() => {
  queue = mkdtempSync(join(tmpdir(), 'tp-loop-'));
  mkdirSync(join(queue, 'in'));
  stop = new AbortController();
  free = 6_000_000_000;
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(async () => {
  stop.abort();
  await loop;
  loop = undefined;
  log.mockRestore();
  rmSync(queue, { recursive: true, force: true });
});

const list = (dir: string) => readdirSync(join(queue, dir)).sort();
const waiting = (name: string, age = 0) => {
  const path = join(queue, 'in', name);
  writeFileSync(path, 'x');
  const at = Date.now() / 1000 - age;
  utimesSync(path, at, at);
};
const result = (n: number) => JSON.parse(readFileSync(join(queue, 'out', id(n), 'result.json'), 'utf8'));
const answered = (n: number) => vi.waitFor(() => expect(existsSync(join(queue, 'out', id(n), 'result.json'))).toBe(true), 4000);

/** Every document is a PDF without pages: `broken` after one step. `ran` holds the files in the order they came. */
function pdfs() {
  const ran: string[] = [];
  const run: Run = async (_cmd, args) => {
    ran.push(args.at(-1)!.slice(-5, -4));
    return { code: 0, signal: null, stdout: 'Pages:           0\n', stderr: '' };
  };
  return { ran, run };
}
let free = 0;
const start = (run: Run) => (loop = convertQueue(queue, run, stop.signal, () => free));

test('takes the files one at a time, the oldest first, and empties the queue', async () => {
  waiting(`${id(1)}.pdf`, 10);
  waiting(`${id(2)}.pdf`, 30);
  waiting(`${id(3)}.pdf`, 20);
  const { ran, run } = pdfs();
  start(run);
  await answered(1);
  expect(ran).toEqual(['2', '3', '1']);
  await vi.waitFor(() => expect(list('busy')).toEqual([]));
  expect(list('in')).toEqual([]);
  expect(list('out')).toEqual([id(1), id(2), id(3)]);
});

test('takes no file while the disk is nearly full, and looks again', async () => {
  free = 6_000_000_000 - 1;
  waiting(`${id(1)}.pdf`);
  const { ran, run } = pdfs();
  start(run);
  await vi.waitFor(() => expect(existsSync(join(queue, 'busy'))).toBe(true));
  await sleep(100);
  expect([ran, list('in'), list('busy')]).toEqual([[], [`${id(1)}.pdf`], []]);
  free++;
  await answered(1);
});

test('finds what the server queues later, also before there is an in/', async () => {
  rmSync(join(queue, 'in'), { recursive: true });
  const { run } = pdfs();
  start(run);
  await vi.waitFor(() => expect(existsSync(join(queue, 'busy'))).toBe(true));
  const from = join(queue, 'original.pdf');
  writeFileSync(from, 'x');
  await enqueue(queue, id(4), 'pdf', from);
  await answered(4);
});

test('ignores what the server did not put there under its names', async () => {
  const names = ['notes.pdf', `${id(1)}.pdf.part`, `${id(1)}.exe`, `${id(1).toUpperCase()}.pdf`, `.${id(1)}.pdf`, `${id(1)}.pdf.pdf`, `${id(1)}`];
  for (const name of names) waiting(name, 60);
  mkdirSync(join(queue, 'in', `${id(5)}.pdf`));
  waiting(`${id(2)}.pdf`);
  const { ran, run } = pdfs();
  start(run);
  await answered(2);
  expect(ran).toEqual(['2']);
  expect(list('in')).toEqual([...names, `${id(5)}.pdf`].sort());
});

test.skipIf(process.platform === 'win32')('ignores a link (Windows needs a right to make links)', async () => {
  writeFileSync(join(queue, 'secret'), 'x');
  symlinkSync(join(queue, 'secret'), join(queue, 'in', `${id(1)}.pdf`));
  waiting(`${id(2)}.pdf`);
  const { ran, run } = pdfs();
  start(run);
  await answered(2);
  expect(ran).toEqual(['2']);
  expect(list('in')).toEqual([`${id(1)}.pdf`]);
});

test('a file it crashed on is too heavy, what the crash left is removed, and the next file has its turn', async () => {
  mkdirSync(join(queue, 'busy'));
  writeFileSync(join(queue, 'busy', `${id(1)}.pptx`), 'x');
  mkdirSync(join(queue, 'work', id(1), 'tree'), { recursive: true });
  mkdirSync(join(queue, 'out', `.${id(1)}.tmp`), { recursive: true });
  writeFileSync(join(queue, 'out', `.${id(1)}.tmp`, 'p-0001.jpg'), 'x');
  waiting(`${id(2)}.pdf`);
  const { ran, run } = pdfs();
  start(run);
  await answered(2);
  expect(result(1)).toEqual({ ok: false, reason: 'too_heavy' });
  expect(readdirSync(join(queue, 'out', id(1)))).toEqual(['result.json']);
  expect(ran).toEqual(['2']);
  await vi.waitFor(() => expect(list('busy')).toEqual([]));
  expect(list('work')).toEqual([]);
  expect(list('out')).toEqual([id(1), id(2)]);
});

test('a file it had answered before the crash keeps its answer', async () => {
  mkdirSync(join(queue, 'busy'));
  writeFileSync(join(queue, 'busy', `${id(1)}.pptx`), 'x');
  mkdirSync(join(queue, 'out', id(1)), { recursive: true });
  writeFileSync(join(queue, 'out', id(1), 'result.json'), '{"ok":true,"pages":1,"modifiedAt":null}');
  mkdirSync(join(queue, 'work', id(1), 'profile'), { recursive: true });
  waiting(`${id(2)}.pdf`);
  start(pdfs().run);
  await answered(2);
  expect(result(1)).toEqual({ ok: true, pages: 1, modifiedAt: null });
  await vi.waitFor(() => expect(list('busy')).toEqual([]));
  expect(list('work')).toEqual([]);
});

test('stopped during a job: the file waits in in/ again, and there is no result', async () => {
  waiting(`${id(1)}.pdf`, 20);
  waiting(`${id(2)}.pdf`, 10);
  const run: Run = () => new Promise((_, reject) => stop.signal.addEventListener('abort', () => reject(new Stopped())));
  start(run);
  await vi.waitFor(() => expect(list('work')).toEqual([id(1)]));
  expect(list('busy')).toEqual([`${id(1)}.pdf`]);
  stop.abort();
  await loop;
  expect(list('in')).toEqual([`${id(1)}.pdf`, `${id(2)}.pdf`]);
  for (const dir of ['busy', 'out', 'work']) expect(list(dir)).toEqual([]);
});

test('stopped while there is nothing to do, it ends at once', async () => {
  start(pdfs().run);
  await vi.waitFor(() => expect(existsSync(join(queue, 'busy'))).toBe(true));
  stop.abort();
  // Not by the clock, which a busy machine stretches: a wait that a stop does not end is one of a second.
  expect(await Promise.race([loop!.then(() => 'ended'), sleep(800, 'still waiting')])).toBe('ended');
});

test('a result that cannot be written ends the converter, and the file stays in busy/ for the next start', async () => {
  waiting(`${id(1)}.pdf`);
  const { run } = pdfs();
  const breaking: Run = (...call) => {
    rmSync(join(queue, 'out'), { recursive: true });
    writeFileSync(join(queue, 'out'), 'the disk is gone');
    return run(...call);
  };
  await expect(convertQueue(queue, breaking, stop.signal, () => free)).rejects.toThrow();
  expect(list('busy')).toEqual([`${id(1)}.pdf`]);
});
