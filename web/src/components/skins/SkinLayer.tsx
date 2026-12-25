// The seasonal scene behind a calendar or the sign-in card: a far backdrop and a ground strip with small moving pieces
// along the bottom of what its host shows, and sparse particles over the whole of it. It draws the skin SkinProvider
// names, at the width it finds itself with, and takes no press but the one on its landmark, where its host allows it and
// the student has an account: that opens the list of skins. Where it sits and how its pieces move is styles/skins.css.
import {
  memo, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type CanvasHTMLAttributes, type CSSProperties, type RefObject,
} from 'react';
import { loadArt } from '../../lib/skins/art';
import type { Px } from '../../lib/skins/art/px';
import type { Part, SkinArt, Strip } from '../../lib/skins/art/types';
import type { SkinId } from '../../lib/skins/calendar';
import type { Speck } from '../../lib/skins/field';
import { ART_SCALE, LAYER_OPACITY, artWidth } from '../../lib/skins/look';
import { SKIN_OPTIONS } from '../../lib/skins/options';
import { MenuSelect } from '../MenuSelect';
import { dismissTip, tip } from '../Tooltip';
import { SkinBoundary } from './SkinBoundary';
import { useSkin } from './SkinProvider';

/** How long the layer's size must hold still before the scene is drawn again for it. */
export const SETTLE_MS = 150;

/** What it takes to draw a skin: its art, and the way its particles are scattered. */
interface Kit {
  art: SkinArt;
  scatter: typeof import('../../lib/skins/field').scatter;
}

/** Everything that draws a pixel arrives in chunks of its own: the planner's first load carries none of it. */
async function loadKit(skin: SkinId): Promise<Kit | null> {
  const [art, field] = await Promise.all([loadArt(skin), import('../../lib/skins/field')]);
  return art && { art, scatter: field.scatter };
}

/**
 * What `load` brings for the skin once it has arrived, asked for only while `wanted`. A chunk that cannot be fetched
 * (offline, or replaced by a deploy under an open page) leaves null, and is asked for again each time the page is
 * shown. `load` is one function for as long as the component lives.
 */
export function useLoaded<T>(load: (skin: SkinId) => Promise<T | null>, skin: SkinId, wanted: boolean): T | null {
  const [loaded, setLoaded] = useState<T | null>(null);
  const missing = wanted && !loaded;
  useEffect(() => {
    if (!missing) return;
    let live = true;
    const ask = () => {
      load(skin).then((arrived) => { if (live) setLoaded((had) => had ?? arrived); }, () => {});
    };
    const onShown = () => { if (document.visibilityState === 'visible') ask(); };
    ask();
    document.addEventListener('visibilitychange', onShown);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onShown);
    };
  }, [load, skin, missing]);
  return loaded;
}

interface Size { w: number; h: number }

/**
 * The element's own size, in CSS px, once it has stopped changing: a size the scene can be drawn at replaces
 * another only after SETTLE_MS without a further change, so dragging a window's edge redraws the scene once.
 * Null where nothing measures (no ResizeObserver) and until the element has a box.
 */
export function useSettledSize(ref: RefObject<HTMLElement | null>): Size | null {
  const [size, setSize] = useState<Size | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let drawn = false; // the size in use is one a scene is drawn at
    const settle = (next: Size) => {
      drawn = artWidth(next.w) !== null;
      setSize((prev) => (prev && prev.w === next.w && prev.h === next.h ? prev : next));
    };
    const observer = new ResizeObserver((entries) => {
      const rect = entries?.[0]?.contentRect;
      if (!rect) return;
      const next = { w: rect.width, h: rect.height };
      clearTimeout(timer);
      if (drawn) timer = setTimeout(settle, SETTLE_MS, next);
      else settle(next); // nothing on screen to keep: draw as soon as there is room
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [ref]);
  return size;
}

/** One drawing on a canvas of its own, each art pixel ART_SCALE CSS px across. */
export function Pic({ px, style, ...rest }: { px: Px } & CanvasHTMLAttributes<HTMLCanvasElement>) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (typeof ImageData === 'undefined') return; // nothing to draw with
    ref.current?.getContext('2d')?.putImageData(new ImageData(px.rgba(), px.w, px.h), 0, 0);
  }, [px]);
  return (
    <canvas ref={ref} width={px.w} height={px.h} style={{ width: px.w * ART_SCALE, height: px.h * ART_SCALE, ...style }} {...rest} />
  );
}

const seconds = (s: number) => `${s}s`;
const screenPx = (art: number) => `${art * ART_SCALE}px`;
/** An inline style that also carries custom properties for skins.css. */
const styled = (style: Record<string, string | number>) => style as CSSProperties;

/**
 * A moving piece of the strip: where it sits, which motion is its own, and what skins.css needs to run it — its
 * timing, and for a piece that travels, the box it travels through.
 */
function moving(p: Part) {
  const at = (x: number, y: number) => ({ left: x * ART_SCALE, top: y * ART_SCALE });
  const timed = (delay = p.delay ?? 0) => ({ '--skin-dur': seconds(p.dur), '--skin-delay': seconds(delay) });
  const through = (w: number, h: number) => ({ '--skin-span-x': screenPx(w), '--skin-span-y': screenPx(h) });
  const drift = p.drift ?? 0;
  switch (p.type) {
    case 'sway':
      return { 'data-part': p.type, 'data-amp': p.amp, style: styled({ ...at(p.x, p.y), ...timed() }) };
    case 'drop':
      // Lets go at (x, y); the box reaches `drift` across and `fall` down from there.
      return { 'data-part': p.type, style: styled({ ...at(p.x, p.y), ...timed(), ...through(drift, p.fall ?? 0) }) };
    case 'puff': {
      // Leaves (x, y), the box's near corner, for the far one: `drift` to the left and `rise` up. Standing still
      // it is `at` of the way there.
      const rise = p.rise ?? 0;
      const rest = Math.round((1 - (p.at ?? 0)) * 100) / 100;
      return {
        'data-part': p.type,
        style: styled({ ...at(p.x - drift, p.y - rise), ...timed(), ...through(drift, rise), '--skin-rest': rest }),
      };
    }
    case 'frame': {
      // Drawing `of` in a loop of `n`: every drawing runs the same loop, each late by its place in it, and all but
      // the first start out of sight.
      const of = p.of ?? 0, n = p.n ?? 1;
      const late = of ? Number((-((n - of) / n) * p.dur).toFixed(2)) : 0;
      return { 'data-part': p.type, 'data-frames': n, style: styled({ ...at(p.x, p.y), opacity: of ? 0 : 1, ...timed(late) }) };
    }
    default:
      return { 'data-part': p.type, style: styled({ ...at(p.x, p.y), ...timed() }) };
  }
}

/** A particle: where it was scattered, and the loops its kind of motion runs on. */
function floating(s: Speck): CSSProperties {
  const cycle = { '--skin-sway': seconds(s.sway), '--skin-sway-delay': seconds(s.swayDelay) };
  const fall = { '--skin-y': s.y, '--skin-dur': seconds(s.dur), '--skin-delay': seconds(s.delay) };
  return styled({
    left: `${s.x}%`,
    top: `${s.y}%`,
    opacity: s.o,
    ...(s.mode === 'fall' ? { ...fall, ...cycle } : s.mode === 'twinkle' ? cycle : null),
  });
}

/**
 * The thing the skin is known by, made pressable: the same list of skins as in the Appearance dialog, right there.
 * Pointer only. The keyboard has that dialog, and would gain nothing from a stop in the middle of the calendar.
 */
function Landmark({ box: [x, y, w, h] }: { box: Strip['box'] }) {
  const state = useSkin();
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  // A pick hands the focus back here and then takes the landmark away with its scene. No blur is heard of that, and the
  // bubble the focus asked for would come up beside nothing.
  useEffect(() => dismissTip, []);
  if (!state) return null;
  return (
    <>
      <button
        ref={setButton}
        type="button"
        className="skinlayer__mark"
        style={{ left: x * ART_SCALE, top: y * ART_SCALE, width: w * ART_SCALE, height: h * ART_SCALE }}
        aria-label="Appearance"
        aria-haspopup="listbox"
        aria-expanded={open}
        tabIndex={-1}
        onClick={() => setOpen((was) => !was)}
        {...tip('Change skin')}
      />
      <MenuSelect
        label="Skin"
        value={state.appearance.skin}
        options={SKIN_OPTIONS}
        onChange={(choice) => state.setPrefs({ skin: choice })}
        anchor={{ el: button, open, onClose: () => setOpen(false) }}
      />
    </>
  );
}

/** Memoised: its host may render every minute, and the scene has a hundred-odd pieces to go over each time. */
const Layer = memo(function Layer({ skin, seed, pressable }: { skin: SkinId; seed: number; pressable: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const size = useSettledSize(root);
  const artW = size && artWidth(size.w); // the width to compose at, in art px; null: no room for a scene
  const kit = useLoaded(loadKit, skin, artW !== null);
  // The scene is a function of (skin, seed, width) alone; the particles also of the height they cover.
  const scene = useMemo(
    () => (kit && artW !== null ? { strip: kit.art.strip(artW, seed), back: kit.art.backdrop(artW, seed) } : null),
    [kit, artW, seed],
  );
  const specks = useMemo(
    () => (kit && size && artW !== null ? kit.scatter(kit.art.particles, seed, size.w, size.h) : null),
    [kit, size, artW, seed],
  );

  return (
    <div ref={root} className="skinlayer" data-skin={skin}>
      {scene && specks && size && (
        <>
          <div className="skinlayer__scene" style={{ width: scene.strip.px.w * ART_SCALE, height: scene.strip.px.h * ART_SCALE }}>
            <div className="skinlayer__pics" aria-hidden="true">
              <Pic className="skinlayer__back" px={scene.back} style={{ opacity: LAYER_OPACITY.backdrop }} />
              {/* Keyed by what it was composed from: a new scene's pieces all start their loops together. */}
              <div key={`${artW}/${seed}`} className="skinlayer__strip" style={{ opacity: LAYER_OPACITY.strip }}>
                <Pic px={scene.strip.px} />
                {scene.strip.parts.map((part, i) => <Pic key={i} px={part.px} {...moving(part)} />)}
              </div>
            </div>
            {/* Keyed by width: drawn anew, the landmark stands elsewhere, and a list left open would stay behind. */}
            {pressable && <Landmark key={artW} box={scene.strip.box} />}
          </div>
          <div
            className="skinlayer__field"
            aria-hidden="true"
            style={styled({ opacity: LAYER_OPACITY.particles, '--skin-field-h': `${size.h}px` })}
          >
            {specks.map((speck, i) => (
              <span key={i} data-mode={speck.mode} style={floating(speck)}>
                <Pic px={speck.px} />
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
});

/**
 * Fills its host (which must be the containing block) with the skin that is on; nothing at all without a
 * SkinProvider or with the skin off. `landmark` marks a host where pressing the scene's landmark changes the skin, for
 * a student who can save one.
 */
export function SkinLayer({ landmark = false }: { landmark?: boolean }): JSX.Element | null {
  const state = useSkin();
  if (!state?.skin) return null;
  // Keyed by skin: a new one starts clean, whatever became of the last.
  return (
    <SkinBoundary key={state.skin}>
      <Layer skin={state.skin} seed={state.seed} pressable={landmark && state.canEdit} />
    </SkinBoundary>
  );
}
