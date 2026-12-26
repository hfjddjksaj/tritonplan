// The one place a component asks which skin is on screen, how clear the glass is, and whether the student may
// change either.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AVAILABLE } from '../../lib/skins/art';
import { resolveSkin, type SeasonId, type SkinId } from '../../lib/skins/calendar';
import { guestSeed, readLocalPrefs } from '../../lib/skins/local';
import { glassInk, readAppearance, type Appearance } from '../../lib/skins/look';
import { fixedPrefsStore, type PrefsPatch, type PrefsStore } from '../../lib/skins/store';

export interface SkinState {
  /** What is drawn now; null: nothing. */
  skin: SkinId | null;
  appearance: Appearance;
  /** `on`: a skin is chosen and `fill` is under 1. Course blocks are see-through then, once its scene is drawn. */
  glass: { on: boolean; fill: number; blur: number; ink: { text: number; tag: number } };
  seed: number;
  canEdit: boolean;
  setPrefs(patch: PrefsPatch): void;
  /** Opens the Appearance dialog. The page has one, whatever on it was pressed to get there. */
  openAppearance(): void;
}

/** null: there is no skin here, and `NoSkin` says there is to be none; undefined: nobody has said. */
const SkinContext = createContext<SkinState | null | undefined>(undefined);

const wallClock = () => new Date();
const nothingToOpen = () => {};

/** How long after midnight the date is read again: a timer may fire a few milliseconds early. */
const PAST_MIDNIGHT_MS = 1000;

export function SkinProvider({ store, seed, now = wallClock, openAppearance = nothingToOpen, children }: {
  store: PrefsStore;
  seed: number;
  now?: () => Date;
  /** The same function on every render, or everything that asks for the skin renders again with it. */
  openAppearance?: () => void;
  children: ReactNode;
}) {
  const prefs = useSyncExternalStore(store.subscribe, store.get);
  const appearance = useMemo(() => readAppearance(prefs), [prefs]);

  // The date is read on every render; a tick renders again when it may have changed under an open page.
  const [tick, setTick] = useState(0);
  const lookAgain = useCallback(() => setTick((n) => n + 1), []);
  useEffect(() => {
    const at = now();
    const midnight = new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1);
    const timer = setTimeout(lookAgain, midnight.getTime() - at.getTime() + PAST_MIDNIGHT_MS);
    return () => clearTimeout(timer);
  }, [tick, now, lookAgain]);
  // A sleeping machine or a throttled tab can be late for midnight.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') lookAgain(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [lookAgain]);

  const skin = resolveSkin(appearance.skin, now(), AVAILABLE);
  const setPrefs = useCallback((patch: PrefsPatch) => store.set(patch), [store]);
  const state = useMemo<SkinState>(() => {
    const { glassFill: fill, glassBlur: blur } = appearance;
    return {
      skin,
      appearance,
      glass: { on: skin !== null && fill < 1, fill, blur, ink: glassInk(fill) },
      seed,
      canEdit: store.canEdit,
      setPrefs,
      openAppearance,
    };
  }, [skin, appearance, seed, store, setPrefs, openAppearance]);

  return <SkinContext.Provider value={state}>{children}</SkinContext.Provider>;
}

/** For a page with no account at hand: what this browser remembers, as it was when the page opened. */
export function LocalSkinProvider({ children }: { children: ReactNode }) {
  const barred = useContext(SkinContext) === null;
  const [local] = useState(() => (barred ? null : { store: fixedPrefsStore(readLocalPrefs()), seed: guestSeed() }));
  if (!local) return <>{children}</>;
  return <SkinProvider store={local.store} seed={local.seed}>{children}</SkinProvider>;
}

/**
 * Everything inside goes without a skin, whatever this browser remembers: for the pages of a shared plan. A skin goes
 * with one's own account, and a page that others open as well has neither its owner's nor its visitor's.
 */
export function NoSkin({ children }: { children: ReactNode }) {
  return <SkinContext.Provider value={null}>{children}</SkinContext.Provider>;
}

export function useSkin(): SkinState | null {
  return useContext(SkinContext) ?? null;
}

/** What is drawn on a page with a season of its own (null: it has none): that instead of today's, never of one that was chosen. */
export const skinFor = ({ skin, appearance }: SkinState, season?: SeasonId | null): SkinId | null =>
  season && skin && skin !== appearance.skin ? season : skin;
