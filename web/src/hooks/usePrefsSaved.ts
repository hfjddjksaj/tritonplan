import { useEffect } from 'react';
import type { PrefsStore } from '../lib/skins/store';

export const PREFS_NOT_SAVED = "Couldn't save your appearance settings. Try again.";

/**
 * For the page that has the account's appearance settings open. A change still waiting goes out as the page is hidden,
 * which may be the last it hears; `onLost` hears of one that could not be saved.
 */
export function usePrefsSaved(prefs: PrefsStore, onLost: () => void): void {
  useEffect(
    () => prefs.onSaveFailed((lost) => {
      // An announcement that will show once more is not a setting the student lost.
      if (Object.keys(lost).some((key) => key !== 'news')) onLost();
    }),
    [prefs, onLost],
  );
  useEffect(() => {
    const onHidden = () => { if (document.visibilityState === 'hidden') void prefs.flush(); };
    document.addEventListener('visibilitychange', onHidden);
    return () => document.removeEventListener('visibilitychange', onHidden);
  }, [prefs]);
}
