import { useEffect } from 'react';

/** Close an open dropdown when clicking anywhere outside `ref`, and outside `also`: a panel's button that is not around it. */
export function useClickAway(
  open: boolean,
  ref: React.RefObject<HTMLElement | null>,
  close: () => void,
  also?: React.RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const at = e.target as Node;
      if (ref.current && !ref.current.contains(at) && !also?.current?.contains(at)) close();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, ref, close, also]);
}
