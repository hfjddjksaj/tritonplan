/** What the gallery makes of a quarter's code ('FA26'), beyond its name and its place in time (shared/src/gallery.ts). */
import type { SeasonId } from '../skins/calendar';

const SEASON: Record<string, SeasonId> = { WI: 'winter', SP: 'spring', FA: 'autumn' };

/** The season a quarter wears. Not `seasonOn`: a Fall quarter ends in the snow, and is all maples here. */
export const seasonOfQuarter = (code: string): SeasonId => SEASON[code.slice(0, 2)] ?? 'summer';
