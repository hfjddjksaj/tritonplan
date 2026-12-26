/** A question with a few answers, one of them to choose: the rows of a list, each with a round mark. */
import { useId } from 'react';

export function Choices<T extends string>({ label, lead, rows, value, onChange }: {
  label: string;
  /** What is asked, where the label does not say it. */
  lead?: string;
  /** `note`: what there is to know about one answer, at the end of its row. */
  rows: readonly (readonly [value: T, text: string, note?: string])[];
  /** null: none yet. */
  value: T | null;
  onChange: (value: T) => void;
}): JSX.Element {
  const name = useId();
  return (
    <div className="gal-ask__one">
      <div className="field__label" aria-hidden="true">{label}</div>
      {lead && <p id={`${name}l`} className="gal-ask__lead">{lead}</p>}
      <div className="plist gal-ask__rows" role="radiogroup" aria-label={label} aria-describedby={lead && `${name}l`}>
        {rows.map(([answer, text, note]) => (
          <label key={answer} className="menu__row plist__row">
            <input type="radio" className="gal-radio" name={name} value={answer} checked={answer === value} onChange={() => onChange(answer)} />
            <span className="menu__label plist__name">{text}</span>
            {note && <span className="gal-ask__note">{note}</span>}
          </label>
        ))}
      </div>
    </div>
  );
}
