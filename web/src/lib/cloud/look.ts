/** The look a page starts from, in the planner and in the gallery: the appearance settings, and the seed of their picture. */
import type { UserPrefs } from '@triton/shared';
import { guestSeed, readLocalPrefs, rememberSeed, seedOf, writeLocalPrefs } from '../skins/local';
import { createPrefsStore, fixedPrefsStore, type PrefsPatch, type PrefsStore } from '../skins/store';
import { putPrefs } from './api';

export interface Look {
  prefs: PrefsStore;
  /** What the student's seasonal picture is drawn from: the same one on every visit. */
  seed: number;
}

/**
 * The account's own, saved through PUT /api/prefs. `saved` is what the server holds (null: nothing chosen); undefined: it
 * did not say, and what this browser remembers stands in. `kept`: a store that this account has open already goes on.
 */
export function accountLook(
  email: string,
  saved: UserPrefs | null = readLocalPrefs(),
  send: (patch: PrefsPatch) => Promise<boolean> = putPrefs,
  kept?: PrefsStore,
): Look {
  const prefs = kept ?? createPrefsStore({ initial: saved, send, onChange: writeLocalPrefs });
  if (!kept) writeLocalPrefs(prefs.get());
  const seed = seedOf(email);
  rememberSeed(seed);
  return { prefs, seed };
}

/** Signed out: what this browser remembers, and nothing changes it. */
export const guestLook = (): Look => ({ prefs: fixedPrefsStore(readLocalPrefs()), seed: guestSeed() });
