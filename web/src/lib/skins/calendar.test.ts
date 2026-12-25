import { HOLIDAYS, SEASONS, resolveSkin, type SkinId } from './calendar';

const ALL = new Set<SkinId>([...SEASONS, ...HOLIDAYS]);
const d = (s: string) => {
  const [y, m, day] = s.split('-').map(Number);
  return new Date(y!, m! - 1, day!, 12);
};

const YEAR_2027: [string, string, SkinId][] = [
  ['01-01', '01-03', 'new-year'], ['01-04', '02-04', 'winter'], ['02-05', '02-12', 'lunar-new-year'], ['02-13', '03-19', 'winter'],
  ['03-20', '06-20', 'spring'], ['06-21', '09-11', 'summer'], ['09-12', '09-16', 'mid-autumn'], ['09-17', '09-21', 'summer'],
  ['09-22', '10-24', 'autumn'], ['10-25', '10-31', 'halloween'], ['11-01', '12-17', 'autumn'], ['12-18', '12-26', 'christmas'],
  ['12-27', '12-28', 'winter'], ['12-29', '12-31', 'new-year'],
];

it('gives every day of 2027 the skin the table says', () => {
  const pad = (n: number) => String(n).padStart(2, '0');
  let walked = 0;
  for (let day = new Date(2027, 0, 1, 12); day.getFullYear() === 2027; day.setDate(day.getDate() + 1)) {
    const md = `${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
    const rows = YEAR_2027.filter(([from, to]) => from <= md && md <= to);
    expect(rows, md).toHaveLength(1);
    expect(resolveSkin('auto', day, ALL), md).toBe(rows[0]![2]);
    walked++;
  }
  expect(walked).toBe(365);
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
  for (const v of [undefined, null, 7, 'snow', '']) expect(resolveSkin(v, d('2027-12-25'), ALL)).toBe('christmas');
});

it('reads the local day at both ends of it', () => {
  expect(resolveSkin('auto', new Date(2027, 1, 5, 0, 0, 1), ALL)).toBe('lunar-new-year');
  expect(resolveSkin('auto', new Date(2027, 1, 12, 23, 59, 59), ALL)).toBe('lunar-new-year');
  expect(resolveSkin('auto', new Date(2027, 1, 13, 0, 0, 1), ALL)).toBe('winter');
});
