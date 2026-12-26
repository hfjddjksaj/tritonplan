import type { CSSProperties } from 'react';
import { formatDisplay } from '@triton/shared';
import type { SeasonId } from '../../lib/skins/calendar';
import { colorsForHue } from '../../lib/colors';
import { useGlass } from './glass';
import { SkinLayer } from './SkinLayer';

/**
 * A piece of the scene with two course blocks over it, for a dialog: the backdrop dims the real calendar, so neither
 * the scene nor the sliders can be judged by that. One block is green, the hue whose words stand out least; it stands on the ground strip, where the
 * picture is busiest. Like the calendar behind the dialog, the blocks are glass on a desktop only.
 *
 * `still`: as it is in the gallery, where nothing in the scene moves and there are no course blocks. `season` is SkinLayer's.
 */
export function SkinPreview({ desktop, still, season }: { desktop: boolean; still?: boolean; season?: SeasonId | null }) {
  const glass = useGlass(desktop);
  return (
    <div className={`skinpreview${glass.className ? ` ${glass.className}` : ''}`} style={glass.style} aria-hidden="true">
      <SkinLayer still={still} season={season} />
      {!still && (
        <>
          <SampleBlock
            hue={231} code="CSE-012" type="Lecture" start="11:00" end="11:50" place="Center Hall 109"
            at={{ top: 14, height: 64, left: 14, width: 164 }}
          />
          <SampleBlock
            hue={152} code="MATH-020C" type="Discussion" start="14:00" end="14:50" place="York Hall 2622"
            at={{ bottom: 14, height: 64, right: 14, width: 164 }}
          />
        </>
      )}
    </div>
  );
}

/** A course block as CourseBlock draws one, without anything to press or point at. */
function SampleBlock({ hue, code, type, start, end, place, at }: {
  hue: number;
  code: string;
  type: string;
  start: string;
  end: string;
  place: string;
  at: CSSProperties;
}) {
  const c = colorsForHue(hue);
  const colors = { '--b-spine': c.spine, '--b-fill': c.fill, '--b-border': c.border, '--b-text': c.text };
  return (
    <article className="block" style={{ ...at, ...colors } as CSSProperties}>
      <div className="block__head">
        <span className="block__code">{code}</span>
        <span className="block__type">{type}</span>
      </div>
      <div className="block__time">
        {formatDisplay(start)} – {formatDisplay(end)}
      </div>
      <div className="block__loc">{place}</div>
    </article>
  );
}
