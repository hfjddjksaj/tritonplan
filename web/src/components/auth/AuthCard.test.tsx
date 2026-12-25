import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { LOCAL_PREFS_KEY, readLocalPrefs } from '../../lib/skins/local';
import { AuthCard } from './AuthCard';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../../lib/skins/local', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/skins/local')>();
  return { ...real, readLocalPrefs: vi.fn(real.readLocalPrefs) };
});

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const page = <AuthCard heading="Confirm your email"><p>fields</p></AuthCard>;
const dialog = <AuthCard heading="Sign in" dialog={{ onClose: () => {}, delayed: false }}><p>fields</p></AuthCard>;
/** What the page is made of, bottom layer first. */
const parts = () => [...container.querySelector('main.auth')!.children].map((el) => el.className);

describe('AuthCard and the seasonal scene', () => {
  it('the sign-in page shows the scene; the sign-in dialog does not', () => {
    act(() => root.render(page));
    expect(parts()).toEqual(['skinlayer', 'auth__card']);
    act(() => root.render(dialog));
    expect(container.querySelector('.authdlg .auth__card')).not.toBeNull();
    expect(container.querySelector('.skinlayer')).toBeNull();
  });

  it('draws what this browser remembers', () => {
    localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify({ skin: 'spring' }));
    act(() => root.render(page));
    expect(container.querySelector<HTMLElement>('.skinlayer')!.dataset.skin).toBe('spring');
    act(() => root.unmount());

    localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify({ skin: 'off' }));
    root = createRoot(container);
    act(() => root.render(page));
    expect(parts()).toEqual(['auth__card']);
  });

  it('the scene on the sign-in page has no landmark to press', async () => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(private report: ResizeObserverCallback) {}
      observe() { this.report([{ contentRect: { width: 1024, height: 768 } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
      disconnect() {}
    });
    localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify({ skin: 'winter' }));
    act(() => root.render(page));
    const scene = () => container.querySelector('.skinlayer__scene');
    for (let i = 0; i < 400 && !scene(); i++) await act(() => new Promise<void>((r) => { setTimeout(r, 5); }));
    expect(scene()).not.toBeNull();
    expect(container.querySelector('.skinlayer__mark')).toBeNull();
    expect(container.querySelector('.skinlayer button')).toBeNull();
  });

  // The planner's error screen is this card: the decoration must not be able to take it down as well.
  it('keeps the card when the decoration cannot be set up', () => {
    // React reports every error a boundary catches, and throws it once more for the debugger, which jsdom prints.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const hush = (e: Event) => e.preventDefault();
    window.addEventListener('error', hush);
    try {
      vi.mocked(readLocalPrefs).mockImplementation(() => { throw new Error('no storage at all'); });
      act(() => root.render(page));
      expect(readLocalPrefs).toHaveBeenCalled();
      expect(parts()).toEqual(['auth__card']);
      expect(container.querySelector('h1')!.textContent).toBe('Confirm your email');
    } finally {
      window.removeEventListener('error', hush);
    }
  });
});
