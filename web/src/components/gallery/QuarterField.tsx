/** The field for a quarter: a button with what is chosen, which opens every quarter one can add a file to. */
import { useId, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { quarterLabel } from '@triton/shared';
import { usePopup } from '../../hooks/usePopup';
import { quarterOn, seasonName, uploadYears } from '../../lib/gallery/quarters';
import { ChevronDown } from '../icons';
import { YearGrid } from './YearGrid';

/** Five names beside a year. */
const MIN_WIDTH = 440;

export function QuarterField({ value, problem, onChange, now }: {
  value: string | null;
  problem?: string;
  onChange: (code: string) => void;
  now: Date;
}): JSX.Element {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const { open, setOpen, close, ready, style, onKey } = usePopup(button, panel, MIN_WIDTH);
  const table = useMemo(() => uploadYears(now), [now.getUTCFullYear()]);
  return (
    <div className="field">
      <span id={`${id}l`} className="field__label">Quarter</span>
      <button
        ref={button}
        type="button"
        className={`msel${value ? '' : ' msel--empty'}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={`${id}l ${id}v`}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem && `${id}p`}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
          } else if (open) {
            onKey(e);
          }
        }}
      >
        <span id={`${id}v`} className="msel__text">{value ? quarterLabel(value) : 'Choose a quarter'}</span>
        <ChevronDown size={12} strokeWidth={2.2} className="msel__chev" aria-hidden="true" />
      </button>
      {problem && <span id={`${id}p`} className="field__note field__error">{problem}</span>}
      {open && createPortal(
        <div ref={panel} className="menu msel__list gal-quarters" role="dialog" aria-label="Quarter" style={style} onKeyDown={onKey}>
          {/* It takes the focus as it comes, so it comes once there is a place for it. */}
          {ready && (
            <YearGrid
              table={table}
              current={value}
              start={quarterOn(now)}
              cell={seasonName}
              onPick={(code) => {
                close();
                onChange(code);
              }}
            />
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
