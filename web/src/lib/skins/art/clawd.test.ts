import { AVAILABLE, loadArt } from './index';
import { ITEMS, clawd } from './clawd';
import { Px } from './px';
import type { Beat, Part, Strip } from './types';

/** The one colour of the mark. */
const CLAY = '#D77757';
const isClawd = (part: Part) => part.type === 'act' && part.px.d.includes(CLAY);
/** The crab of a strip, with what its kind of piece always has. */
const crabOf = (strip: Strip) => strip.parts.find(isClawd) as Part & { cell: number; beats: Beat[] };
/** What a piece with a round shows `ms` into it. */
const at = (beats: Beat[], ms: number) => beats.filter(([from]) => from <= ms).at(-1)!;
/** Its feet are on the last row of a drawing, the middle of its body is on column 10. */
const feet = (part: Part, [, x, y]: Beat) => [x + 10, y + part.px.h - 1] as const;

describe('Clawd', () => {
  // A new skin with no place for it fails here. In a season it is out for a walk (`clawd`), with something of that time
  // of year to show; on a holiday it takes over the job of somebody in the scene (`script`).
  describe.each([...AVAILABLE])('in %s', (id) => {
    it('is there once, whatever the width and the seed, and goes about its business without a slip', async () => {
      const art = (await loadArt(id))!;
      for (const w of [110, 169, 230, 501, 1061]) for (const seed of [1, 2, 3, 4]) {
        const strip = art.strip(w, seed), what = `${id} ${w}/${seed}`;
        expect(strip.parts.filter(isClawd).length, `${what}: how many there are`).toBe(1);
        const crab = crabOf(strip), { beats, cell, px } = crab, ms = crab.dur * 1000;
        expect([beats[0], beats.at(-1)![0] < ms], `${what}: from the first moment, and done in time`).toEqual([[0, crab.x, crab.y, beats[0][3]], true]);
        const round = [...beats, [ms, crab.x, crab.y, beats[0][3]] as Beat];
        for (let i = 1; i < round.length; i++) {
          const [t0, x0, y0] = round[i - 1], [t1, x1, y1] = round[i];
          if (t1 <= t0 || Math.abs(x1 - x0) > 1 || Math.abs(y1 - y0) > 3) expect.fail(`${what}: slips at beat ${i}: ${round[i - 1]} to ${round[i]}`);
        }
        for (const beat of beats) {
          const [mid, foot] = feet(crab, beat), [, x, y, n] = beat;
          let under = 0;
          while (under < 5 && !strip.px.get(mid, foot + under)) under++;
          if (under === 5) expect.fail(`${what}: nothing under its feet at ${beat}`);
          for (let j = 0; j < px.h; j++) for (let i = 0; i < cell; i++) {
            if (px.get(n * cell + i, j) && (x + i < 0 || x + i >= w || y + j >= art.stripH)) expect.fail(`${what}: off the strip at ${beat}`);
          }
        }
        // whatever it lets go of has a round of its own, and keeps time with it
        for (const part of strip.parts) if (part.type === 'act') expect(part.dur, what).toBe(crab.dur);
      }
    });
  });

  it('has a clear column between any two drawings on a sheet: shown smaller, none has the edge of the next one in it', async () => {
    for (const id of AVAILABLE) for (const w of [110, 200, 501]) {
      for (const { px, cell } of (await loadArt(id))!.strip(w, 3).parts.filter((p) => p.type === 'act')) {
        for (let x = cell! - 1; x < px.w; x += cell!) for (let y = 0; y < px.h; y++) if (px.get(x, y)) expect.fail(`${id} ${w}: column ${x} of a sheet`);
      }
    }
  });

  it('at large, walks on the ground it is given, off it only in a jump, and never left of where it may', () => {
    const gy = (x: number) => 60 + Math.round(4 * Math.sin(x / 17)); // hills
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const parts: Part[] = [];
      clawd(new Px(420, 76), parts, seed, { gy, item: ITEMS.leaf, from: 200 });
      const [crab] = parts, lifts = new Set<number>(), xs = new Set<number>();
      for (const beat of crab.beats!) { const [mid, foot] = feet(crab, beat); lifts.add(gy(mid) + 1 - foot); xs.add(mid); }
      expect([...lifts].sort()).toEqual([0, 2, 4]);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(209);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(24); // it does go somewhere
    }
  });
});

describe('its job on a holiday', () => {
  it('at New Year: two rockets a round, each from its hand into the tube, up, and open where the crowd looks', async () => {
    const art = (await loadArt('new-year'))!;
    for (const [w, seed] of [[110, 3], [169, 2], [501, 7], [1061, 5]]) {
      const strip = art.strip(w, seed), crab = crabOf(strip), acts = strip.parts.filter((p) => p.type === 'act') as (Part & { cell: number; beats: Beat[] })[];
      const [big0, big1, , rocket] = acts.slice(-6), shows = ({ px, cell }: typeof crab, n: number) => { for (let y = 0; y < px.h; y++) for (let x = 0; x < cell; x++) if (px.get(n * cell + x, y)) return true; return false; };
      expect(acts.at(-1), 'nothing is drawn over it').toBe(crab);
      const flights = rocket.beats.filter(([, , y], i, all) => i > 0 && y < all[i - 1][2]); // on its way up
      expect(flights.length).toBeGreaterThan(20);
      for (const shell of [big0, big1]) {
        const opens = shell.beats.find((b, i, all) => shows(shell, b[3]) && !shows(shell, (all[i - 1] ?? all.at(-1)!)[3]))!;
        expect(shows(rocket, at(rocket.beats, opens[0])[3]), `${w}/${seed}: the rocket is gone once its shell is open`).toBe(false);
        expect(shows(rocket, at(rocket.beats, opens[0] - 60)[3]), `${w}/${seed}: and was there just before`).toBe(true);
        expect(opens[1] + shell.cell > 0 && opens[1] < w).toBe(true);
      }
      expect(new Set(crab.beats.map((b) => feet(crab, b)[0])).size, 'from the crate to the tube and back').toBeGreaterThan(30);
    }
  });

  it('at Lunar New Year: under the dragon, with its pole in its hand in each of the three drawings', async () => {
    const art = (await loadArt('lunar-new-year'))!;
    for (const seed of [1, 4, 8, 31]) {
      const strip = art.strip(501, seed), crab = crabOf(strip), dragon = strip.parts.filter((p) => p.type === 'frame');
      expect([dragon.length, new Set(dragon.map((p) => p.dur)).size]).toEqual([3, 1]);
      const loop = dragon[0].dur * 1000, one = loop / 3; // ms
      expect((crab.dur * 1000) % loop).toBe(0);
      for (const beat of crab.beats) {
        const [ms, x, y, n] = beat;
        expect(ms % one, 'the dragon changes when it does').toBe(0);
        const { px, x: dx, y: dy } = dragon.find(({ of }) => of === (ms % loop) / one)!;
        const pole = feet(crab, beat)[0] + 6; // the column its raised hand is in
        let end = px.h - 1, hand = 0;
        while (!px.get(pole - dx, end)) end--;
        while (crab.px.get(n * crab.cell + pole - x, hand) !== CLAY) hand++;
        expect(y + hand - (dy + end), `seed ${seed}, ${ms} ms: from the end of the pole to its hand`).toBe(0);
      }
    }
  });

  it('at Lunar New Year on a narrow street: the drum, and where there is none a walk', async () => {
    const art = (await loadArt('lunar-new-year'))!;
    const places = (w: number, seed: number) => { const crab = crabOf(art.strip(w, seed)); return new Set(crab.beats.map((beat) => feet(crab, beat)[0])).size; };
    for (const seed of [1, 2, 3, 4]) {
      expect(places(200, seed), 'on the drum it stays where it is').toBe(1);
      expect(crabOf(art.strip(200, seed)).y).toBeLessThan(crabOf(art.strip(501, seed)).y); // up there
      expect(places(120, seed)).toBeGreaterThan(8);
    }
  });

  it('at Christmas: up and down a ladder at the great fir, and there is one bauble at any time, in its hand or out of it', async () => {
    const art = (await loadArt('christmas'))!;
    for (const [w, seed] of [[110, 2], [501, 7], [1061, 5]]) {
      const strip = art.strip(w, seed), crab = crabOf(strip), [bauble] = strip.parts.filter((p) => p.type === 'act' && !isClawd(p)) as (Part & { cell: number; beats: Beat[] })[];
      const shows = (part: typeof crab, n: number) => { const seen = new Set<string>(); for (let y = 0; y < part.px.h; y++) for (let x = 0; x < part.cell; x++) { const c = part.px.get(n * part.cell + x, y); if (c) seen.add(c); } return seen; };
      const gold = [...shows(bauble, 0)][1]; // any colour of it that the crab has not
      expect([gold !== CLAY, shows(bauble, 1).size]).toEqual([true, 0]);
      let held = 0, loose = 0;
      for (const [ms] of [...crab.beats, ...bauble.beats]) {
        const inHand = shows(crab, at(crab.beats, ms)[3]).has(gold), out = at(bauble.beats, ms)[3] === 0;
        expect([ms, inHand !== out]).toEqual([ms, true]);
        if (inHand) held++; else loose++;
      }
      expect(held > 20 && loose > 20).toBe(true);
      const ys = crab.beats.map(([, , y]) => y);
      expect(Math.max(...ys) - Math.min(...ys)).toBe(28);
      const [mid] = feet(crab, crab.beats[0]), [bx, , bw] = strip.box;
      expect(mid > bx && mid < bx + bw).toBe(true); // at the tree
    }
  });
});
