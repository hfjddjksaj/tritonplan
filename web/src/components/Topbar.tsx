import type { ReactNode } from 'react';
import { BrandSwitch } from './BrandSwitch';
import { Trash, MapPinIcon } from './icons';
import { tip } from './Tooltip';

interface Props {
  /** There is a gallery, and the brand leads to it. */
  gallery?: boolean;
  /** Awaited before the page leaves for the gallery. */
  beforeLeaving?: () => Promise<void>;
  /** The term chip / switcher, rendered after the plan switcher. */
  termSlot: ReactNode;
  units: number;
  /** Nothing on screen to edit (an archived term, signed out) — editing actions (Clear) hide. */
  readOnly: boolean;
  /** The named-plans dropdown, rendered next to the brand. */
  planSwitcher?: ReactNode;
  /** The student's own appointment-times capsule, rendered before the unit pill. */
  apptSlot?: ReactNode;
  /** The signed-in account's menu, rendered at the far right. */
  accountSlot?: ReactNode;
  /** The Share menu (into a calendar), rendered after Map. */
  shareSlot?: ReactNode;
  onReset: () => void;
  onOpenMap: () => void;
}

export function Topbar({
  gallery = false,
  beforeLeaving,
  termSlot,
  units,
  readOnly,
  planSwitcher,
  apptSlot,
  accountSlot,
  shareSlot,
  onReset,
  onOpenMap,
}: Props) {
  return (
    <header className="topbar">
      <BrandSwitch at="planner" gallery={gallery} beforeLeaving={beforeLeaving} />

      {planSwitcher}

      {termSlot}

      <div className="topbar__spacer" />

      {apptSlot}

      <div className="unit-pill" {...tip('Total units of added courses')}>
        <span className="unit-pill__n mono">{units}</span>
        <span className="unit-pill__label">units</span>
      </div>

      <div className="topbar__actions">
        {!readOnly && (
          <button
            type="button"
            className="btn btn--sm"
            onClick={onReset}
            {...tip('Remove every course from the plan')}
          >
            <Trash size={15} /> Clear
          </button>
        )}

        <button
          type="button"
          className="btn btn--sm topbar__map"
          onClick={onOpenMap}
          {...tip("See where this term's classes meet on a campus map")}
        >
          <MapPinIcon size={15} /> Map
        </button>

        {shareSlot}
      </div>

      {accountSlot}
    </header>
  );
}
