// Which skin stands behind the calendars, and how clear the course blocks over it are. Every change shows at once, on
// the calendar behind the dialog as well as in the preview, and is saved with the account.
import { useIsMobile } from '../../hooks/useIsMobile';
import { SKIN_NAMES, isAutomatic, isHoliday } from '../../lib/skins/calendar';
import { GLASS } from '../../lib/skins/look';
import { SKIN_OPTIONS } from '../../lib/skins/options';
import { Dialog } from '../Dialog';
import { MenuSelect } from '../MenuSelect';
import { Slider } from '../Slider';
import { glassSupported } from './glass';
import { SkinPreview } from './SkinPreview';
import { useSkin } from './SkinProvider';

const percent = (fill: number) => Math.round(fill * 100);

export function AppearanceDialog({ onClose }: { onClose: () => void }) {
  const state = useSkin();
  const isMobile = useIsMobile();
  if (!state) return null;
  const { skin, appearance, setPrefs } = state;
  const todays = skin && isHoliday(skin) && isAutomatic(appearance.skin) ? SKIN_NAMES[skin] : null;
  const tunable = skin !== null && !isMobile && glassSupported();

  return (
    <Dialog
      label="Appearance"
      className="skindlg"
      onClose={onClose}
      title="Appearance"
      meta="A light seasonal backdrop behind your calendar. Automatic follows the seasons and switches for holidays."
    >
      <div className="fields">
        <div className="field">
          <span className="field__label">Skin</span>
          <MenuSelect
            label="Skin"
            value={appearance.skin}
            options={SKIN_OPTIONS}
            placeholder="Automatic · Major Holidays" // a stored skin this version cannot draw is treated as that
            onChange={(choice) => setPrefs({ skin: choice })}
          />
          {todays && <p className="field__note">Now showing: {todays}</p>}
        </div>
        {skin && <SkinPreview desktop={!isMobile} />}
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
