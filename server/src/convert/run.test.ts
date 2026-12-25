import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Failed, Stopped } from './job';
import { createRun } from './run';

let cwd: string;
let stop: AbortController;
beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'tp-run-'));
  stop = new AbortController();
});
afterEach(() => rmSync(cwd, { recursive: true, force: true }));

const sh = (script: string, timeoutMs = 10_000) => createRun(stop.signal)('sh', ['-c', script], { timeoutMs, cwd });
const alive = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};
/** The process the script left running next to itself: `& echo $! > pid`. */
const childPid = () => vi.waitFor(() => {
  const pid = Number(readFileSync(join(cwd, 'pid'), 'utf8'));
  expect(pid).toBeGreaterThan(1);
  return pid;
});
const gone = (pid: number) => vi.waitFor(() => expect(alive(pid)).toBe(false));

describe.skipIf(process.platform === 'win32')('running a tool (process groups are POSIX)', () => {
  test('tells how it ended and what it wrote', async () => {
    expect(await sh('echo out; echo err >&2; exit 3')).toEqual({ code: 3, signal: null, stdout: 'out\n', stderr: 'err\n' });
    expect(await sh('kill -9 $$')).toMatchObject({ code: null, signal: 'SIGKILL' });
  });

  test('gives it an environment of its own, with every temporary file in its directory', async () => {
    process.env.TP_TEST_SECRET = 'do not pass on';
    try {
      const { stdout } = await sh('env');
      const env = Object.fromEntries(stdout.trim().split('\n').map((line) => line.split(/=(.*)/s).slice(0, 2)));
      delete env.PWD; // what the shell adds by itself
      delete env.SHLVL;
      delete env._;
      expect(env).toEqual({ PATH: expect.any(String), LANG: 'C.UTF-8', HOME: cwd, TMPDIR: cwd, MAGICK_TEMPORARY_PATH: cwd });
    } finally {
      delete process.env.TP_TEST_SECRET;
    }
  });

  test('keeps only the end of a long output', async () => {
    const { stdout } = await sh('head -c 3000000 /dev/zero | tr "\\0" x; echo; echo last');
    expect(stdout.length).toBeLessThanOrEqual(64 * 1024);
    expect(stdout.endsWith('x\nlast\n')).toBe(true);
  });

  test('at the time limit the whole process group is killed', async () => {
    const running = sh('sleep 60 & echo $! > pid; wait', 300);
    const pid = await childPid();
    await expect(running).rejects.toEqual(new Failed('too_slow'));
    await gone(pid);
  });

  test('stopping kills the whole process group, and nothing is started any more', async () => {
    const running = sh('sleep 60 & echo $! > pid; wait');
    const ended = expect(running).rejects.toThrow(Stopped);
    const pid = await childPid();
    stop.abort();
    await ended;
    await gone(pid);
    await expect(sh('echo late > late')).rejects.toThrow(Stopped);
    expect(() => readFileSync(join(cwd, 'late'))).toThrow();
  });

  test('what a tool leaves running is killed with it, also when it holds the output open', async () => {
    const { code } = await sh('sleep 60 & echo $! > pid; exit 0');
    expect(code).toBe(0);
    await gone(await childPid());
  });

  test('a process that left the group does not hold the job past its time', async () => {
    await expect(sh('setsid sleep 5 & sleep 0.1; exit 0', 600)).rejects.toEqual(new Failed('too_slow'));
  });

  test('a tool that is not installed rejects', async () => {
    await expect(createRun(stop.signal)('tp-no-such-tool', [], { timeoutMs: 1000, cwd })).rejects.toThrow('ENOENT');
  });
});
