// The numbers of the seasonal look, and stored appearance preferences turned into the values the app uses.
import type { UserPrefs } from '@triton/shared';
import { toSkinPref, type SkinPref } from './calendar';

export const ART_SCALE = 2; // CSS px per art px, in a scene of full size
export const ART_MIN_W = 110, ART_MAX_W = 1600; // art px a scene is composed at
export const BACKDROP_H = 196; // art px
// A scene has its full size in a window `fullAt` CSS px high, and shrinks with the calendar in a lower one: a window
// has `around` px of bars and margins that are not calendar. Whole eighths, and never less than one CSS px per art px.
export const SCENE = { fullAt: 900, around: 176, zoomStep: 1 / 8, zoomMin: 1 / 2 } as const;
export const LAYER_OPACITY = { backdrop: 0.6, strip: 0.55, particles: 1, critter: 0.6 } as const;
export const PARTICLES = { area: 18_000, min: 8, max: 90, gap: 44 } as const; // one per `area` CSS px², `gap` px apart
// From blurMin up, a block's words stay above the design's readability line at every fill, over every skin.
export const GLASS = { fill: 0.52, blur: 7, fillMin: 0.3, fillMax: 1, blurMin: 4, blurMax: 20 } as const;
// % black mixed into a course block's text per unit of transparency.
const INK = { text: 55, tag: 43 } as const;

export interface Appearance { skin: SkinPref; glassFill: number; glassBlur: number; glassCustom: boolean }

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

/** Stored preferences made usable: an unusable value is the default, an out-of-range one is clamped. */
export function readAppearance(prefs: UserPrefs | null | undefined): Appearance {
  const { skin, glassFill, glassBlur } = prefs ?? {};
  return {
    skin: toSkinPref(skin),
    glassFill: finite(glassFill) ? clamp(glassFill, GLASS.fillMin, GLASS.fillMax) : GLASS.fill,
    glassBlur: finite(glassBlur) ? Math.round(clamp(glassBlur, GLASS.blurMin, GLASS.blurMax)) : GLASS.blur,
    glassCustom: finite(glassFill) || finite(glassBlur),
  };
}

/** How much black to mix into a course block's text at this fill: the clearer the glass, the darker the ink. */
export function glassInk(fill: number): { text: number; tag: number } {
  return { text: round2(INK.text * (1 - fill)), tag: round2(INK.tag * (1 - fill)) };
}

/**
 * How a scene fits a host this wide in a window this high: the width to compose it at, in art px, and how large it is
 * then shown (1: ART_SCALE CSS px per art px). Null when the space is too narrow to draw one.
 *
 * The far scenery is over half as high as the calendar in the window the boards were drawn for. A low window (a small
 * laptop, a phone) leaves the calendar less, and the scene shrinks as a whole to keep to that share of it.
 */
export function sceneFit(cssWidth: number, windowHeight: number): { artW: number; zoom: number } | null {
  const { fullAt, around, zoomStep, zoomMin } = SCENE;
  const share = (windowHeight - around) / (fullAt - around);
  // Composed at ART_MAX_W it must still reach all the way across.
  const fills = Math.ceil(cssWidth / (ART_MAX_W * ART_SCALE) / zoomStep) * zoomStep;
  const zoom = clamp(Math.floor(share / zoomStep) * zoomStep, clamp(fills, zoomMin, 1), 1);
  const width = Math.floor(cssWidth / (ART_SCALE * zoom));
  return width >= ART_MIN_W ? { artW: Math.min(width, ART_MAX_W), zoom } : null;
}
