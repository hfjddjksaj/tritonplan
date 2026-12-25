// What a skin's art is made of. Sizes and positions are in art pixels unless they say otherwise.
import type { Px } from './px';

/**
 * How a piece moves:
 *   sway   side to side, `amp` in screen px (1 or 2)
 *   drop   lets go at (x, y), lands `fall` lower and `drift` aside, rests, fades
 *   puff   climbs `rise` from (x, y), leaning `drift` aside; `at` (0..1) is how far up it sits when still
 *   hop    two little jumps, then a long rest
 *   bob    drops 1 art px and comes back, on the beat
 *   pace   a few px left and right
 *   blink  twinkles
 *   cross  goes across the scene, from `from` to `to` (counted from x) and up to `rise` higher on the way, then stays
 *          away for the last three tenths of its time; standing still it is at (x, y)
 *   frame  drawing number `of` in an `n`-drawing loop
 *   act    plays a round of its own, `beats`; `px` holds its drawings side by side, each `cell` wide with a clear column
 *          to the next, and (x, y) is where it is on the first beat, and when still
 */
export type PartType = 'sway' | 'drop' | 'puff' | 'hop' | 'bob' | 'pace' | 'blink' | 'cross' | 'frame' | 'act';

/** From `at` ms into the round on, drawing number `n` is shown with its top left corner at (x, y). */
export type Beat = [at: number, x: number, y: number, n: number];

/** A small sprite laid over the strip, in strip pixels. `dur` and `delay` are seconds. */
export interface Part {
  type: PartType;
  px: Px;
  x: number;
  y: number;
  dur: number;
  delay?: number;
  amp?: number;
  fall?: number;
  drift?: number;
  rise?: number;
  from?: number;
  to?: number;
  at?: number;
  of?: number;
  n?: number;
  cell?: number;
  beats?: Beat[];
}

/**
 * The ground strip. `px` is everything that stands still; `landmark` is the x of the thing the skin is known by
 * (cabin, tree, palm, gate) and `box` is the room it takes, in strip pixels: the part of the picture a student can
 * press to change the skin.
 */
export interface Strip {
  px: Px;
  landmark: number;
  box: [x: number, y: number, w: number, h: number];
  parts: Part[];
}

export type ParticleMode = 'fall' | 'twinkle' | 'still';

/** What floats in the empty space: weighted items, each drawn by a roll of the dice. */
export interface ParticleSet {
  speed: [number, number];
  items: [weight: number, make: (r: () => number) => Px, mode: ParticleMode][];
}

/** The creature that wanders the course cards. `faces`: which way the drawing looks (1 right, -1 left). */
export interface Critter {
  px: Px;
  faces: 1 | -1;
}

/** One skin. `strip` and `backdrop` are functions of (width, seed) alone. */
export interface SkinArt {
  stripH: number;
  strip(w: number, seed: number): Strip;
  backdrop(w: number, seed: number): Px;
  particles: ParticleSet;
  critter: Critter;
}
