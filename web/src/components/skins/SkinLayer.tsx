// The seasonal scene behind a calendar or the sign-in card: a far backdrop and a ground strip with small moving pieces
// along the bottom of what its host shows, and sparse particles over the whole of it. It draws the skin SkinProvider
// names, at the width it finds itself with, and takes no press but the one on its landmark, where its host allows it and
// the student has an account: that opens the Appearance dialog. It can also stand quite still, as under reduced motion
// and with nothing in the air. Where it sits and how its pieces move is styles/skins.css.
import { memo, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import { loadArt } from '../../lib/skins/art';
import type { Beat, Part, SkinArt, Strip } from '../../lib/skins/art/types';
import type { SeasonId, SkinId } from '../../lib/skins/calendar';
import type { Speck } from '../../lib/skins/field';
import { ART_SCALE, GROUND_FIT_H, LAYER_OPACITY, sceneFit } from '../../lib/skins/look';
import { tip } from '../Tooltip';
import { Pic, useLoaded, useSettledSize } from './drawing';
import { SkinBoundary } from './SkinBoundary';
import { skinFor, useSkin } from './SkinProvider';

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
    case 'cross': {
      // Comes in `from` away from (x, y), goes out `to` away from it, and is up to `rise` higher on the way.
      const from = p.from ?? 0;
      return {
        'data-part': p.type,
        style: styled({ ...at(p.x, p.y), ...timed(), ...through((p.to ?? 0) - from, p.rise ?? 0), '--skin-from': screenPx(from) }),
      };
    }
    case 'frame': {
      // Drawing `of` in a loop of `n`: every drawing runs the same loop, each late by its place in it, and all but
      // the first start out of sight.
      const of = p.of ?? 0, n = p.n ?? 1;
      const late = of ? Number((-((n - of) / n) * p.dur).toFixed(2)) : 0;
      return { 'data-part': p.type, 'data-frames': n, style: styled({ ...at(p.x, p.y), opacity: of ? 0 : 1, ...timed(late) }) };
    }
    case 'act': {
      // As large as one of its drawings; Actor has the rest.
      const size = { width: (p.cell ?? p.px.w) * ART_SCALE, height: p.px.h * ART_SCALE };
      return { 'data-part': p.type, style: styled({ ...at(p.x, p.y), ...size, ...timed() }) };
    }
    default:
      return { 'data-part': p.type, style: styled({ ...at(p.x, p.y), ...timed() }) };
  }
}

/**
 * A piece that plays a round of its own: a box as large as one of its drawings, with the sheet of them all behind it.
 * Its beats are more than a stylesheet can hold, but when the pieces move is the stylesheet's to say, and it does so with
 * an animation on the box that shows nothing. The round runs for as long as that one does and from the same moment on, so
 * it keeps step with the loops around it.
 */
function Actor({ part, beats }: { part: Part; beats: Beat[] }) {
  const box = useRef<HTMLDivElement>(null);
  const cell = part.cell ?? part.px.w;
  const showing = (n: number) => `translateX(${screenPx(-n * cell)})`;
  useLayoutEffect(() => {
    const el = box.current!, drawings = el.firstElementChild!;
    const ms = part.dur * 1000;
    let moves: Animation[] = [];
    const rest = () => {
      for (const move of moves) move.cancel();
      moves = [];
    };
    const play = () => {
      rest();
      const [clock] = el.getAnimations();
      if (!clock) return; // over again already
      const round = [...beats, [ms, ...beats[0].slice(1)] as Beat]; // which ends where it begins
      const loop = (on: Element, to: (beat: Beat) => string) => {
        const keys = round.map((beat) => ({ offset: beat[0] / ms, transform: to(beat), easing: 'step-end' }));
        const move = on.animate(keys, { duration: ms, iterations: Infinity });
        // Not known yet, it is a frame away for them all.
        if (clock.startTime !== null) move.startTime = clock.startTime;
        return move;
      };
      moves = [
        loop(el, ([, x, y]) => `translate(${screenPx(x - part.x)}, ${screenPx(y - part.y)})`),
        loop(drawings, ([, , , n]) => showing(n)),
      ];
    };
    el.addEventListener('animationstart', play);
    el.addEventListener('animationcancel', rest);
    return () => {
      el.removeEventListener('animationstart', play);
      el.removeEventListener('animationcancel', rest);
      rest();
    };
  }, [part]);
  return (
    <div ref={box} {...moving(part)}>
      <Pic px={part.px} style={{ transform: showing(beats[0][3]) }} />
    </div>
  );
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
 * The thing the skin is known by, made pressable: it opens the Appearance dialog, as its row in the account menu does.
 * Pointer only. The keyboard has that row, and would gain nothing from a stop in the middle of the calendar.
 */
function Landmark({ box: [x, y, w, h], onPress }: { box: Strip['box']; onPress: () => void }) {
  return (
    <button
      type="button"
      className="skinlayer__mark"
      style={{ left: x * ART_SCALE, top: y * ART_SCALE, width: w * ART_SCALE, height: h * ART_SCALE }}
      aria-label="Appearance"
      aria-haspopup="dialog"
      tabIndex={-1}
      onClick={onPress}
      {...tip('Change skin')}
    />
  );
}

/** Memoised: its host may render every minute, and the scene has a hundred-odd pieces to go over each time. */
const Layer = memo(function Layer({ skin, seed, still, ground, onLandmark }: {
  skin: SkinId;
  seed: number;
  still?: boolean;
  ground?: boolean;
  /** Pressing the landmark does this; without it there is nothing to press. */
  onLandmark?: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const size = useSettledSize(root);
  // The width to compose at, in art px, and how large to show it; null: no room for a scene.
  const { artW, zoom } = (size && sceneFit(size.w, ground ? GROUND_FIT_H : size.windowH)) ?? { artW: null, zoom: 1 };
  const kit = useLoaded(loadKit, skin, artW !== null);
  // The scene is a function of (skin, seed, width) alone; the particles also of the height they cover.
  const scene = useMemo(
    () => (kit && artW !== null ? { strip: kit.art.strip(artW, seed), back: ground ? null : kit.art.backdrop(artW, seed) } : null),
    [kit, artW, seed, ground],
  );
  const specks = useMemo(
    () => (!still && kit && size && artW !== null ? kit.scatter(kit.art.particles, seed, size.w, size.h) : null),
    [still, kit, size, artW, seed],
  );

  return (
    <div ref={root} className="skinlayer" data-skin={skin} data-still={still || undefined}>
      {scene && (
        <>
          <div
            className="skinlayer__scene"
            style={{
              width: scene.strip.px.w * ART_SCALE,
              height: scene.strip.px.h * ART_SCALE,
              transform: zoom === 1 ? undefined : `scale(${zoom})`,
            }}
          >
            <div className="skinlayer__pics" aria-hidden="true">
              {scene.back && <Pic className="skinlayer__back" px={scene.back} style={{ opacity: LAYER_OPACITY.backdrop }} />}
              {/* Keyed by what it was composed from: a new scene's pieces all start their loops together. */}
              <div key={`${artW}/${seed}`} className="skinlayer__strip" style={{ opacity: LAYER_OPACITY.strip }}>
                <Pic px={scene.strip.px} />
                {scene.strip.parts.map((part, i) => (
                  part.beats ? <Actor key={i} part={part} beats={part.beats} /> : <Pic key={i} px={part.px} {...moving(part)} />
                ))}
              </div>
            </div>
            {onLandmark && <Landmark box={scene.strip.box} onPress={onLandmark} />}
          </div>
          {specks && size && (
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
          )}
        </>
      )}
    </div>
  );
});

/**
 * Fills its host (which must be the containing block) with the skin that is on; nothing at all without a
 * SkinProvider or with the skin off. `landmark` marks a host where pressing the scene's landmark opens the Appearance
 * dialog, for a student who can save a choice.
 */
export function SkinLayer({ landmark, still, ground, season }: {
  landmark?: boolean;
  /** Nothing in it moves, floats or can be pressed. */
  still?: boolean;
  /** Only the ground strip, at the size it has in a small phone's window: for a band across a page. */
  ground?: boolean;
  /** What Automatic shows here instead of today's skin. */
  season?: SeasonId | null;
}): JSX.Element | null {
  const state = useSkin();
  const skin = state && skinFor(state, season);
  if (!skin) return null;
  // Keyed by skin: a new one starts clean, whatever became of the last.
  return (
    <SkinBoundary key={skin}>
      <Layer
        skin={skin}
        seed={state.seed}
        still={still}
        ground={ground}
        onLandmark={landmark && !still && state.canEdit ? state.openAppearance : undefined}
      />
    </SkinBoundary>
  );
}
