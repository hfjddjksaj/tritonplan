// Test support: the signatures golden.json is written in, computed as the art generator computes them.
// A picture's signature is the SHA-256 of its RGBA bytes; everything else is the SHA-256 of a JSON text, so the
// order of the keys below matters (a field that is undefined is left out).
import { createHash } from 'node:crypto';
import { rng, type Px } from './px';
import type { Critter, ParticleSet, Strip } from './types';

const sha = (v: string | Uint8ClampedArray): string => createHash('sha256').update(v).digest('hex');
const pic = (px: Px): string => sha(px.rgba());

export const stripSig = (s: Strip): string => sha(JSON.stringify({
  w: s.px.w, h: s.px.h, px: pic(s.px), landmark: s.landmark, box: s.box,
  parts: s.parts.map((p) => ({ type: p.type, x: p.x, y: p.y, w: p.px.w, h: p.px.h, px: pic(p.px), amp: p.amp, dur: p.dur, delay: p.delay, fall: p.fall, drift: p.drift, rise: p.rise, at: p.at, of: p.of, n: p.n, from: p.from, to: p.to, cell: p.cell, beats: p.beats })),
}));

export const backSig = (b: Px): string => sha(JSON.stringify({ w: b.w, h: b.h, px: pic(b) }));

/** Every item drawn once, in order, from one run of the dice. */
export function particlesSig(set: ParticleSet): string {
  const r = rng(3);
  return sha(JSON.stringify({ speed: set.speed, items: set.items.map(([weight, make, mode]) => { const p = make(r); return { weight, mode, w: p.w, h: p.h, px: pic(p) }; }) }));
}

export const critterSig = (c: Critter): string => sha(JSON.stringify({ w: c.px.w, h: c.px.h, px: pic(c.px), faces: c.faces }));
