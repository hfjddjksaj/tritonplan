// Where a skin's snow, petals or glints go: a sparse field, uniform random with a minimum distance so nothing
// touches, each speck drawn and timed by the dice. A function of (set, seed, size) alone.
import type { ParticleMode, ParticleSet } from './art/types';
import { rng, type Px } from './art/px';

export const PARTICLES = { area: 18_000, min: 8, max: 90, gap: 44 } as const; // one per `area` CSS px², `gap` px apart

export interface Speck {
  /** Percent of the field. */
  x: number;
  y: number;
  /** Opacity. */
  o: number;
  mode: ParticleMode;
  /** Seconds one fall takes (0 when it does not fall), and the delay that starts it where it rests. */
  dur: number;
  delay: number;
  /** Seconds of the side-to-side or twinkle cycle, and its offset. */
  sway: number;
  swayDelay: number;
  px: Px;
}

const round = (v: number, places: number) => Number(v.toFixed(places)) || 0; // || 0: never -0

/** How many specks a field of this size (CSS px) takes. */
export function particleCount(w: number, h: number): number {
  if (w <= 0 || h <= 0) return 0;
  return Math.min(PARTICLES.max, Math.max(PARTICLES.min, Math.round((w * h) / PARTICLES.area)));
}

export function scatter(set: ParticleSet, seed: number, w: number, h: number, count = particleCount(w, h)): Speck[] {
  const r = rng(seed * 7 + 3);
  const total = set.items.reduce((a, [wt]) => a + wt, 0);
  const specks: Speck[] = [];
  const taken: [number, number][] = []; // in CSS px
  // The order of the rolls is the picture: one more or fewer moves every speck after it.
  for (let t = 0; t < count * 80 && specks.length < count; t++) {
    const x = 1 + r() * 97, y = 1 + r() * 96;
    const X = (x / 100) * w, Y = (y / 100) * h;
    if (taken.some(([px, py]) => Math.hypot(px - X, py - Y) < PARTICLES.gap)) continue;
    let k = r() * total, item = set.items[0];
    for (const it of set.items) { k -= it[0]; if (k <= 0) { item = it; break; } }
    const px = item[1](r), mode = item[2];
    const dur = mode === 'fall' ? set.speed[0] + r() * (set.speed[1] - set.speed[0]) : 0;
    taken.push([X, Y]);
    specks.push({
      x: round(x, 2), y: round(y, 2), o: round(0.6 + r() * 0.4, 2), mode,
      // A fall runs from 4% above the field to 4% below it, 108% in all: skin-fall in styles/skins.css says the same.
      dur: round(dur, 1), delay: round(-((y + 4) / 108) * dur, 1),
      sway: round(mode === 'fall' ? 3 + r() * 4 : 1.6 + r() * 2.2, 1), swayDelay: round(-r() * 6, 1),
      px,
    });
  }
  return specks;
}
