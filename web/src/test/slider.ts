/** Moving a Slider from a test: a native range input, driven the way a drag or an arrow key does. */
import { act } from 'react';

/** What a screen reader calls it: the text of its label, without the parts hidden from assistive tech. */
export function sliderName(input: HTMLInputElement): string {
  const label = input.labels?.[0]?.cloneNode(true) as HTMLElement | undefined;
  label?.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
  return label?.textContent ?? '';
}

/** The slider of that name; undefined when there is none. */
export const slider = (name: string, root: ParentNode = document.body): HTMLInputElement | undefined =>
  [...root.querySelectorAll<HTMLInputElement>('input[type="range"]')].find((input) => sliderName(input) === name);

/** Put it on `value`, past React's own copy of it, and say so. */
export function slideTo(input: HTMLInputElement, value: number): void {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, String(value));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
