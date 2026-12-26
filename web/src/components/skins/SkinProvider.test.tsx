import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { UserPrefs } from '@triton/shared';
import { LOCAL_PREFS_KEY, SKIN_SEED_KEY } from '../../lib/skins/local';
import { createPrefsStore, fixedPrefsStore, type PrefsStore } from '../../lib/skins/store';
import { LocalSkinProvider, NoSkin, SkinProvider, useSkin, type SkinState } from './SkinProvider';

// Every skin has its drawings by now, so here one of them goes without.
vi.mock('../../lib/skins/art', async (original) => {
  const art = await original<typeof import('../../lib/skins/art')>();
  return { ...art, AVAILABLE: new Set([...art.AVAILABLE].filter((id) => id !== 'halloween')) };
});

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let seen: SkinState | null;
function Probe() {
  seen = useSkin();
  return null;
}

const july = () => new Date(2027, 6, 1, 12);

describe('SkinProvider', () => {
  let root: Root;
  beforeEach(() => {
    root = createRoot(document.createElement('div'));
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const show = (store: PrefsStore, now: () => Date = july) =>
    act(() => {
      root.render(
        <SkinProvider store={store} seed={7} now={now}>
          <Probe />
        </SkinProvider>,
      );
    });
  const under = (prefs: UserPrefs | null, now?: () => Date) => {
    show(fixedPrefsStore(prefs), now);
    return seen!;
  };

  it('is null outside a provider', () => {
    act(() => root.render(<Probe />));
    expect(seen).toBeNull();
  });

  it('Automatic follows the date', () => {
    expect(under(null).skin).toBe('summer');
    expect(under({ skin: 'off' }).skin).toBeNull();
    expect(under({ skin: 'spring' }).skin).toBe('spring');
  });

  it('falls back to the season for a holiday that has no art', () => {
    expect(under(null, () => new Date(2027, 9, 28, 12)).skin).toBe('autumn');
  });

  it('hands on the seed, the choice and whether it may be changed', () => {
    const s = under({ skin: 'spring' });
    expect(s.seed).toBe(7);
    expect(s.canEdit).toBe(false);
    expect(s.appearance).toMatchObject({ skin: 'spring', glassCustom: false });
  });

  it('changes at local midnight, and again at the next one', () => {
    vi.useFakeTimers();
    let at = new Date(2027, 1, 4, 23, 59, 30);
    show(fixedPrefsStore(null), () => at);
    expect(seen!.skin).toBe('winter');
    at = new Date(2027, 1, 5, 0, 0, 30);
    act(() => vi.advanceTimersByTime(60_000));
    expect(seen!.skin).toBe('lunar-new-year');
    at = new Date(2027, 1, 13, 0, 0, 30);
    act(() => vi.advanceTimersByTime(24 * 3_600_000));
    expect(seen!.skin).toBe('winter');
  });

  it('looks a little after midnight, so that a timer a hair early does not leave the old skin up for a day', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 1, 4, 23, 59, 30));
    // Off by a millisecond the first time it is read after the timer, and right again the next: the render and the
    // effect that sets the next timer each read the clock.
    let early = 0;
    show(fixedPrefsStore(null), () => new Date(Date.now() - (early > 0 ? early-- : 0)));
    expect(seen!.skin).toBe('winter');
    early = 1;
    act(() => vi.advanceTimersByTime(30_000)); // midnight, to the millisecond
    act(() => vi.advanceTimersByTime(2000));
    expect(seen!.skin).toBe('lunar-new-year');
  });

  it('looks at the date again when the tab is shown', () => {
    let at = new Date(2027, 2, 19, 12);
    show(fixedPrefsStore(null), () => at);
    expect(seen!.skin).toBe('winter');
    at = new Date(2027, 2, 20, 12);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(seen!.skin).toBe('winter');
    visibility.mockReturnValue('visible');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(seen!.skin).toBe('spring');
  });

  it('glass is on only with a skin and a fill under 1', () => {
    expect(under(null).glass).toEqual({ on: true, fill: 0.52, blur: 7, ink: { text: 26.4, tag: 20.64 } });
    expect(under({ glassFill: 1 }).glass.on).toBe(false);
    expect(under({ skin: 'off' }).glass.on).toBe(false);
  });

  it('setPrefs reaches the store', () => {
    const store = createPrefsStore({ initial: null, send: async () => true });
    show(store);
    expect(seen!.canEdit).toBe(true);
    act(() => seen!.setPrefs({ skin: 'autumn' }));
    expect(store.get()).toEqual({ skin: 'autumn' });
    expect(seen!.skin).toBe('autumn');
    store.dispose();
  });

  it('hands on how the Appearance dialog is opened; where there is none, asking for it does nothing', () => {
    const openAppearance = vi.fn();
    act(() => root.render(
      <SkinProvider store={fixedPrefsStore(null)} seed={7} now={july} openAppearance={openAppearance}><Probe /></SkinProvider>,
    ));
    seen!.openAppearance();
    expect(openAppearance).toHaveBeenCalledTimes(1);
    expect(() => under(null).openAppearance()).not.toThrow();
  });

  it('without an account, what this browser remembers counts, as it was when the page opened', () => {
    const remember = (skin: string, seed: number) => {
      localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify({ skin }));
      localStorage.setItem(SKIN_SEED_KEY, JSON.stringify(seed));
    };
    const local = () => act(() => root.render(<LocalSkinProvider><Probe /></LocalSkinProvider>));
    localStorage.clear();
    remember('spring', 77);
    local();
    expect([seen!.skin, seen!.seed, seen!.canEdit]).toEqual(['spring', 77, false]);
    remember('autumn', 78);
    local(); // rendered again, not opened again
    expect([seen!.skin, seen!.seed]).toEqual(['spring', 77]);
    act(() => root.unmount());
    root = createRoot(document.createElement('div'));
    local();
    expect([seen!.skin, seen!.seed]).toEqual(['autumn', 78]);
    localStorage.clear();
  });

  it('NoSkin leaves what is inside without one: nothing remembered is read, and no picture is settled on', () => {
    localStorage.clear();
    localStorage.setItem(LOCAL_PREFS_KEY, '{"skin":"spring"}');
    act(() => root.render(<NoSkin><Probe /></NoSkin>));
    expect(seen).toBeNull();
    act(() => root.render(<NoSkin><LocalSkinProvider><Probe /></LocalSkinProvider></NoSkin>));
    expect(seen).toBeNull();
    expect(localStorage.getItem(SKIN_SEED_KEY)).toBeNull();
    act(() => root.render(<LocalSkinProvider><Probe /></LocalSkinProvider>));
    expect(seen!.skin).toBe('spring');
    localStorage.clear();
  });
});
