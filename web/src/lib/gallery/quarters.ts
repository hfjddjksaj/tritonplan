/** What the gallery makes of a quarter's code ('FA26'), beyond its name and its place in time (shared/src/gallery.ts). */
import { isUploadQuarter, parseQuarter, quarterLabel } from '@triton/shared';
import type { SeasonId } from '../skins/calendar';

const SEASON: Record<string, SeasonId> = { WI: 'winter', SP: 'spring', FA: 'autumn' };

/** The season a quarter wears. Not `seasonOn`: a Fall quarter ends in the snow, and is all maples here. */
export const seasonOfQuarter = (code: string): SeasonId => SEASON[code.slice(0, 2)] ?? 'summer';

/** 'Fall' of FA26, for where the year stands beside it. */
export const seasonName = (code: string): string => quarterLabel(code).replace(/ \d+$/, '');

export type SeasonColumn = 'FA' | 'WI' | 'SP' | 'S1' | 'S2';
/** The order of a school year, which is the planner's too: Summer always last. */
const COLUMNS: SeasonColumn[] = ['FA', 'WI', 'SP', 'S1', 'S2'];
export const isSummer = (column: SeasonColumn): boolean => column === 'S1' || column === 'S2';

/** Quarters laid out by school year, the newest first. `cells`: a code for each column, or null. */
export interface YearTable { columns: SeasonColumn[]; years: { label: string; cells: (string | null)[] }[] }

/** Fall, Winter and Spring always have their column; a Summer session has one only if there is a quarter in it. */
export function schoolYears(codes: readonly string[]): YearTable {
  const had = new Set(codes);
  const columns = COLUMNS.filter((c) => !isSummer(c) || codes.some((code) => code.startsWith(c)));
  const starts = codes.flatMap((code) => {
    const q = parseQuarter(code);
    return q ? [q.season === 'FA' ? q.year : q.year - 1] : [];
  });
  return {
    columns,
    years: [...new Set(starts)].sort((a, b) => b - a).map((start) => {
      const [first, second] = [start, start + 1].map((year) => String(year).slice(2)) as [string, string];
      return {
        label: `${start}–${second}`,
        cells: columns.map((c) => c + (c === 'FA' ? first : second)).map((code) => (had.has(code) ? code : null)),
      };
    }),
  };
}

/** Every quarter one can add a file to. */
export function uploadYears(now: Date): YearTable {
  const all = Array.from({ length: 100 }, (_, year) => COLUMNS.map((c) => c + String(year).padStart(2, '0'))).flat();
  return schoolYears(all.filter((code) => isUploadQuarter(code, now)));
}

/** Which quarter it is about now, as far as the month tells. */
export function quarterOn(day: Date): string {
  const month = day.getMonth();
  const column = month < 3 ? 'WI' : month < 6 ? 'SP' : month < 7 ? 'S1' : month < 8 ? 'S2' : 'FA';
  return column + String(day.getFullYear()).slice(2);
}
