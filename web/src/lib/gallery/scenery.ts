/** Which scenery stands behind a page. */
import type { SeasonId } from '../skins/calendar';
import { seasonOfQuarter } from './quarters';
import type { GalleryRoute } from './routes';

/**
 * null: none. 'strip': today's ground alone, at the foot of the page's heading. Otherwise the whole scene at the bottom of
 * the window: of that quarter's season, or today's skin where `quarter` is null. While it is undefined nobody knows yet,
 * and what stands there stays.
 */
export type Scenery = { quarter: string | null | undefined } | 'strip' | null;

/**
 * `said`: which quarter the page shows, from the page itself where its address does not tell (`useSceneryOf`). That is a
 * file's, and a course's that is not at one of its quarters yet. One that turns out to have none says null, whatever its
 * address says.
 */
export function sceneryOf(route: GalleryRoute, said: string | null | undefined, phone: boolean): Scenery {
  switch (route.page) {
    case 'home':
      return phone ? 'strip' : { quarter: null };
    case 'upload':
      return { quarter: null };
    case 'uploads':
      return phone ? null : { quarter: null }; // a list alone, on a page of its own
    case 'course':
      return { quarter: said === null ? null : route.quarter ?? said };
    case 'file':
      return phone ? null : { quarter: said };
    case 'review':
      return null;
  }
}

/** The season a page has instead of today's skin, or null. */
export const seasonShown = (scenery: Scenery): SeasonId | null =>
  scenery && scenery !== 'strip' && scenery.quarter ? seasonOfQuarter(scenery.quarter) : null;
