import { spawn } from 'node:child_process';
import { Failed, Stopped, type Run } from './job';

/** What is kept of an output. The end is the part that matters: totals and the last error come there. */
const KEPT_CHARS = 64 * 1024;

/**
 * Runs the tools, each as the leader of a process group of its own, so that whatever it starts ends with it. They
 * get nothing of our environment, and `cwd` for a home: every file they write by themselves stays in the job.
 */
export function createRun(stop: AbortSignal): Run {
  return (cmd, args, { timeoutMs, cwd }) =>
    new Promise((resolve, reject) => {
      if (stop.aborted) return reject(new Stopped());
      const child = spawn(cmd, args, {
        cwd,
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { PATH: '/usr/local/bin:/usr/bin:/bin', LANG: 'C.UTF-8', HOME: cwd, TMPDIR: cwd, MAGICK_TEMPORARY_PATH: cwd },
      });
      let stdout = '';
      let stderr = '';
      child.stdout.setEncoding('utf8').on('data', (s: string) => (stdout = (stdout + s).slice(-KEPT_CHARS)));
      child.stderr.setEncoding('utf8').on('data', (s: string) => (stderr = (stderr + s).slice(-KEPT_CHARS)));

      let failure: Error | undefined;
      const killGroup = () => {
        try {
          if (child.pid) process.kill(-child.pid, 'SIGKILL');
        } catch {
          // All of it has ended already.
        }
      };
      const cut = (why: Error) => {
        failure ??= why;
        killGroup();
        // A process that left the group can still hold these open, and 'close' waits for them.
        child.stdout.destroy();
        child.stderr.destroy();
      };
      const onStop = () => cut(new Stopped());
      stop.addEventListener('abort', onStop);
      const timer = setTimeout(() => cut(new Failed('too_slow')), timeoutMs);

      child.on('error', (e) => (failure ??= e));
      child.on('exit', killGroup);
      child.on('close', (code, signal) => {
        clearTimeout(timer);
        stop.removeEventListener('abort', onStop);
        if (failure) reject(failure);
        else resolve({ code, signal, stdout, stderr });
      });
    });
}
