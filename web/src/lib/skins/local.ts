/**
 * What this browser remembers of the look, for the pages with no account at hand (the planner signed out, the
 * sign-in page): the preferences last seen signed in here, so someone who turned the skins off finds them off there
 * too, and the seed their picture is drawn from. Signing out forgets both. A shared plan's page has no skin at all.
 */
import type { UserPrefs } from '@triton/shared';
import { fnv1a } from '../migration';
import { readJson, removeKey, writeJson } from '../storage';

export const LOCAL_PREFS_KEY = 'triton-planner:prefs:v1';
export const SKIN_SEED_KEY = 'triton-planner:skin-seed:v1';

const SEED_LIMIT = 2 ** 32; // a seed is an unsigned 32-bit integer
const FIXED_SEED = 1;

/** Set for the rest of this page's life once the student has left: a save that fails late must not write them back. */
let forgotten = false;

/** Only the shape: what each value means, and whether it is usable, is look.ts's business. */
const isPrefs = (v: unknown): v is UserPrefs => typeof v === 'object' && v !== null && !Array.isArray(v);
const isSeed = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < SEED_LIMIT;

export function readLocalPrefs(): UserPrefs | null {
  return readJson(LOCAL_PREFS_KEY, isPrefs);
}

export function writeLocalPrefs(p: UserPrefs): void {
  if (!forgotten) writeJson(LOCAL_PREFS_KEY, p);
}

/** One student, one picture, on every device: a hash of the account's email, made here and sent nowhere. */
export function seedOf(email: string): number {
  return parseInt(fnv1a(email.toLowerCase()), 16);
}

export function rememberSeed(seed: number): void {
  if (!forgotten) writeJson(SKIN_SEED_KEY, seed);
}

const rememberedSeed = (): number | null => readJson(SKIN_SEED_KEY, isSeed);

export function guestSeed(): number {
  const kept = rememberedSeed();
  if (kept !== null) return kept;
  rememberSeed(Math.floor(Math.random() * SEED_LIMIT));
  // Read back: where it could not be kept, one fixed picture beats a different one every time.
  return rememberedSeed() ?? FIXED_SEED;
}

/** For sign-out and account deletion, which leave the page: nothing is remembered again until it reloads. */
export function forgetLocalAppearance(): void {
  forgotten = true;
  removeKey(LOCAL_PREFS_KEY);
  removeKey(SKIN_SEED_KEY);
}

/** Tests only: what a page load does. */
export function resetLocalAppearanceForTests(): void {
  forgotten = false;
}
