import { afterEach, beforeEach, expect, it } from 'vitest';
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Field } from './Field';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
const render = (ui: ReactElement) => act(() => root.render(ui));
const input = () => container.querySelector<HTMLInputElement>('.field__input')!;

it('says under the input what is wrong with it, and tells the input', () => {
  render(<Field label="Course" name="course" />);
  expect([input().getAttribute('aria-invalid'), input().getAttribute('aria-describedby')]).toEqual([null, null]);
  expect(container.textContent).toBe('Course');
  input().focus();
  const was = input();

  render(<Field label="Course" name="course" error="Enter a course code, like MATH 20D." />);
  expect(input()).toBe(was);
  expect(document.activeElement).toBe(was);
  expect(input().getAttribute('aria-invalid')).toBe('true');
  const said = document.getElementById(input().getAttribute('aria-describedby')!)!;
  expect(said.textContent).toBe('Enter a course code, like MATH 20D.');
  expect(input().compareDocumentPosition(said)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  // What is wrong with it is no part of its name.
  expect(input().labels![0]!.textContent).toBe('Course');
});

it('with rows it is a box for several lines', () => {
  render(<Field label="Message" rows={3} maxLength={2000} value="a" onChange={() => {}} />);
  expect(input().outerHTML).toBe('<textarea class="field__input" required="" rows="3" maxlength="2000">a</textarea>');
});
