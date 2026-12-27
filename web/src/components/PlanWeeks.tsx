import { useMemo, type ReactNode } from 'react';
import type { PlanState } from '@triton/shared';
import { colorsForHue } from '../lib/colors';
import { layoutWeek, visibleDays, type GridConfig } from '../lib/layout';
import { meetingInstances } from '../lib/plan';

const FIRST_HOUR = 8;
const LAST_HOUR = 18;

/**
 * The weeks of several plans at a glance: colored blocks, no words. All are drawn to one scale, so that they can be
 * compared: the same days, and hours that end where the latest class of any of them ends.
 */
export function usePlanWeeks(plans: readonly PlanState[]): ReactNode[] {
  return useMemo(() => {
    const weeks = plans.map((p) => meetingInstances(p));
    const all = weeks.flat();
    const endHour = all.reduce((h, m) => Math.max(h, Math.ceil(Number(m.end.slice(0, 2)) + Number(m.end.slice(3)) / 60)), LAST_HOUR);
    // One "pixel" of this grid is one percent of the picture's height.
    const grid: GridConfig = { startHour: FIRST_HOUR, endHour, pxPerMinute: 100 / ((endHour - FIRST_HOUR) * 60) };
    const days = visibleDays(new Set(all.map((m) => m.day)));
    const col = 100 / days.length;
    return weeks.map((week) => {
      const { byDay } = layoutWeek(week, grid);
      return (
        <span className="planweek">
          {days.flatMap((day, i) =>
            byDay[day].map((b) => (
              <span
                key={`${b.key}:${b.lane}`}
                className="planweek__block"
                style={{
                  top: `${b.top}%`,
                  height: `${b.height}%`,
                  left: `${(i + b.lane / b.laneCount) * col}%`,
                  width: `calc(${col / b.laneCount}% - 1px)`,
                  background: colorsForHue(b.hue).spine,
                }}
              />
            )),
          )}
        </span>
      );
    });
  }, [plans]);
}
