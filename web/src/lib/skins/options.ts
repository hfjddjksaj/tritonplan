// The skins a student can choose from, as MenuSelect lists them.
import type { MenuOption } from '../../components/MenuSelect';
import { AVAILABLE } from './art';
import { HOLIDAYS, SEASONS, SKIN_NAMES, type SkinId } from './calendar';

/** Automatic, the seasons, the holidays, Off. A skin that has no art yet is left out. */
export function skinOptions(available: ReadonlySet<SkinId>): MenuOption[] {
  const group = (ids: readonly SkinId[]): MenuOption[] =>
    ids.filter((id) => available.has(id)).map((id, i) => ({ value: id, label: SKIN_NAMES[id], divider: i === 0 }));
  return [
    { value: 'auto', label: 'Automatic' },
    ...group(SEASONS),
    ...group(HOLIDAYS),
    { value: 'off', label: 'Off', divider: true, faint: true },
  ];
}

/** The one list, wherever a skin is picked. */
export const SKIN_OPTIONS = skinOptions(AVAILABLE);
