import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hexToRgb, hslToHex, rgbToHsl } from '../skins/art/px';
import { SEASONS } from '../skins/calendar';
import { quarterOn, schoolYears, seasonName, seasonOfQuarter, uploadYears } from './quarters';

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
  expect(SEASONS.map((s) => token(`season-${s}`))).toEqual(['hsl(214 48% 44%)', 'hsl(336 52% 48%)', 'hsl(190 78% 29%)', 'hsl(22 78% 39%)']);
  for (const season of SEASONS) {
    const [h, s, l] = token(`season-${season}`)!.match(/\d+/g)!.map(Number);
    const hex = hslToHex(h, s / 100, l / 100);
    expect(Math.round(rgbToHsl(...hexToRgb(hex))[0])).toBe(h); // read as it was written
    for (const ground of ['surface', 'canvas']) expect(contrast(hex, token(ground)!), `${season} on ${ground}`).toBeGreaterThanOrEqual(4.5);
  }
});

describe('quarters by school year', () => {
  it('begins with Fall, has Summer last, and the newest year on top', () => {
    expect(schoolYears(['FA25', 'WI26', 'SP26', 'S126', 'FA26'])).toEqual({
      columns: ['FA', 'WI', 'SP', 'S1'],
      years: [
        { label: '2026–27', cells: ['FA26', null, null, null] },
        { label: '2025–26', cells: ['FA25', 'WI26', 'SP26', 'S126'] },
      ],
    });
  });

  it('has no column for a Summer session nobody ever added to, and no row for a year with nothing in it', () => {
    expect(schoolYears(['WI27', 'SP24'])).toEqual({
      columns: ['FA', 'WI', 'SP'],
      years: [{ label: '2026–27', cells: [null, 'WI27', null] }, { label: '2023–24', cells: [null, null, 'SP24'] }],
    });
    expect(schoolYears(['S225', 'FA25']).columns).toEqual(['FA', 'WI', 'SP', 'S2']);
    expect(schoolYears([]).years).toEqual([]);
  });

  it('those one can add a file to: 2015 to next year', () => {
    const { columns, years } = uploadYears(new Date('2026-12-25T12:00:00Z'));
    expect(columns).toEqual(['FA', 'WI', 'SP', 'S1', 'S2']);
    expect(years).toHaveLength(14);
    expect(years[0]).toEqual({ label: '2027–28', cells: ['FA27', null, null, null, null] });
    expect(years[1]).toEqual({ label: '2026–27', cells: ['FA26', 'WI27', 'SP27', 'S127', 'S227'] });
    expect(years[13]).toEqual({ label: '2014–15', cells: [null, 'WI15', 'SP15', 'S115', 'S215'] });
  });

  it('beside its year a quarter goes by its season', () => {
    expect(['FA26', 'WI27', 'SP27', 'S127', 'S227'].map(seasonName)).toEqual(['Fall', 'Winter', 'Spring', 'Summer I', 'Summer II']);
  });

  it.each([
    ['2027-01-01', 'WI27'], ['2027-03-31', 'WI27'], ['2027-04-01', 'SP27'], ['2027-06-30', 'SP27'], ['2027-07-01', 'S127'],
    ['2027-08-10', 'S227'], ['2027-09-15', 'FA27'], ['2026-12-25', 'FA26'],
  ])('about %s it is %s', (day, code) => {
    expect(quarterOn(new Date(`${day}T12:00:00`))).toBe(code);
  });
});
