import { describe, expect, it } from 'vitest';
import { art as summer } from './art/summer';
import { art as winter } from './art/winter';
import { particleCount, scatter } from './field';
import { PARTICLES } from './look';

describe('particleCount', () => {
  it('goes by area, within its bounds, and is 0 without one', () => {
    expect([
      particleCount(1002, 729),
      particleCount(338, 600),
      particleCount(0, 600),
      particleCount(200, 200),
      particleCount(4000, 3000),
    ]).toEqual([41, 11, 0, 8, 90]);
  });
});

describe('scatter', () => {
  it('throws the same dice as the mockup', () => {
    const f = scatter(winter.particles, 7, 1002, 729, 40);
    expect(f).toHaveLength(40);
    expect(f.slice(0, 3).map(({ px, ...s }) => ({ ...s, w: px.w, h: px.h }))).toEqual([
      { x: 21.78, y: 1.41, o: 0.81, mode: 'fall', dur: 37.9, delay: -1.9, sway: 3.3, swayDelay: -1.8, w: 1, h: 1 },
      { x: 79.22, y: 63.48, o: 0.91, mode: 'fall', dur: 39.1, delay: -24.5, sway: 4.4, swayDelay: 0, w: 7, h: 7 },
      { x: 75.73, y: 2.79, o: 0.77, mode: 'fall', dur: 31.1, delay: -2, sway: 6.9, swayDelay: -3.9, w: 3, h: 3 },
    ]);
  });

  it('scatters as many as the area takes unless told otherwise', () => {
    expect(scatter(winter.particles, 7, 1002, 729)).toHaveLength(particleCount(1002, 729));
    expect(scatter(winter.particles, 7, 0, 729)).toEqual([]);
  });

  it(`keeps every pair ${PARTICLES.gap} px apart`, () => {
    const [w, h] = [1002, 729];
    const at = scatter(winter.particles, 7, w, h, 90).map((s) => [(s.x / 100) * w, (s.y / 100) * h]);
    expect(at.length).toBeGreaterThan(1); // with fewer there is no pair to speak of
    let closest = Infinity;
    for (let i = 0; i < at.length; i++)
      for (let j = 0; j < i; j++) closest = Math.min(closest, Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]));
    // x and y are rounded to a hundredth of a percent, about a tenth of a pixel here.
    expect(closest).toBeGreaterThan(PARTICLES.gap - 0.2);
  });

  it('twinkling specks have no fall time', () => {
    const f = scatter(summer.particles, 5, 1002, 729, 40);
    expect(f[0]).toMatchObject({ mode: 'twinkle', dur: 0, delay: 0 });
    for (const s of f.filter((s) => s.mode !== 'fall')) expect([s.dur, s.delay]).toEqual([0, 0]);
  });
});
