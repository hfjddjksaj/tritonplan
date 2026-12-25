import { ART_MAX_W, ART_SCALE, BACKDROP_H, glassInk, readAppearance, sceneFit } from './look';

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

describe('sceneFit', () => {
  const TALL = 1200;
  /** How wide the scene comes out on screen, in CSS px. */
  const across = (cssWidth: number, windowHeight: number) => {
    const { artW, zoom } = sceneFit(cssWidth, windowHeight)!;
    return artW * ART_SCALE * zoom;
  };

  it('composes a scene at half the CSS width, within limits, in a window that is high enough', () => {
    expect([1002, 220, 5000].map((w) => sceneFit(w, TALL))).toEqual([
      { artW: 501, zoom: 1 }, { artW: 110, zoom: 1 }, { artW: 1600, zoom: 1 },
    ]);
    expect([219, 0].map((w) => sceneFit(w, TALL))).toEqual([null, null]);
  });

  it('shows it smaller the lower the window is, in steps, and more of it', () => {
    const at = (windowHeight: number) => sceneFit(1000, windowHeight);
    expect(at(900)).toEqual({ artW: 500, zoom: 1 });
    expect(at(899)).toEqual({ artW: 571, zoom: 0.875 });
    expect(at(768)).toEqual({ artW: 666, zoom: 0.75 }); // a 1366 x 768 screen, all of it
    expect(at(640)).toEqual({ artW: 800, zoom: 0.625 }); // and what a browser leaves of one
    expect(at(560)).toEqual({ artW: 1000, zoom: 0.5 });
    expect([at(300), at(0)]).toEqual([at(560), at(560)]); // one CSS px per art px is as small as it gets
    expect(sceneFit(139, 640)).toEqual({ artW: 111, zoom: 0.625 }); // too narrow a host for a scene of full size
  });

  it('never gives the far scenery a larger share of the calendar than in the tall window, down to the smallest size', () => {
    const share = (windowHeight: number) =>
      (BACKDROP_H * ART_SCALE * sceneFit(1000, windowHeight)!.zoom) / (windowHeight - 176); // 176: what is not calendar
    for (let h = 540; h <= 900; h++) expect(share(h), `${h} px`).toBeLessThanOrEqual(share(900));
    expect(share(900)).toBeCloseTo(0.54, 2);
    expect(share(640)).toBeGreaterThan(0.45);
  });

  it('reaches all the way across at every size, however wide the window', () => {
    for (const width of [358, 1002, 1599, 1601, 2200, 2801, ART_MAX_W * ART_SCALE]) {
      for (const height of [400, 560, 640, 720, 768, 900]) {
        expect(width - across(width, height), `${width} x ${height}`).toBeGreaterThanOrEqual(0);
        expect(width - across(width, height), `${width} x ${height}`).toBeLessThan(ART_SCALE);
      }
    }
  });
});
