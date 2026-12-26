// Which skins have art, and how to load it. Each skin's drawings are a chunk of their own, so a student downloads
// only the one on screen.
import type { SkinId } from '../calendar';
import type { SkinArt } from './types';

const ART: Partial<Record<SkinId, () => Promise<SkinArt>>> = {
  winter: () => import('./winter').then((m) => m.art),
  spring: () => import('./spring').then((m) => m.art),
  summer: () => import('./summer').then((m) => m.art),
  autumn: () => import('./autumn').then((m) => m.art),
  'new-year': () => import('./new-year').then((m) => m.art),
  laba: () => import('./laba').then((m) => m.art),
  'little-new-year': () => import('./little-new-year').then((m) => m.art),
  'lunar-new-year': () => import('./lunar-new-year').then((m) => m.art),
  'lantern-festival': () => import('./lantern-festival').then((m) => m.art),
  longtaitou: () => import('./longtaitou').then((m) => m.art),
  'flower-festival': () => import('./flower-festival').then((m) => m.art),
  'april-fools': () => import('./april-fools').then((m) => m.art),
  'sun-god': () => import('./sun-god').then((m) => m.art),
  'mothers-day': () => import('./mothers-day').then((m) => m.art),
  'childrens-day': () => import('./childrens-day').then((m) => m.art),
  'dragon-boat': () => import('./dragon-boat').then((m) => m.art),
  'fathers-day': () => import('./fathers-day').then((m) => m.art),
  'torch-festival': () => import('./torch-festival').then((m) => m.art),
  qixi: () => import('./qixi').then((m) => m.art),
  'teachers-day': () => import('./teachers-day').then((m) => m.art),
  'mid-autumn': () => import('./mid-autumn').then((m) => m.art),
  'double-ninth': () => import('./double-ninth').then((m) => m.art),
  halloween: () => import('./halloween').then((m) => m.art),
  thanksgiving: () => import('./thanksgiving').then((m) => m.art),
  christmas: () => import('./christmas').then((m) => m.art),
};

export const AVAILABLE: ReadonlySet<SkinId> = new Set(Object.keys(ART) as SkinId[]);

/** A skin's art, or null when it has none yet. Rejects when the chunk cannot be fetched. */
export function loadArt(skin: SkinId): Promise<SkinArt | null> {
  return ART[skin]?.() ?? Promise.resolve(null);
}
