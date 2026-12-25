/**
 * The planner's one slider: a number picked from a range by feel, its caps label on the left and the value in mono on
 * the right. A native range input underneath, so arrow keys, touch and screen readers need nothing of ours.
 */
export function Slider({ label, value, min, max, step = 1, format = String, disabled, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** How the value reads beside the track and aloud: 52 as "52%". */
  format?: (v: number) => string;
  disabled?: boolean;
  /** Called all through a drag, not once at its end. */
  onChange: (v: number) => void;
}) {
  const text = format(value);
  return (
    <label className="slider">
      <span className="field__label">{label}</span>
      <input
        type="range"
        className="slider__input"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={text}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {/* Hidden: inside the label it would be part of the slider's name, and aria-valuetext says it already. */}
      <span className="slider__value mono" aria-hidden="true">{text}</span>
    </label>
  );
}
