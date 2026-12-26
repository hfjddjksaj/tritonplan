/** A question with a few answers, one of them to choose: the rows of a list, each with a round mark. */
import { useId } from 'react';

export function Choices<T extends string>({ label, rows, value, onChange }: {
  label: string;
  rows: readonly (readonly [value: T, text: string])[];
  /** null: none yet. */
  value: T | null;
  onChange: (value: T) => void;
}): JSX.Element {
  const name = useId();
  return (
    <div className="gal-ask__one">
      <div className="field__label" aria-hidden="true">{label}</div>
      <div className="plist gal-ask__rows" role="radiogroup" aria-label={label}>
        {rows.map(([answer, text]) => (
          <label key={answer} className="menu__row plist__row">
            <input type="radio" className="gal-radio" name={name} value={answer} checked={answer === value} onChange={() => onChange(answer)} />
            <span className="menu__label plist__name">{text}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
