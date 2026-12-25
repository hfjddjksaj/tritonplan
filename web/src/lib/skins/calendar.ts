// Which skin a calendar day gets. A day is the device's local one (getFullYear / getMonth / getDate);
// nothing here reads the clock.

export type SeasonId = 'winter' | 'spring' | 'summer' | 'autumn';
export type HolidayId = 'new-year' | 'lunar-new-year' | 'sun-god' | 'mid-autumn' | 'halloween' | 'christmas';
export type SkinId = SeasonId | HolidayId;
export type SkinPref = 'auto' | 'off' | SkinId;

export const SEASONS: readonly SeasonId[] = ['winter', 'spring', 'summer', 'autumn'];
/** Also the order windows are tried in: the first one that covers the day wins. */
export const HOLIDAYS: readonly HolidayId[] = ['new-year', 'lunar-new-year', 'sun-god', 'mid-autumn', 'halloween', 'christmas'];

export const SKIN_NAMES: Record<SkinId, string> = {
  winter: 'Winter',
  spring: 'Spring',
  summer: 'Summer',
  autumn: 'Autumn',
  'new-year': 'New Year',
  'lunar-new-year': 'Lunar New Year',
  'sun-god': 'Sun God Festival',
  'mid-autumn': 'Mid-Autumn',
  halloween: 'Halloween',
  christmas: 'Christmas',
};

// The dates that move, as month * 100 + day by year. A year without an entry has no such holiday.
const LUNAR_NEW_YEAR: Readonly<Record<number, number>> = {
  2027: 206, 2028: 126, 2029: 213, 2030: 203, 2031: 123, 2032: 211, 2033: 131, 2034: 219, 2035: 208,
};
const MID_AUTUMN: Readonly<Record<number, number>> = {
  2027: 915, 2028: 1003, 2029: 922, 2030: 912, 2031: 1001, 2032: 919, 2033: 908, 2034: 927, 2035: 916,
};
// Added each year once the student government announces the festival.
const SUN_GOD: Readonly<Record<number, number>> = { 2026: 502 };

/** Days since 1970-01-01, so that ± days is plain arithmetic whatever the clocks did in between. */
const dayNumber = (year: number, monthIndex: number, date: number) => Date.UTC(year, monthIndex, date) / 86_400_000;
const monthDay = (day: Date) => (day.getMonth() + 1) * 100 + day.getDate();

/** Whether `day` lies within the window that `span` draws around this year's anchor day. */
function nearAnchor(day: Date, anchors: Readonly<Record<number, number>>, span: (anchor: number) => [number, number]): boolean {
  const year = day.getFullYear();
  const md = anchors[year];
  if (md === undefined) return false;
  const [from, to] = span(dayNumber(year, Math.floor(md / 100) - 1, md % 100));
  const today = dayNumber(year, day.getMonth(), day.getDate());
  return from <= today && today <= to;
}

// getUTCDay of a day number: 0 is Sunday, so this steps back to the week's Monday.
const mondayOf = (n: number) => n - ((new Date(n * 86_400_000).getUTCDay() + 6) % 7);

const IN_WINDOW: Record<HolidayId, (day: Date) => boolean> = {
  'new-year': (day) => monthDay(day) >= 1229 || monthDay(day) <= 103,
  'lunar-new-year': (day) => nearAnchor(day, LUNAR_NEW_YEAR, (first) => [first - 1, first + 6]),
  'sun-god': (day) => nearAnchor(day, SUN_GOD, (festival) => [mondayOf(festival), festival]),
  'mid-autumn': (day) => nearAnchor(day, MID_AUTUMN, (moon) => [moon - 3, moon + 1]),
  halloween: (day) => monthDay(day) >= 1025 && monthDay(day) <= 1031,
  christmas: (day) => monthDay(day) >= 1218 && monthDay(day) <= 1226,
};

/** The season of a calendar day. (`seasonOf` in lib/terms.ts is about an academic term.) */
export function seasonOn(day: Date): SeasonId {
  const md = monthDay(day);
  if (md <= 319 || md >= 1221) return 'winter';
  if (md <= 620) return 'spring';
  if (md <= 921) return 'summer';
  return 'autumn';
}

function holidayOf(day: Date): HolidayId | null {
  return HOLIDAYS.find((id) => IN_WINDOW[id](day)) ?? null;
}

export function toSkinPref(raw: unknown): SkinPref {
  const known: readonly unknown[] = ['auto', 'off', ...SEASONS, ...HOLIDAYS];
  return known.includes(raw) ? (raw as SkinPref) : 'auto';
}

/** The skin to draw on `day`, given the stored choice and the skins that have art. Null draws nothing. */
export function resolveSkin(pref: unknown, day: Date, available: ReadonlySet<SkinId>): SkinId | null {
  const choice = toSkinPref(pref);
  if (choice === 'off') return null;
  if (choice !== 'auto' && available.has(choice)) return choice;
  const holiday = holidayOf(day);
  if (holiday && available.has(holiday)) return holiday;
  const season = seasonOn(day);
  return available.has(season) ? season : null;
}
