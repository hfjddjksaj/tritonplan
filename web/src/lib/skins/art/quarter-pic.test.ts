import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Px } from './px';
import { quarterPic } from './quarter-pic';

const YEARS = Array.from({ length: 13 }, (_, i) => String(15 + i)); // 2015 to 2027
const TERMS = ['WI', 'SP', 'S1', 'S2', 'FA'];
const sig = (px: Px) => createHash('sha256').update(px.rgba()).digest('hex');
/** How much of the picture is another colour, 0 to 1. */
const apart = (a: Px, b: Px) => a.d.filter((c, i) => c !== b.d[i]).length / a.d.length;

describe('a quarter as a small picture', () => {
  it.each(TERMS)('%s: a whole picture of its own for every year from 2015 to 2027, the same whenever it is drawn', (term) => {
    const pics = YEARS.map((year) => quarterPic(term + year));
    for (const px of pics) {
      expect([px.w, px.h]).toEqual([56, 40]);
      expect(px.d.every((c) => /^#[0-9a-f]{6}$/i.test(c ?? ''))).toBe(true); // nothing shows through
      expect(new Set(px.d).size).toBeGreaterThan(12); // the sky, the ground and something on it
    }
    expect(new Set(pics.map(sig)).size).toBe(YEARS.length);
    expect(YEARS.map((year) => sig(quarterPic(term + year)))).toEqual(pics.map(sig));
    // two years that lie over each other in the album
    for (let i = 1; i < pics.length; i++) expect(apart(pics[i - 1], pics[i]), term + YEARS[i]).toBeGreaterThan(0.15);
  });

  it('tells one year and one Summer session from the other', () => {
    expect(apart(quarterPic('WI26'), quarterPic('WI27'))).toBeGreaterThan(0.2);
    expect(apart(quarterPic('S126'), quarterPic('S226'))).toBeGreaterThan(0.2);
  });

  // The album was approved with these. Like golden.json, they pin every pixel, and the skins' pieces with them.
  it('is the picture on the approved drawings', () => {
    const drawn = {
      WI26: '4c16d807e19a', WI27: '4011bc4b1e65', SP26: '32c0a0c344c2', S125: '043889a22f2e',
      S126: '6c818dd417b9', S226: 'c17776c7ca13', FA25: '568aaafc99a2', FA26: 'bc240a7f87bf',
    };
    expect(Object.fromEntries(Object.keys(drawn).map((code) => [code, sig(quarterPic(code)).slice(0, 12)]))).toEqual(drawn);
  });
});
