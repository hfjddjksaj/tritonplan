import { useEffect } from 'react';

/** Call `onClose` whenever the user presses Escape (window-level, cleaned up on unmount), while `open`. */
export function useEscapeKey(onClose: () => void, open = true): void {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);
}
