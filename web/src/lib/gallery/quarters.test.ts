import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { hexToRgb, hslToHex, rgbToHsl } from '../skins/art/px';
import { SEASONS } from '../skins/calendar';
import { seasonOfQuarter } from './quarters';

it('a quarter wears the season it is taught in, both Summer sessions the same one', () => {
  expect(['WI27', 'SP26', 'S126', 'S226', 'FA26'].map(seasonOfQuarter)).toEqual(['winter', 'spring', 'summer', 'summer', 'autumn']);
});

const tokens = readFileSync(join(import.meta.dirname, '../../styles/tokens.css'), 'utf8');
const token = (name: string) => new RegExp(`--${name}:\\s*([^;]+);`).exec(tokens)?.[1];
/** WCAG's, of an opaque colour written as #rrggbb. */
function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
};

it('each season has a colour that can be read as text', () => {
  expect(SEASONS.map((s) => token(`season-${s}`))).toEqual(['hsl(214 48% 44%)', 'hsl(336 52% 48%)', 'hsl(190 78% 29%)', 'hsl(22 78% 40%)']);
  for (const season of SEASONS) {
    const [h, s, l] = token(`season-${season}`)!.match(/\d+/g)!.map(Number);
    const hex = hslToHex(h, s / 100, l / 100);
    expect(Math.round(rgbToHsl(...hexToRgb(hex))[0])).toBe(h); // read as it was written
    expect(contrast(hex, token('surface')!), season).toBeGreaterThanOrEqual(4.5);
  }
});
