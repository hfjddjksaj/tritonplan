import golden from './golden.json';
import { backSig, critterSig, particlesSig, stripSig } from './golden-sig';
import { art as autumn } from './autumn';
import { art as christmas } from './christmas';
import { art as lunarNewYear } from './lunar-new-year';
import { art as newYear } from './new-year';
import { art as spring } from './spring';
import { art as summer } from './summer';
import { art as winter } from './winter';

const ARTS = { winter, spring, summer, autumn, 'new-year': newYear, 'lunar-new-year': lunarNewYear, christmas };

// styles/skins.css has a rule for a sway of 1 px, a sway of 2 px and a loop of three drawings, and for no other: a
// piece with another value would stand still without a word. A skin that needs one must add the rule there.
it('every skin sways and loops only in ways the stylesheet has', () => {
  const amps = new Set<number | undefined>(), loops = new Set<number | undefined>();
  for (const [id, art] of Object.entries(ARTS)) {
    for (const key of Object.keys(golden.strips[id as keyof typeof ARTS])) {
      const [w, seed] = key.split('/').map(Number);
      for (const part of art.strip(w!, seed!).parts) {
        if (part.type === 'sway') amps.add(part.amp);
        if (part.type === 'frame') loops.add(part.n);
      }
    }
  }
  expect([...amps].sort()).toEqual([1, 2]);
  expect([...loops]).toEqual([3]);
});

describe.each(Object.keys(ARTS) as (keyof typeof ARTS)[])('%s matches the generator pixel for pixel', (id) => {
  const art = ARTS[id];

  it.each(Object.entries(golden.strips[id]))('strip %s', (key, want) => {
    const [w, seed] = key.split('/').map(Number);
    expect(stripSig(art.strip(w!, seed!))).toBe(want);
  });

  it.each(Object.entries(golden.backdrops[id]))('backdrop %s', (key, want) => {
    const [w, seed] = key.split('/').map(Number);
    expect(backSig(art.backdrop(w!, seed!))).toBe(want);
  });

  it('particles and creature', () => {
    expect(particlesSig(art.particles)).toBe(golden.particles[id]);
    expect(critterSig(art.critter)).toBe(golden.critters[id]);
  });

  it('is a function of (width, seed) alone', () => {
    expect(stripSig(art.strip(293, 9))).toBe(stripSig(art.strip(293, 9)));
  });

  it('keeps the landmark box inside the strip at any width', () => {
    for (const w of [110, 135, 169, 293, 421, 501, 741, 1061, 1600]) {
      const s = art.strip(w, 3);
      const [x, y, bw, bh] = s.box;
      expect(x >= 0 && y >= 0 && bw > 0 && bh > 0 && x + bw <= w && y + bh <= art.stripH).toBe(true);
      expect(s.px.h).toBe(art.stripH);
      expect(art.backdrop(w, 3).h).toBe(196);
    }
  });

  it('what crosses the scene comes from out of sight and leaves it at any width, and stands inside it when still', () => {
    for (const w of [110, 135, 169, 293, 421, 501, 741, 1061, 1600]) {
      for (const p of art.strip(w, 3).parts.filter((part) => part.type === 'cross')) {
        expect(p.x + p.from! + p.px.w).toBeLessThanOrEqual(0);
        expect(p.x + p.to!).toBeGreaterThanOrEqual(w);
        expect(p.x >= 0 && p.x + p.px.w <= w).toBe(true);
      }
    }
  });
});
