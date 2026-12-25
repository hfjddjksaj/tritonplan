import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { slider, sliderName, slideTo } from '../test/slider';
import { Slider } from './Slider';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
const onChange = vi.fn();
beforeEach(() => {
  onChange.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const readout = () => container.querySelector('.slider__value')?.textContent;

describe('Slider', () => {
  it('is a labelled range that reports numbers', () => {
    act(() => root.render(
      <Slider label="Opacity" value={52} min={30} max={100} format={(v) => `${v}%`} onChange={onChange} />,
    ));
    const input = slider('Opacity')!;
    expect([input.type, input.min, input.max, input.step, input.value]).toEqual(['range', '30', '100', '1', '52']);
    expect(input.disabled).toBe(false);
    expect(readout()).toBe('52%');
    expect(input.getAttribute('aria-valuetext')).toBe('52%');

    slideTo(input, 61);
    expect(onChange.mock.calls).toEqual([[61]]);
    // The owner holds the value: it reads 52% until it is given another.
    expect(readout()).toBe('52%');
  });

  it('is named by its label alone: the value is read as the value, not as part of the name', () => {
    act(() => root.render(
      <Slider label="Opacity" value={52} min={30} max={100} format={(v) => `${v}%`} onChange={onChange} />,
    ));
    const input = container.querySelector('input')!;
    expect(sliderName(input)).toBe('Opacity');
    expect(container.querySelector('.slider__value')!.getAttribute('aria-hidden')).toBe('true');
    expect(input.getAttribute('aria-valuetext')).toBe('52%');
  });

  it('shows the bare number without a format, and takes a step', () => {
    act(() => root.render(<Slider label="Size" value={4} min={0} max={10} step={2} onChange={onChange} />));
    expect(slider('Size')!.step).toBe('2');
    expect(readout()).toBe('4');
    expect(slider('Size')!.getAttribute('aria-valuetext')).toBe('4');
  });

  it('can be disabled', () => {
    act(() => root.render(<Slider label="Blur" value={7} min={3} max={20} disabled onChange={onChange} />));
    expect(slider('Blur')!.disabled).toBe(true);
    expect(readout()).toBe('7');
  });
});
