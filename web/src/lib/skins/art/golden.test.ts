import golden from './golden.json';
import { backSig, critterSig, particlesSig, stripSig } from './golden-sig';
import { art as autumn } from './autumn';
import { art as lunarNewYear } from './lunar-new-year';
import { art as spring } from './spring';
import { art as summer } from './summer';
import { art as winter } from './winter';

const ARTS = { winter, spring, summer, autumn, 'lunar-new-year': lunarNewYear };

describe.each(['winter', 'spring', 'summer', 'autumn', 'lunar-new-year'] as const)('%s matches the generator pixel for pixel', (id) => {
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
});
