/**
 * What this browser remembers of the look, for the pages with no account at hand (a shared plan, the planner
 * signed out, the sign-in page): the preferences last seen signed in here, so someone who turned the skins off
 * finds them off on a friend's link too, and the seed their picture is drawn from. Signing out forgets both.
 */
import type { UserPrefs } from '@triton/shared';
import { fnv1a } from '../migration';
import { readJson, removeKey, writeJson } from '../storage';

export const LOCAL_PREFS_KEY = 'triton-planner:prefs:v1';
export const SKIN_SEED_KEY = 'triton-planner:skin-seed:v1';

const SEED_LIMIT = 2 ** 32; // a seed is an unsigned 32-bit integer
const FIXED_SEED = 1;

/** Only the shape: what each value means, and whether it is usable, is look.ts's business. */
const isPrefs = (v: unknown): v is UserPrefs => typeof v === 'object' && v !== null && !Array.isArray(v);
const isSeed = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < SEED_LIMIT;

export function readLocalPrefs(): UserPrefs | null {
  return readJson(LOCAL_PREFS_KEY, isPrefs);
}

export function writeLocalPrefs(p: UserPrefs): void {
  writeJson(LOCAL_PREFS_KEY, p);
}

/** One student, one picture, on every device: a hash of the account's email, made here and sent nowhere. */
export function seedOf(email: string): number {
  return parseInt(fnv1a(email.toLowerCase()), 16);
}

export function rememberSeed(seed: number): void {
  writeJson(SKIN_SEED_KEY, seed);
}

const rememberedSeed = (): number | null => readJson(SKIN_SEED_KEY, isSeed);

export function guestSeed(): number {
  const kept = rememberedSeed();
  if (kept !== null) return kept;
  rememberSeed(Math.floor(Math.random() * SEED_LIMIT));
  // Read back: where storage is blocked, one fixed picture beats a different one on every load.
  return rememberedSeed() ?? FIXED_SEED;
}

export function forgetLocalAppearance(): void {
  removeKey(LOCAL_PREFS_KEY);
  removeKey(SKIN_SEED_KEY);
}
