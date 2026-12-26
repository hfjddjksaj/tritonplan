import { useEffect, useState } from 'react';

/**
 * True for so long after `of` has come up in the place of another. The second of two quick clicks was meant for what stood
 * there before, so nothing that cannot be taken back hears it. null: it is not there yet, and the time has not begun.
 */
export function useLock(ms: number, of: string | number | null): boolean {
  const [free, setFree] = useState<typeof of>(null);
  useEffect(() => {
    if (of === null) return;
    const timer = setTimeout(() => setFree(of), ms);
    return () => clearTimeout(timer);
  }, [of, ms]);
  return of === null || free !== of;
}
