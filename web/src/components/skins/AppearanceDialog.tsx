// Which skin stands behind the calendars, and how clear the course blocks over it are. Every change shows at once, on
// the calendar behind the dialog as well as in the preview, and is saved with the account.
import type { CSSProperties } from 'react';
import { formatDisplay } from '@triton/shared';
import { useIsMobile } from '../../hooks/useIsMobile';
import { colorsForHue } from '../../lib/colors';
import { AVAILABLE } from '../../lib/skins/art';
import { GLASS } from '../../lib/skins/look';
import { skinOptions } from '../../lib/skins/options';
import { Dialog } from '../Dialog';
import { MenuSelect } from '../MenuSelect';
import { Slider } from '../Slider';
import { glassSupported, useGlass } from './glass';
import { SkinLayer } from './SkinLayer';
import { useSkin } from './SkinProvider';

const SKINS = skinOptions(AVAILABLE);
const percent = (fill: number) => Math.round(fill * 100);

export function AppearanceDialog({ onClose }: { onClose: () => void }) {
  const state = useSkin();
  const isMobile = useIsMobile();
  if (!state) return null;
  const { skin, appearance, setPrefs } = state;
  const tunable = skin !== null && !isMobile && glassSupported();

  return (
    <Dialog
      label="Appearance"
      className="skindlg"
      onClose={onClose}
      eyebrow="Account"
      title="Appearance"
      meta="A light seasonal backdrop behind your calendar. Automatic follows the seasons and switches for holidays."
    >
      <div className="fields">
        <div className="field">
          <span className="field__label">Skin</span>
          <MenuSelect
            label="Skin"
            value={appearance.skin}
            options={SKINS}
            placeholder="Automatic" // a stored skin this version cannot draw is treated as that
            onChange={(choice) => setPrefs({ skin: choice })}
          />
        </div>
        {skin && <Preview desktop={!isMobile} />}
        {tunable && (
          <div className="field" role="group" aria-label="Course blocks">
            <span className="field__label">Course blocks</span>
            <Slider
              label="Opacity"
              value={percent(appearance.glassFill)}
              min={percent(GLASS.fillMin)}
              max={percent(GLASS.fillMax)}
              format={(v) => `${v}%`}
              onChange={(v) => setPrefs({ glassFill: v / 100 })}
            />
            <Slider
              label="Blur"
              value={appearance.glassBlur}
              min={GLASS.blurMin}
              max={GLASS.blurMax}
              format={(v) => `${v}px`}
              disabled={appearance.glassFill >= GLASS.fillMax} // solid blocks have nothing to blur
              onChange={(v) => setPrefs({ glassBlur: v })}
            />
          </div>
        )}
      </div>
      {tunable && (
        <div className="mappop__actions">
          <button
            type="button"
            className="btn btn--sm"
            disabled={!appearance.glassCustom}
            onClick={() => setPrefs({ glassFill: null, glassBlur: null })}
          >
            Reset to default
          </button>
        </div>
      )}
    </Dialog>
  );
}

/**
 * A piece of the scene with two course blocks over it: the backdrop dims the real calendar, so the sliders cannot be
 * judged by that. One block is green, the hue whose words stand out least; it stands on the ground strip, where the
 * picture is busiest. Like the calendar behind the dialog, the blocks are glass on a desktop only.
 */
function Preview({ desktop }: { desktop: boolean }) {
  const glass = useGlass(desktop);
  return (
    <div className={`skinpreview${glass.className ? ` ${glass.className}` : ''}`} style={glass.style} aria-hidden="true">
      <SkinLayer />
      <SampleBlock
        hue={231} code="CSE-012" type="Lecture" start="11:00" end="11:50" place="Center Hall 109"
        at={{ top: 14, height: 64, left: 14, width: 164 }}
      />
      <SampleBlock
        hue={152} code="MATH-020C" type="Discussion" start="14:00" end="14:50" place="York Hall 2622"
        at={{ bottom: 14, height: 64, right: 14, width: 164 }}
      />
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
