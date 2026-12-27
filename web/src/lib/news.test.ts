import { describe, expect, it } from 'vitest';
import { newsDue } from './news';

const inTime = new Date(2026, 11, 28);
const both = ['skins', 'gallery'];

describe('what is new', () => {
  it('starts at the skins, for an account that has neither closed it nor set its skin', () => {
    expect(newsDue({}, true, inTime)).toEqual({ pages: both, first: 'skins' });
    expect(newsDue({ news: 'something-older' }, true, inTime)).toEqual({ pages: both, first: 'skins' });
  });

  it('starts at the gallery for who has closed the skins’, and keeps that page to leaf back to', () => {
    expect(newsDue({ news: 'skins' }, true, inTime)).toEqual({ pages: both, first: 'gallery' });
  });

  it.each([{ skin: 'off' }, { skin: 'winter' }, { glassFill: 0.6 }, { glassBlur: 9 }])(
    'so it does for someone who has already been to Appearance: %j',
    (prefs) => {
      expect(newsDue(prefs, true, inTime)).toEqual({ pages: both, first: 'gallery' });
      expect(newsDue(prefs, false, inTime)).toBeNull();
    },
  );

  it('is nothing once it was closed with the gallery in it', () => {
    expect(newsDue({ news: 'gallery' }, true, inTime)).toBeNull();
    expect(newsDue({ news: 'gallery' }, false, inTime)).toBeNull();
  });

  it('without a gallery is the skins alone', () => {
    expect(newsDue({}, false, inTime)).toEqual({ pages: ['skins'], first: 'skins' });
    expect(newsDue({ news: 'skins' }, false, inTime)).toBeNull();
  });

  it('is due through January 31 and not after', () => {
    expect(newsDue({}, true, new Date(2027, 0, 31, 23, 59))).not.toBeNull();
    expect(newsDue({}, true, new Date(2027, 1, 1))).toBeNull();
  });
});
