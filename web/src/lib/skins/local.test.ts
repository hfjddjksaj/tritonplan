import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  forgetLocalAppearance, guestSeed, LOCAL_PREFS_KEY, readLocalPrefs, rememberSeed, resetLocalAppearanceForTests, seedOf,
  SKIN_SEED_KEY, writeLocalPrefs,
} from './local';

beforeEach(() => {
  localStorage.clear();
  resetLocalAppearanceForTests();
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

it('round-trips, and reads damage as nothing', () => {
  expect(readLocalPrefs()).toBeNull();
  writeLocalPrefs({ skin: 'off', glassFill: 0.6 });
  expect(readLocalPrefs()).toEqual({ skin: 'off', glassFill: 0.6 });
  writeLocalPrefs({});
  expect(readLocalPrefs()).toEqual({});
  for (const damaged of ['{oops', '', 'null', '7', '"off"', '["off"]']) {
    localStorage.setItem(LOCAL_PREFS_KEY, damaged);
    expect(readLocalPrefs()).toBeNull();
  }
});

it('seedOf is stable and case-blind', () => {
  expect(seedOf('Student@UCSD.edu')).toBe(seedOf('student@ucsd.edu'));
  expect(Number.isInteger(seedOf('a@b.c')) && seedOf('a@b.c') >= 0).toBe(true);
  expect(seedOf('foobar')).toBe(0xbf9cf968); // the published FNV-1a vector: another hash would redraw everyone's picture
  expect(seedOf('a@b.c')).not.toBe(seedOf('b@b.c'));
});

it('guestSeed is remembered', () => {
  const s = guestSeed();
  expect(guestSeed()).toBe(s);
  expect(Number.isInteger(s) && s >= 0 && s < 2 ** 32).toBe(true);
});

it('guestSeed keeps the seed of whoever was signed in; a damaged one is replaced', () => {
  rememberSeed(0);
  expect(guestSeed()).toBe(0);
  rememberSeed(seedOf('student@ucsd.edu'));
  expect(guestSeed()).toBe(seedOf('student@ucsd.edu'));
  for (const damaged of ['{oops', '-3', '1.5', '4294967296', '"12"']) {
    localStorage.setItem(SKIN_SEED_KEY, damaged);
    const s = guestSeed();
    expect(Number.isInteger(s) && s >= 0 && s < 2 ** 32).toBe(true);
    expect(localStorage.getItem(SKIN_SEED_KEY)).toBe(String(s));
  }
});

it('forgetLocalAppearance removes both, and nothing else', () => {
  writeLocalPrefs({ skin: 'off' });
  rememberSeed(5);
  localStorage.setItem('triton-planner:cal-view:v1', 'scroll');
  forgetLocalAppearance();
  expect(localStorage.getItem(LOCAL_PREFS_KEY)).toBeNull();
  expect(localStorage.getItem(SKIN_SEED_KEY)).toBeNull();
  expect(localStorage.getItem('triton-planner:cal-view:v1')).toBe('scroll');
});

it('forgetting is final until the page reloads: nothing late writes either back', () => {
  writeLocalPrefs({ skin: 'off' });
  rememberSeed(5);
  forgetLocalAppearance();
  writeLocalPrefs({ skin: 'winter' });
  rememberSeed(6);
  guestSeed();
  expect(localStorage.getItem(LOCAL_PREFS_KEY)).toBeNull();
  expect(localStorage.getItem(SKIN_SEED_KEY)).toBeNull();
});

it('survives blocked storage', () => {
  for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
    vi.spyOn(Storage.prototype, method).mockImplementation(() => { throw new Error('blocked'); });
  }
  expect(readLocalPrefs()).toBeNull();
  expect(() => writeLocalPrefs({ skin: 'off' })).not.toThrow();
  expect(() => rememberSeed(5)).not.toThrow();
  expect(() => forgetLocalAppearance()).not.toThrow();
  expect(guestSeed()).toBe(1);
});

it('storage that can be read but not written: the same fixed seed every time', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
  expect([guestSeed(), guestSeed()]).toEqual([1, 1]);
});
