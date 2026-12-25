/**
 * For a test whose component throws on purpose, under a boundary that catches it: React reports every such error on
 * the console, and throws it once more for the debugger, which jsdom prints. Runs `test` with both kept quiet.
 */
import { vi } from 'vitest';

export async function hushCaughtErrors(test: () => void | Promise<void>): Promise<void> {
  const reported = vi.spyOn(console, 'error').mockImplementation(() => {});
  const hush = (e: Event) => e.preventDefault();
  window.addEventListener('error', hush);
  try {
    await test();
  } finally {
    window.removeEventListener('error', hush);
    reported.mockRestore();
  }
}
