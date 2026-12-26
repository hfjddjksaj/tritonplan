/**
 * The scenery behind the gallery's pages, for the eye only: the skins' own scenes, quite still. It lies at the bottom of the
 * window and stays there while pages change and scroll over it. Which page has which is lib/gallery/scenery.ts.
 */
import { createContext, memo, useContext, useEffect, useRef, useState } from 'react';
import { seasonOfQuarter } from '../../lib/gallery/quarters';
import { isHoliday, type SeasonId } from '../../lib/skins/calendar';
import { SkinLayer } from '../skins/SkinLayer';
import { skinFor, useSkin } from '../skins/SkinProvider';

export const SceneryContext = createContext<{
  /** The season the page on screen has instead of today's skin, or null. */
  season: SeasonId | null;
  tell(quarter: string | null | undefined): void;
}>({ season: null, tell() {} });

/**
 * For a page whose address does not say which quarter it shows: a file's, or a course's before it is at one of its quarters.
 * null: it shows none, and has today's skin. undefined: it does not know yet, and what stands there stays.
 */
export function useSceneryOf(quarter: string | null | undefined): void {
  const { tell } = useContext(SceneryContext);
  useEffect(() => {
    tell(quarter);
    return () => tell(undefined);
  }, [tell, quarter]);
}

/** How long one scene takes to give way to another; gallery.css says the same. */
export const FADE_MS = 300;

const isCalm = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A scene of a season, or of today's skin (null). */
interface Layer { id: number; season: SeasonId | null }

/**
 * What is to stand there for `season`: the scene that stands, and behind it in the list the one that is to take its place.
 * A scene that is there already is kept as it is. `same`: two seasons that look the same now.
 */
function towards(layers: Layer[], season: SeasonId | null, same: (a: SeasonId | null, b: SeasonId | null) => boolean): Layer[] {
  const [first, coming] = layers;
  if (!first) return [{ id: 0, season }];
  if (same(first.season, season)) return coming || first.season !== season ? [{ ...first, season }] : layers;
  if (coming && same(coming.season, season)) return coming.season !== season ? [first, { ...coming, season }] : layers;
  const next = { id: (coming ?? first).id + 1, season };
  return isCalm() ? [next] : [first, next];
}

/**
 * The scene of a quarter's season, or of today's skin (null). While `quarter` is undefined nobody knows it yet, and what
 * stands there stays. Memoised, like the layer in it: typing, scrolling and dialogs do not reach it.
 *
 * The next scene is drawn over the old one, and only once it is there does the one give way to the other. One change at a
 * time: of what is asked for meanwhile, only the last comes to be shown.
 */
export const Scene = memo(function Scene({ quarter }: { quarter?: string | null }): JSX.Element {
  const state = useSkin();
  const season = quarter ? seasonOfQuarter(quarter) : quarter === null ? null : undefined;
  const [{ layers, fading }, setScene] = useState(() => ({ layers: season === undefined ? [] : towards([], season, Object.is), fading: false }));
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (season === undefined || fading) return;
    setScene((now) => {
      const next = towards(now.layers, season, (a, b) => !state || skinFor(state, a) === skinFor(state, b));
      return next === now.layers ? now : { layers: next, fading: false };
    });
  }, [season, fading, state]);

  const coming = layers[1]?.id;
  useEffect(() => {
    if (coming === undefined || fading) return;
    const el = box.current!.lastElementChild!;
    const look = () => {
      // Its art and its size come when they come. One that has failed is gone altogether, and there is no more to wait for.
      if (el.querySelector('.skinlayer') && !el.querySelector('.skinlayer__scene')) return;
      setScene((now) => ({ ...now, fading: true }));
    };
    const watcher = new MutationObserver(look);
    watcher.observe(el, { childList: true, subtree: true });
    look();
    return () => watcher.disconnect();
  }, [coming, fading]);

  useEffect(() => {
    if (!fading) return;
    const timer = setTimeout(() => setScene((now) => ({ layers: now.layers.slice(1), fading: false })), FADE_MS);
    return () => clearTimeout(timer);
  }, [fading]);

  return (
    <div ref={box} className="gal-scene" aria-hidden="true">
      {layers.map((layer, i) => (
        <div key={layer.id} className="gal-scene__layer" data-leaving={(fading && i === 0) || undefined}>
          <SkinLayer still season={layer.season} />
        </div>
      ))}
    </div>
  );
});

/** Today's ground alone, for the foot of the front page's heading on a phone, where there is no room for a whole scene. */
export function SceneStrip(): JSX.Element {
  const skin = useSkin()?.skin;
  return (
    <div className="gal-strip" data-tall={(skin && isHoliday(skin)) || undefined} aria-hidden="true">
      <SkinLayer still ground />
    </div>
  );
}
