// Which skin a calendar day gets. A day is the device's local one (getFullYear / getMonth / getDate);
// nothing here reads the clock.

export type SeasonId = 'winter' | 'spring' | 'summer' | 'autumn';
export type HolidayId =
  | 'new-year' | 'laba' | 'little-new-year' | 'lunar-new-year' | 'lantern-festival' | 'longtaitou' | 'flower-festival'
  | 'april-fools' | 'sun-god' | 'mothers-day' | 'childrens-day' | 'dragon-boat' | 'fathers-day' | 'torch-festival' | 'qixi'
  | 'teachers-day' | 'mid-autumn' | 'double-ninth' | 'halloween' | 'thanksgiving' | 'christmas';
export type SkinId = SeasonId | HolidayId;
/** Automatic comes in three: the seasons alone, with the major holidays (`auto`, what an account starts with), with all of them. */
export type AutoPref = 'seasons' | 'auto' | 'all';
export type SkinPref = AutoPref | 'off' | SkinId;

export const SEASONS: readonly SeasonId[] = ['winter', 'spring', 'summer', 'autumn'];
export const AUTOMATIC: readonly AutoPref[] = ['seasons', 'auto', 'all'];

/* A day number is days since 1970-01-01, so that ± days is plain arithmetic whatever the clocks did in between. */
const dayNumber = (year: number, month: number, date: number) => Date.UTC(year, month - 1, date) / 86_400_000;
const dayOf = (day: Date) => dayNumber(day.getFullYear(), day.getMonth() + 1, day.getDate());
/** 0 is Sunday. */
const weekday = (n: number) => new Date(n * 86_400_000).getUTCDay();
const everyYear = (month: number, date: number) => (year: number) => dayNumber(year, month, date);
/** The nth such weekday of a month. */
const nth = (month: number, day: number, n: number) => (year: number) => {
  const first = dayNumber(year, month, 1);
  return first + ((day - weekday(first) + 7) % 7) + 7 * (n - 1);
};
/** A day that moves, looked up: 206 is February 6. A year without an entry has no such holiday. */
const dated = (days: Readonly<Record<number, number>>) => (year: number) =>
  days[year] === undefined ? undefined : dayNumber(year, Math.floor(days[year] / 100), days[year] % 100);

interface Holiday {
  name: string;
  on: (year: number) => number | undefined;
  /** How many days before the holiday its skin comes up, and how many after it stays. */
  before: number | ((day: number) => number);
  after: number;
  /** One of the few that `auto` shows too. Its days are its own; the others make room. */
  major?: true;
}

// In the order of the year. The lunar dates are the Hong Kong Observatory's.
const HOLIDAY: Record<HolidayId, Holiday> = {
  'new-year': { name: 'New Year', on: everyYear(1, 1), before: 3, after: 2, major: true },
  laba: {
    name: 'Laba Festival', before: 5, after: 1,
    on: dated({ 2027: 115, 2028: 104, 2029: 122, 2030: 111, 2031: 101, 2032: 120, 2033: 108, 2034: 127, 2035: 116 }),
  },
  'little-new-year': {
    name: 'Little New Year', before: 6, after: 0,
    on: dated({ 2027: 131, 2028: 120, 2029: 207, 2030: 127, 2031: 117, 2032: 205, 2033: 124, 2034: 212, 2035: 201 }),
  },
  'lunar-new-year': {
    name: 'Lunar New Year', before: 1, after: 6, major: true,
    on: dated({ 2027: 206, 2028: 126, 2029: 213, 2030: 203, 2031: 123, 2032: 211, 2033: 131, 2034: 219, 2035: 208 }),
  },
  'lantern-festival': {
    name: 'Lantern Festival', before: 3, after: 1,
    on: dated({ 2027: 220, 2028: 209, 2029: 227, 2030: 217, 2031: 206, 2032: 225, 2033: 214, 2034: 305, 2035: 222 }),
  },
  longtaitou: {
    name: 'Longtaitou', before: 5, after: 1,
    on: dated({ 2027: 309, 2028: 226, 2029: 316, 2030: 305, 2031: 222, 2032: 313, 2033: 302, 2034: 321, 2035: 311 }),
  },
  'flower-festival': {
    name: 'Flower Festival', before: 5, after: 1,
    on: dated({ 2027: 319, 2028: 307, 2029: 326, 2030: 315, 2031: 304, 2032: 323, 2033: 312, 2034: 331, 2035: 321 }),
  },
  'april-fools': { name: 'April Fools’ Day', on: everyYear(4, 1), before: 0, after: 0 },
  // From that week's Monday. Added each year once the student government announces the festival.
  'sun-god': { name: 'Sun God Festival', on: dated({ 2026: 502 }), before: (day) => (weekday(day) + 6) % 7, after: 0, major: true },
  'mothers-day': { name: 'Mother’s Day', on: nth(5, 0, 2), before: 5, after: 1 },
  'childrens-day': { name: 'Children’s Day', on: everyYear(6, 1), before: 5, after: 1 },
  'dragon-boat': {
    name: 'Dragon Boat Festival', before: 5, after: 1, major: true,
    on: dated({ 2027: 609, 2028: 528, 2029: 616, 2030: 605, 2031: 624, 2032: 612, 2033: 601, 2034: 620, 2035: 610 }),
  },
  'fathers-day': { name: 'Father’s Day', on: nth(6, 0, 3), before: 5, after: 1 },
  'torch-festival': {
    name: 'Torch Festival', before: 5, after: 1,
    on: dated({ 2027: 727, 2028: 814, 2029: 803, 2030: 724, 2031: 811, 2032: 730, 2033: 720, 2034: 808, 2035: 728 }),
  },
  qixi: {
    name: 'Qixi Festival', before: 5, after: 1,
    on: dated({ 2027: 808, 2028: 826, 2029: 816, 2030: 805, 2031: 824, 2032: 812, 2033: 801, 2034: 820, 2035: 810 }),
  },
  'teachers-day': { name: 'Teachers’ Day', on: everyYear(9, 10), before: 5, after: 1 },
  'mid-autumn': {
    name: 'Mid-Autumn', before: 3, after: 1, major: true,
    on: dated({ 2027: 915, 2028: 1003, 2029: 922, 2030: 912, 2031: 1001, 2032: 919, 2033: 908, 2034: 927, 2035: 916 }),
  },
  'double-ninth': {
    name: 'Double Ninth', before: 5, after: 1,
    on: dated({ 2027: 1008, 2028: 1026, 2029: 1016, 2030: 1005, 2031: 1024, 2032: 1012, 2033: 1001, 2034: 1020, 2035: 1009 }),
  },
  halloween: { name: 'Halloween', on: everyYear(10, 31), before: 6, after: 0, major: true },
  thanksgiving: { name: 'Thanksgiving', on: nth(11, 4, 4), before: 3, after: 3, major: true },
  christmas: { name: 'Christmas', on: everyYear(12, 25), before: 7, after: 1, major: true },
};

export const HOLIDAYS = Object.keys(HOLIDAY) as readonly HolidayId[];

export const SKIN_NAMES: Record<SkinId, string> = {
  winter: 'Winter',
  spring: 'Spring',
  summer: 'Summer',
  autumn: 'Autumn',
  ...(Object.fromEntries(HOLIDAYS.map((id) => [id, HOLIDAY[id].name])) as Record<HolidayId, string>),
};

/** At least this many days of plain season between two holidays, so that one does not run into the next. */
const REST = 2;
/** The days a holiday's skin is up, both ends included. */
interface Span { id: HolidayId; from: number; to: number }
const spans = new Map<number, Span[]>();
/**
 * The holidays of a year and the days each has. The major ones have theirs in full. Any other takes what those leave of
 * its own days, and sits a year out when it cannot have the holiday itself.
 */
function holidaysOf(year: number): Span[] {
  const known = spans.get(year);
  if (known) return known;
  const list: Span[] = [];
  const free = (n: number) => list.every(({ from, to }) => n < from - REST || n > to + REST);
  const settle = (id: HolidayId, inYear: number) => {
    const { on, before, after, major } = HOLIDAY[id], day = on(inYear);
    if (day === undefined || !(major || free(day))) return;
    const first = day - (typeof before === 'number' ? before : before(day)), last = day + after;
    let from = major ? first : day, to = major ? last : day;
    while (from > first && free(from - 1)) from--;
    while (to < last && free(to + 1)) to++;
    list.push({ id, from, to });
  };
  settle('new-year', year + 1); // which begins in this one
  for (const major of [true, undefined]) for (const id of HOLIDAYS) if (HOLIDAY[id].major === major) settle(id, year);
  spans.set(year, list);
  return list;
}

/** The season of a calendar day. (`seasonOf` in lib/terms.ts is about an academic term.) */
export function seasonOn(day: Date): SeasonId {
  const md = (day.getMonth() + 1) * 100 + day.getDate();
  if (md <= 319 || md >= 1221) return 'winter';
  if (md <= 620) return 'spring';
  if (md <= 921) return 'summer';
  return 'autumn';
}

function holidayOn(day: Date, pref: AutoPref): HolidayId | null {
  const n = dayOf(day), up = holidaysOf(day.getFullYear()).find(({ from, to }) => from <= n && n <= to);
  return up && (pref === 'all' || (pref === 'auto' && HOLIDAY[up.id].major)) ? up.id : null;
}

export const isAutomatic = (pref: SkinPref): pref is AutoPref => (AUTOMATIC as readonly string[]).includes(pref);
export const isHoliday = (id: SkinId): id is HolidayId => id in HOLIDAY;

export function toSkinPref(raw: unknown): SkinPref {
  const known: readonly unknown[] = [...AUTOMATIC, 'off', ...SEASONS, ...HOLIDAYS];
  return known.includes(raw) ? (raw as SkinPref) : 'auto';
}

/** The skin to draw on `day`, given the stored choice and the skins that have art. Null draws nothing. */
export function resolveSkin(pref: unknown, day: Date, available: ReadonlySet<SkinId>): SkinId | null {
  const choice = toSkinPref(pref);
  if (choice === 'off') return null;
  if (!isAutomatic(choice) && available.has(choice)) return choice;
  const holiday = holidayOn(day, isAutomatic(choice) ? choice : 'auto');
  if (holiday && available.has(holiday)) return holiday;
  const season = seasonOn(day);
  return available.has(season) ? season : null;
}
