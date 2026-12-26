// The skins a student can choose from, as MenuSelect lists them.
import type { MenuOption } from '../../components/MenuSelect';
import { AVAILABLE } from './art';
import { HOLIDAYS, SEASONS, SKIN_NAMES, type AutoPref, type SkinId } from './calendar';

const AUTOMATIC: [AutoPref, string][] = [
  ['seasons', 'Automatic · Four Seasons'],
  ['auto', 'Automatic · Major Holidays'],
  ['all', 'Automatic · All Holidays'],
];

/** The three kinds of Automatic, the seasons, the holidays through the year, Off. A skin that has no art yet is left out. */
export function skinOptions(available: ReadonlySet<SkinId>): MenuOption[] {
  const group = (ids: readonly SkinId[]): MenuOption[] =>
    ids.filter((id) => available.has(id)).map((id, i) => ({ value: id, label: SKIN_NAMES[id], divider: i === 0 }));
  return [
    ...AUTOMATIC.map(([value, label]) => ({ value, label })),
    ...group(SEASONS),
    ...group(HOLIDAYS),
    { value: 'off', label: 'Off', divider: true, faint: true },
  ];
}

/** The one list, wherever a skin is picked. */
export const SKIN_OPTIONS = skinOptions(AVAILABLE);
