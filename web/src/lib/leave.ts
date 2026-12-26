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
