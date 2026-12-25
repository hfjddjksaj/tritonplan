import { artWidth, glassInk, readAppearance } from './look';

it('nothing stored is the default look', () => {
  expect(readAppearance(null)).toEqual({ skin: 'auto', glassFill: 0.52, glassBlur: 7, glassCustom: false });
});

it('stored values are kept inside the sliders', () => {
  expect(readAppearance({ skin: 'off', glassFill: 0.1, glassBlur: 99 }))
    .toEqual({ skin: 'off', glassFill: 0.3, glassBlur: 20, glassCustom: true });
  expect(readAppearance({ glassFill: 2, glassBlur: 7.6 })).toMatchObject({ glassFill: 1, glassBlur: 8 });
  expect(readAppearance({ glassBlur: 3 }).glassBlur).toBe(4);
});

it('a value that is not a finite number is the default', () => {
  expect(readAppearance({ skin: 5, glassFill: NaN, glassBlur: '7' } as never))
    .toEqual({ skin: 'auto', glassFill: 0.52, glassBlur: 7, glassCustom: false });
});

it('ink darkens as the glass clears', () => {
  expect(glassInk(1)).toEqual({ text: 0, tag: 0 });
  expect(glassInk(0.52).text).toBeCloseTo(26.4, 5);
  expect(glassInk(0.52).tag).toBeCloseTo(20.64, 5);
  expect(glassInk(0.3).text).toBeGreaterThan(glassInk(0.6).text);
});

it('composes a scene at half the CSS width, within limits', () => {
  expect([artWidth(1002), artWidth(219), artWidth(220), artWidth(5000), artWidth(0)])
    .toEqual([501, null, 110, 1600, null]);
});
