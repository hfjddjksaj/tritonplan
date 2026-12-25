import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Term } from '@triton/shared';
import type { NamedPlan } from '../plans';
import type { TermsState } from '../terms-state';
import {
  forgetLocalAppearance, LOCAL_PREFS_KEY, readLocalPrefs, resetLocalAppearanceForTests, seedOf, SKIN_SEED_KEY,
  writeLocalPrefs,
} from '../skins/local';
import { createPrefsStore, type PrefsPatch } from '../skins/store';
import {
  clearPendingShare,
  makeBoot,
  makeGuestBoot,
  peekPendingShare,
  PENDING_HASH_KEY,
  PENDING_SHARE_KEY,
  restorePendingHash,
  stashPendingHash,
  stashPendingShare,
} from './boot';
import { splitTerms, type WebSnapshot } from './records';

const FA: Term = { year: '2026', period: '2', label: 'Fall 2026' };
const np = (id: string): NamedPlan =>
  ({ id, name: id, plan: { version: 1, term: FA, entries: [] }, createdAt: 'c', updatedAt: 'u', browsed: [] });
const state = (name = 'a'): TermsState => ({
  version: 1, activeTermKey: '2026|2',
  terms: { '2026|2': { term: FA, plans: { activeId: 'a', plans: [{ ...np('a'), name }] } } },
});
function snap(s: TermsState | null): WebSnapshot {
  if (!s) return { terms: {}, plans: {}, pool: [], appt: null };
  const { terms, plans } = splitTerms(s);
  return {
    terms: Object.fromEntries(Object.entries(terms).map(([k, data]) => [k, { version: 3, data }])),
    plans: Object.fromEntries(Object.entries(plans).map(([id, p]) => [id, { version: 4, termKey: p.termKey, data: p.plan }])),
    pool: [{ id: 'c1' } as never],
    appt: [{ academicYear: '2026' } as never],
  };
}
const me = { email: 'a@b.c', hasPassword: true, hasGoogle: false };

describe('makeBoot', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('assembles the snapshot into the planner state', () => {
    const boot = makeBoot(me, snap(state()));
    expect(boot.me).toBe(me);
    expect(boot.terms).toEqual(state());
    expect(boot.pool).toEqual([{ id: 'c1' }]);
    expect(boot.appt).toEqual([{ academicYear: '2026' }]);
    boot.engine.dispose();
  });

  it('an empty account has no terms', () => {
    const boot = makeBoot(me, snap(null));
    expect(boot.terms).toBeNull();
    expect(boot.appt).toBeNull();
    boot.engine.dispose();
  });

  it('the engine saves through POST /api/sync', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(JSON.stringify({ ok: true, versions: { terms: {}, plans: { a: 9 } } })),
    );
    vi.stubGlobal('fetch', fetchMock);
    const boot = makeBoot(me, snap(state()));
    boot.engine.setTerms(state('renamed'));
    await boot.engine.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/sync');
    expect(JSON.parse(init!.body as string).ops[0]).toMatchObject({ op: 'putPlan', planId: 'a', baseVersion: 4 });
    boot.engine.dispose();
  });
});

describe('appearance preferences on a boot', () => {
  beforeEach(() => {
    localStorage.clear();
    resetLocalAppearanceForTests();
  });
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('signed in: starts from the snapshot, remembers it in this browser, and every change with it', async () => {
    const sent: PrefsPatch[] = [];
    const boot = makeBoot(me, { ...snap(state()), prefs: { skin: 'winter' } }, undefined, async (patch) => {
      sent.push(patch);
      return true;
    });
    expect(boot.prefs.canEdit).toBe(true);
    expect(boot.prefs.get()).toEqual({ skin: 'winter' });
    expect(boot.seed).toBe(seedOf(me.email));
    expect(readLocalPrefs()).toEqual({ skin: 'winter' });
    expect(localStorage.getItem(SKIN_SEED_KEY)).toBe(String(boot.seed));
    boot.prefs.set({ glassBlur: 9 });
    expect(readLocalPrefs()).toEqual({ skin: 'winter', glassBlur: 9 });
    await boot.prefs.flush();
    expect(sent).toEqual([{ glassBlur: 9 }]);
    expect(boot.engine.hasPending()).toBe(false); // nothing to do with saving plans
    boot.engine.dispose();
    boot.prefs.dispose();
  });

  it.each([null, undefined, {}])('nothing stored on the server (%j) replaces what this browser remembered', (prefs) => {
    localStorage.setItem(LOCAL_PREFS_KEY, '{"skin":"off"}');
    const boot = makeBoot(me, { ...snap(null), prefs });
    expect(boot.prefs.get()).toEqual({});
    expect(readLocalPrefs()).toEqual({});
  });

  it('given the store of the boot it replaces, uses that one and leaves the local copy to it', () => {
    const kept = createPrefsStore({ initial: { skin: 'winter' }, send: async () => true, onChange: writeLocalPrefs });
    kept.set({ skin: 'off' });
    const boot = makeBoot(me, { ...snap(null), prefs: { skin: 'winter' } }, undefined, undefined, kept);
    expect(boot.prefs).toBe(kept);
    expect(boot.prefs.get()).toEqual({ skin: 'off' });
    expect(readLocalPrefs()).toEqual({ skin: 'off' }); // the snapshot's value is older
    kept.dispose();
  });

  it('a save that fails only after signing out does not put the preferences back in this browser', async () => {
    let answer!: (ok: boolean) => void;
    const boot = makeBoot(me, { ...snap(null), prefs: { skin: 'winter' } }, undefined, () => new Promise((r) => { answer = r; }));
    boot.prefs.set({ skin: 'off' });
    const sent = boot.prefs.flush();
    forgetLocalAppearance();
    answer(false);
    await sent;
    expect(boot.prefs.get()).toEqual({ skin: 'winter' }); // it did go back, just not into storage
    expect(localStorage.getItem(LOCAL_PREFS_KEY)).toBeNull();
    expect(localStorage.getItem(SKIN_SEED_KEY)).toBeNull();
  });

  it('saves through PUT /api/prefs', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{"ok":true}'));
    vi.stubGlobal('fetch', fetchMock);
    const boot = makeBoot(me, snap(null));
    boot.prefs.set({ skin: 'off' });
    await boot.prefs.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/prefs');
    expect(init).toMatchObject({ method: 'PUT', body: '{"skin":"off"}' });
  });

  it('signed out: what this browser remembers, read only', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const first = makeGuestBoot();
    expect(first.prefs.get()).toEqual({});
    expect(makeGuestBoot().seed).toBe(first.seed);

    makeBoot(me, { ...snap(null), prefs: { skin: 'off' } }); // a sign-in that expired, say
    const guest = makeGuestBoot();
    expect(guest.prefs.canEdit).toBe(false);
    expect(guest.prefs.get()).toEqual({ skin: 'off' });
    expect(guest.seed).toBe(seedOf(me.email));
    guest.prefs.set({ skin: 'winter' });
    await guest.prefs.flush();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(readLocalPrefs()).toEqual({ skin: 'off' });
  });
});

describe('pending hash', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    vi.restoreAllMocks();
  });

  it('stashes only an own-plan mirror: an old #p= link no longer opens, so it is not kept either', () => {
    stashPendingHash('#foo=1');
    expect(sessionStorage.getItem(PENDING_HASH_KEY)).toBeNull();
    stashPendingHash('');
    expect(sessionStorage.getItem(PENDING_HASH_KEY)).toBeNull();
    stashPendingHash('#p=abc');
    expect(sessionStorage.getItem(PENDING_HASH_KEY)).toBeNull();
    stashPendingHash('#m=xyz');
    expect(sessionStorage.getItem(PENDING_HASH_KEY)).toBe('#m=xyz');
  });

  it('restore puts the stashed hash back into the address bar without a hashchange, then forgets it', () => {
    window.history.replaceState(null, '', '/?x=1');
    sessionStorage.setItem(PENDING_HASH_KEY, '#m=abc');
    const onHash = vi.fn();
    window.addEventListener('hashchange', onHash);
    restorePendingHash();
    window.removeEventListener('hashchange', onHash);
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/?x=1#m=abc');
    expect(onHash).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(PENDING_HASH_KEY)).toBeNull();
  });

  it('a mirror already in the address bar wins over a stale stash', () => {
    window.history.replaceState(null, '', '/#m=newer');
    sessionStorage.setItem(PENDING_HASH_KEY, '#m=older');
    restorePendingHash();
    expect(window.location.hash).toBe('#m=newer');
    expect(sessionStorage.getItem(PENDING_HASH_KEY)).toBeNull();
  });

  it('blocked storage is not an error', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(() => stashPendingHash('#m=abc')).not.toThrow();
    expect(() => restorePendingHash()).not.toThrow();
  });
});

describe('pending short link', () => {
  const HOUR = 3_600_000;
  const T0 = Date.parse('2026-10-26T12:00:00.000Z');
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('is kept in localStorage as {code, at}, so a verify mail opened in another tab still finds it', () => {
    stashPendingShare('AbCdEfGh12', new Date(T0));
    expect(JSON.parse(localStorage.getItem(PENDING_SHARE_KEY)!)).toEqual({ code: 'AbCdEfGh12', at: '2026-10-26T12:00:00.000Z' });
  });

  it('stays, with its first time, until it is cleared: a failed fetch leaves it for the next load', () => {
    stashPendingShare('AbCdEfGh12', new Date(T0));
    expect(peekPendingShare(T0 + HOUR)).toBe('AbCdEfGh12');
    expect(peekPendingShare(T0 + 2 * HOUR)).toBe('AbCdEfGh12');
    expect(JSON.parse(localStorage.getItem(PENDING_SHARE_KEY)!).at).toBe('2026-10-26T12:00:00.000Z');
    clearPendingShare();
    expect(localStorage.getItem(PENDING_SHARE_KEY)).toBeNull();
    expect(peekPendingShare(T0 + 2 * HOUR)).toBeNull();
  });

  it('older than 24 h is ignored, and dropped', () => {
    stashPendingShare('AbCdEfGh12', new Date(T0));
    expect(peekPendingShare(T0 + 24 * HOUR)).toBe('AbCdEfGh12');
    expect(peekPendingShare(T0 + 24 * HOUR + 1)).toBeNull();
    expect(localStorage.getItem(PENDING_SHARE_KEY)).toBeNull();
  });

  it.each(['not json', '{"code":7,"at":"2026-10-26T12:00:00.000Z"}', '{"code":"AbCdEfGh12","at":"yesterday"}', 'null'])(
    'a damaged entry %j is dropped',
    (raw) => {
      localStorage.setItem(PENDING_SHARE_KEY, raw);
      expect(peekPendingShare(T0)).toBeNull();
      expect(localStorage.getItem(PENDING_SHARE_KEY)).toBeNull();
    },
  );

  it('blocked storage is not an error', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(() => stashPendingShare('AbCdEfGh12')).not.toThrow();
    expect(peekPendingShare()).toBeNull();
    expect(() => clearPendingShare()).not.toThrow();
  });
});
