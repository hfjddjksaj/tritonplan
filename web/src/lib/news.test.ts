import { describe, expect, it } from 'vitest';
import { skinsNewsDue } from './news';

const inTime = new Date(2026, 11, 28);

describe('the skins announcement', () => {
  it('is due for an account that has neither closed it nor set its skin', () => {
    expect(skinsNewsDue({}, inTime)).toBe(true);
    expect(skinsNewsDue({ news: 'something-older' }, inTime)).toBe(true);
  });

  it('is not due once it was closed', () => {
    expect(skinsNewsDue({ news: 'skins' }, inTime)).toBe(false);
  });

  it.each([{ skin: 'off' }, { skin: 'winter' }, { glassFill: 0.6 }, { glassBlur: 9 }])(
    'is not due for someone who has already been to Appearance: %j',
    (prefs) => expect(skinsNewsDue(prefs, inTime)).toBe(false),
  );

  it('is due through January 31 and not after', () => {
    expect(skinsNewsDue({}, new Date(2027, 0, 31, 23, 59))).toBe(true);
    expect(skinsNewsDue({}, new Date(2027, 1, 1))).toBe(false);
  });
});
