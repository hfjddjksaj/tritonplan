/** In the bar over an open file: how large its pages are. Not on a phone, where they are as wide as the screen. */
import { LEVELS, nextLevel, type Zoom } from '../../lib/gallery/zoom';
import { Plus } from '../icons';
import { MenuSelect, type MenuOption } from '../MenuSelect';
import { Minus } from './icons';

/** `percent`: what `zoom` comes to in this window. */
export function ZoomControl({ zoom, percent, onZoom }: { zoom: Zoom; percent: number; onZoom: (zoom: Zoom) => void }): JSX.Element {
  const [out, into] = [nextLevel(percent, -1), nextLevel(percent, 1)];
  const short = `${percent}%`;
  const options: MenuOption[] = [
    { value: 'auto', label: 'Automatic', short },
    { value: 'width', label: 'Full width', short },
    ...LEVELS.map((level, i) => ({ value: String(level), label: `${level}%`, divider: i === 0 })),
  ];
  return (
    <div className="gal-zoom" role="group" aria-label="Zoom">
      <button type="button" className="btn btn--sm btn--icon" aria-label="Zoom out" disabled={out === null} onClick={() => onZoom(out!)}>
        <Minus size={14} />
      </button>
      <MenuSelect
        label={`Zoom, ${short}`}
        value={String(zoom)}
        options={options}
        onChange={(v) => onZoom(v === 'auto' || v === 'width' ? v : Number(v))}
      />
      <button type="button" className="btn btn--sm btn--icon" aria-label="Zoom in" disabled={into === null} onClick={() => onZoom(into!)}>
        <Plus size={14} />
      </button>
    </div>
  );
}
