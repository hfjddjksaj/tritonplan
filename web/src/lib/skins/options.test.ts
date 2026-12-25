import { describe, expect, it } from 'vitest';
import { AVAILABLE } from './art';
import { SKIN_OPTIONS, skinOptions } from './options';

const listed = (options: ReturnType<typeof skinOptions>) =>
  options.map((o) => [o.value, o.label, !!o.divider, !!o.faint]);

describe('skinOptions', () => {
  it('lists Automatic, the seasons, the holidays that have art and Off, a divider above each group', () => {
    expect(listed(skinOptions(new Set(['winter', 'spring', 'summer', 'autumn', 'lunar-new-year'])))).toEqual([
      ['auto', 'Automatic', false, false],
      ['winter', 'Winter', true, false],
      ['spring', 'Spring', false, false],
      ['summer', 'Summer', false, false],
      ['autumn', 'Autumn', false, false],
      ['lunar-new-year', 'Lunar New Year', true, false],
      ['off', 'Off', true, true],
    ]);
  });

  it('keeps the seasons and the holidays in their own order, whatever order the art comes in', () => {
    expect(listed(skinOptions(new Set(['christmas', 'halloween', 'autumn', 'new-year', 'spring'])))).toEqual([
      ['auto', 'Automatic', false, false],
      ['spring', 'Spring', true, false],
      ['autumn', 'Autumn', false, false],
      ['new-year', 'New Year', true, false],
      ['halloween', 'Halloween', false, false],
      ['christmas', 'Christmas', false, false],
      ['off', 'Off', true, true],
    ]);
  });

  it('SKIN_OPTIONS is the list for the skins this version can draw', () => {
    expect(SKIN_OPTIONS).toEqual(skinOptions(AVAILABLE));
    expect(SKIN_OPTIONS.map((o) => o.value).filter((v) => v !== 'auto' && v !== 'off').sort()).toEqual([...AVAILABLE].sort());
  });
});
