import { HOLIDAYS, SEASONS, resolveSkin, seasonOn, type SkinId } from './calendar';

const ALL = new Set<SkinId>([...SEASONS, ...HOLIDAYS]);
const d = (s: string) => {
  const [y, m, day] = s.split('-').map(Number);
  return new Date(y!, m! - 1, day!, 12);
};

const YEAR_2027: [string, string, SkinId][] = [
  ['01-01', '01-03', 'new-year'], ['01-04', '02-04', 'winter'], ['02-05', '02-12', 'lunar-new-year'], ['02-13', '03-19', 'winter'],
  ['03-20', '06-03', 'spring'], ['06-04', '06-10', 'dragon-boat'], ['06-11', '06-20', 'spring'],
  ['06-21', '09-11', 'summer'], ['09-12', '09-16', 'mid-autumn'], ['09-17', '09-21', 'summer'],
  ['09-22', '10-24', 'autumn'], ['10-25', '10-31', 'halloween'], ['11-01', '11-21', 'autumn'], ['11-22', '11-28', 'thanksgiving'],
  ['11-29', '12-17', 'autumn'], ['12-18', '12-26', 'christmas'], ['12-27', '12-28', 'winter'], ['12-29', '12-31', 'new-year'],
];
/** What the smaller holidays take of it when all of them are asked for. */
const SMALLER_2027: [string, string, SkinId][] = [
  ['01-10', '01-16', 'laba'], ['01-25', '01-31', 'little-new-year'], ['02-17', '02-21', 'lantern-festival'],
  ['03-04', '03-10', 'longtaitou'], ['03-14', '03-20', 'flower-festival'], ['04-01', '04-01', 'april-fools'],
  ['05-04', '05-10', 'mothers-day'], ['05-27', '06-01', 'childrens-day'], ['06-15', '06-21', 'fathers-day'],
  ['07-22', '07-28', 'torch-festival'], ['08-03', '08-09', 'qixi'], ['10-03', '10-09', 'double-ninth'],
];

it('gives every day of 2027 the skin the table says, with each kind of Automatic', () => {
  const pad = (n: number) => String(n).padStart(2, '0');
  let walked = 0;
  for (let day = new Date(2027, 0, 1, 12); day.getFullYear() === 2027; day.setDate(day.getDate() + 1)) {
    const md = `${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
    const on = (table: typeof YEAR_2027) => table.filter(([from, to]) => from <= md && md <= to);
    expect([on(YEAR_2027).length, on(SMALLER_2027).length <= 1], md).toEqual([1, true]);
    const [[, , usual]] = on(YEAR_2027);
    expect(['seasons', 'auto', 'all'].map((pref) => resolveSkin(pref, day, ALL)), md)
      .toEqual([seasonOn(day), usual, on(SMALLER_2027)[0]?.[2] ?? usual]);
    walked++;
  }
  expect(walked).toBe(365);
});

it('in any year, two holidays have at least two days of season between them, and the major ones all of their days', () => {
  const seasons: readonly string[] = SEASONS;
  for (let year = 2027; year <= 2035; year++) {
    let was = '', plain = 9, majors = 0;
    const seen = new Set<string>();
    for (let day = new Date(year, 0, 1, 12); day.getFullYear() === year; day.setDate(day.getDate() + 1)) {
      const skin = resolveSkin('all', day, ALL)!, usual = resolveSkin('auto', day, ALL)!, what = `${year}-${day.getMonth() + 1}-${day.getDate()}`;
      if (!seasons.includes(usual)) { majors++; expect(skin, what).toBe(usual); }
      if (seasons.includes(skin)) plain++;
      else if (skin !== was) {
        expect(plain, `${what}: ${skin} after ${was}`).toBeGreaterThanOrEqual(2);
        plain = 0;
        seen.add(skin);
      }
      was = skin;
    }
    // New Year 6, Lunar New Year 8, Dragon Boat 7, Mid-Autumn 5, Halloween 7, Thanksgiving 7, Christmas 9; no Sun God yet
    expect(majors, String(year)).toBe(49);
    expect(seen.size, `${year}: how many are shown`).toBeGreaterThanOrEqual(16);
  }
});

it('winter starts on December 21, which the holidays hide in the year above', () => {
  expect([seasonOn(d('2027-12-20')), seasonOn(d('2027-12-21'))]).toEqual(['autumn', 'winter']);
});

// The dates themselves, from the almanac and from the festival's announcement, with the days before and after each
// that its skin shows: an anchor one day off moves an end of its window.
const LUNAR: [SkinId, number, number, string[]][] = [
  ['laba', 5, 1, ['2027-01-15', '2029-01-22', '2030-01-11', '2032-01-20', '2034-01-27', '2035-01-16']], // else New Year is in its way
  ['little-new-year', 6, 0, ['2027-01-31', '2028-01-20', '2029-02-07', '2030-01-27', '2031-01-17', '2032-02-05', '2033-01-24', '2034-02-12', '2035-02-01']],
  ['lunar-new-year', 1, 6, ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03', '2031-01-23', '2032-02-11', '2033-01-31', '2034-02-19', '2035-02-08']],
  ['lantern-festival', 3, 1, ['2027-02-20', '2028-02-09', '2029-02-27', '2030-02-17', '2031-02-06', '2032-02-25', '2033-02-14', '2034-03-05', '2035-02-22']],
  ['longtaitou', 5, 1, ['2027-03-09', '2028-02-26', '2029-03-16', '2030-03-05', '2031-02-22', '2032-03-13', '2033-03-02', '2034-03-21', '2035-03-11']],
  ['flower-festival', 5, 1, ['2027-03-19', '2028-03-07', '2029-03-26', '2030-03-15', '2031-03-04', '2032-03-23', '2033-03-12', '2034-03-31', '2035-03-21']],
  ['dragon-boat', 5, 1, ['2027-06-09', '2028-05-28', '2029-06-16', '2030-06-05', '2031-06-24', '2032-06-12', '2033-06-01', '2034-06-20', '2035-06-10']],
  ['torch-festival', 5, 1, ['2027-07-27', '2028-08-14', '2029-08-03', '2030-07-24', '2031-08-11', '2032-07-30', '2033-07-20', '2034-08-08', '2035-07-28']],
  ['qixi', 5, 1, ['2027-08-08', '2028-08-26', '2029-08-16', '2030-08-05', '2031-08-24', '2032-08-12', '2033-08-01', '2034-08-20', '2035-08-10']],
  ['mid-autumn', 3, 1, ['2027-09-15', '2028-10-03', '2029-09-22', '2030-09-12', '2031-10-01', '2032-09-19', '2033-09-08', '2034-09-27', '2035-09-16']],
  ['double-ninth', 5, 1, ['2027-10-08', '2029-10-16', '2030-10-05', '2032-10-12', '2033-10-01', '2034-10-20', '2035-10-09']], // else Halloween is
];
it.each([
  ...LUNAR.flatMap(([skin, before, after, days]) => days.map((day) => [skin, day, before, after] as const)),
  ['sun-god', '2026-05-02', 5, 0] as const,
  ['mothers-day', '2027-05-09', 5, 1] as const, ['mothers-day', '2028-05-14', 5, 1] as const,
  ['fathers-day', '2027-06-20', 5, 1] as const, ['fathers-day', '2028-06-18', 5, 1] as const,
  ['thanksgiving', '2027-11-25', 3, 3] as const, ['thanksgiving', '2028-11-23', 3, 3] as const,
])('%s is on %s, from %i days before it to %i after', (skin, day, before, after) => {
  const on = (offset: number) => {
    const at = d(day);
    at.setDate(at.getDate() + offset);
    return resolveSkin('all', at, ALL);
  };
  expect(on(0)).toBe(skin);
  expect([on(-before), on(after)]).toEqual([skin, skin]);
  expect([on(-before - 1), on(after + 1)]).not.toContain(skin);
});

it('makes room for a major holiday, or sits the year out', () => {
  const all = (day: string) => resolveSkin('all', d(day), ALL);
  // The Dragon Boat Festival of 2028 is on May 28, up to the 29th: Children's Day starts two days late.
  expect(['2028-05-29', '2028-05-30', '2028-05-31', '2028-06-01', '2028-06-02'].map(all)).toEqual(['dragon-boat', 'spring', 'spring', 'childrens-day', 'childrens-day']);
  // In 2027 Teachers' Day is two days before Mid-Autumn's first; in 2028 there is half a month between them.
  expect([all('2027-09-10'), all('2028-09-10')]).toEqual(['summer', 'teachers-day']);
});

it('a year with no anchor has no such holiday', () => {
  expect(resolveSkin('auto', d('2040-02-10'), ALL)).toBe('winter');
  expect(resolveSkin('auto', d('2027-05-01'), ALL)).toBe('spring');
});

it('Sun God week is Monday to the day', () => {
  for (const s of ['2026-04-27', '2026-05-02']) expect(resolveSkin('auto', d(s), ALL)).toBe('sun-god');
  for (const s of ['2026-04-26', '2026-05-03']) expect(resolveSkin('auto', d(s), ALL)).toBe('spring');
});

it('a holiday without art falls back to the season', () => {
  const some = new Set(ALL);
  some.delete('halloween');
  expect(resolveSkin('auto', d('2027-10-28'), some)).toBe('autumn');
  expect(resolveSkin('halloween', d('2027-07-01'), some)).toBe('summer');
});

it('a picked skin stays; off draws nothing; nonsense is Automatic', () => {
  expect(resolveSkin('spring', d('2027-12-25'), ALL)).toBe('spring');
  expect(resolveSkin('off', d('2027-12-25'), ALL)).toBeNull();
  expect(resolveSkin('laba', d('2027-12-25'), ALL)).toBe('laba');
  for (const v of [undefined, null, 7, 'snow', '']) expect(resolveSkin(v, d('2027-12-25'), ALL)).toBe('christmas');
});

it('reads the local day at both ends of it', () => {
  expect(resolveSkin('auto', new Date(2027, 1, 5, 0, 0, 1), ALL)).toBe('lunar-new-year');
  expect(resolveSkin('auto', new Date(2027, 1, 12, 23, 59, 59), ALL)).toBe('lunar-new-year');
  expect(resolveSkin('auto', new Date(2027, 1, 13, 0, 0, 1), ALL)).toBe('winter');
});
