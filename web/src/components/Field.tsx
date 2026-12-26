/**
 * The planner's one text field and one inline message — sign-in, the emailed-link
 * screens, change password, delete account. The field is the rail's filter box:
 * recessed fill, gold border and a soft gold ring on focus, under a caps label.
 */
import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

export function Field({ label, error, ...input }: {
  label: ReactNode;
  /** What is wrong with what stands in it, under it. */
  error?: string;
  /** A box for so many lines, instead of one line. */
  rows?: number;
} & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const Input = (input.rows ? 'textarea' : 'input') as 'input';
  return (
    <div className="field">
      <label className="field">
        <span className="field__label">{label}</span>
        <Input className="field__input" required aria-invalid={error ? true : undefined} aria-describedby={error && id} {...input} />
      </label>
      {error && <span id={id} className="field__note field__error">{error}</span>}
    </div>
  );
}

/** A server answer or notice. Errors interrupt (alert); notices don't. */
export function Message({ tone, children }: { tone: 'notice' | 'error'; children: ReactNode }) {
  return (
    <p className={`msg msg--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </p>
  );
}
