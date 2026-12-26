// Pieces that keep time with each other: drawings shown beat by beat within one round.
import { lay } from './kit';
import { Px } from './px';
import type { Beat, Part } from './types';

/** Drawings of one size as a piece of the strip, one of them shown at each beat of a round of `dur` seconds. */
export function act(list: Px[], beats: Beat[], dur: number): Part {
  const [{ w, h }] = list, cell = w + 1, px = new Px(cell * list.length, h), [[, x, y]] = beats; // a clear column after each
  list.forEach((p, i) => lay(px, p, i * cell, 0));
  return { type: 'act', px, cell, x, y, dur, beats };
}

/** The beats of a round in order; if none is at its start, what shows at the end is what it starts with. */
export function inOrder(beats: Beat[]): Beat[] {
  const all = beats
    .map(([t, ...rest]): Beat => [Math.floor(t), ...rest])
    .sort((p, q) => p[0] - q[0])
    .filter((b, i, l) => l[i + 1]?.[0] !== b[0]); // of two at the same time, the later one
  const [, x, y, n] = all.at(-1)!;
  return all[0][0] > 0 ? [[0, x, y, n], ...all] : all;
}
