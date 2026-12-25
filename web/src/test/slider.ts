/** Moving a Slider from a test: a native range input, driven the way a drag or an arrow key does. */
import { act } from 'react';

/** The slider whose label reads `name`; undefined when there is none. */
export const slider = (name: string, root: ParentNode = document.body): HTMLInputElement | undefined =>
  [...root.querySelectorAll<HTMLInputElement>('input[type="range"]')].find(
    (input) => input.labels?.[0]?.querySelector('.field__label')?.textContent === name,
  );

/** Put it on `value`, past React's own copy of it, and say so. */
export function slideTo(input: HTMLInputElement, value: number): void {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, String(value));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
