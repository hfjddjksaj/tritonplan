import { apiPost } from './cloud/api';
import { clearPendingMigration } from './migration';
import { forgetLocalAppearance } from './skins/local';

/** How long leaving the page (sign-out, import, the gallery) waits for unsaved edits to reach the account before going anyway. */
const LEAVE_SAVE_MS = 3000;

/**
 * An edit still inside the save debounce would otherwise be lost as the page leaves. Bounded: an unreachable server
 * must not keep the student here. Never rejects, for the same reason.
 */
export async function saveBeforeLeaving(flush: () => Promise<unknown>): Promise<void> {
  try {
    await Promise.race([flush(), new Promise((r) => setTimeout(r, LEAVE_SAVE_MS))]);
  } catch {
    /* not saved; the page leaves all the same */
  }
}

/** Ends the session. The caller leaves the page afterwards, also when that has failed: the next load checks the session again. */
export async function signOut(flush: () => Promise<unknown>): Promise<void> {
  // After logout an unsaved edit would go out and be refused.
  await saveBeforeLeaving(flush);
  await apiPost('/api/auth/logout', {});
  // The old site's plans and the look are this student's, not the next person's on a shared browser.
  clearPendingMigration();
  forgetLocalAppearance();
}
