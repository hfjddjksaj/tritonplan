/** Appearance: the skin picker, the preview, and the two glass sliders, against a real preferences store. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { UserPrefs } from '@triton/shared';
import { AVAILABLE } from '../../lib/skins/art';
import { skinOptions } from '../../lib/skins/options';
import { makeTestBoot } from '../../test/boot';
import { menuOptions, menuPick, menuSelects, menuShown, menuValue } from '../../test/menu-select';
import { slider, slideTo } from '../../test/slider';
import { AppearanceDialog } from './AppearanceDialog';
import { glassSupported } from './glass';
import { SkinProvider } from './SkinProvider';

vi.mock('./glass', async (original) => ({ ...(await original<typeof import('./glass')>()), glassSupported: vi.fn() }));
// Every skin has its drawings by now, so here one of them goes without.
vi.mock('../../lib/skins/art', async (original) => {
  const art = await original<typeof import('../../lib/skins/art')>();
  return { ...art, AVAILABLE: new Set([...art.AVAILABLE].filter((id) => id !== 'halloween')) };
});

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const jan20 = () => new Date(2027, 0, 20); // plain winter: no holiday
const onClose = vi.fn();

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers(); // the store saves 400 ms after a change
  vi.mocked(glassSupported).mockReturnValue(true);
  onClose.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** The dialog over an account with these preferences. */
function open(prefs?: UserPrefs, now = jan20) {
  const boot = makeTestBoot({ prefs });
  act(() => root.render(
    <SkinProvider store={boot.prefs} seed={7} now={now}><AppearanceDialog onClose={onClose} /></SkinProvider>,
  ));
  return boot;
}

/** The browser at a phone's width. */
const onPhone = () => vi.stubGlobal('matchMedia', (media: string) => ({
  media, matches: media === '(max-width: 760px)', addEventListener() {}, removeEventListener() {},
}));

const dialog = () => document.body.querySelector<HTMLElement>('[role="dialog"][aria-label="Appearance"]')!;
const picker = () => menuSelects(dialog())[0]!;
const preview = () => dialog().querySelector<HTMLElement>('.skinpreview');
const opacity = () => slider('Opacity', dialog());
const blur = () => slider('Blur', dialog());
const reset = () =>
  [...dialog().querySelectorAll('button')].find((b) => b.textContent === 'Reset to default');
const readout = (input: HTMLInputElement | undefined) => input?.getAttribute('aria-valuetext');

describe('AppearanceDialog', () => {
  it('has its name for a heading, and nothing over it', () => {
    open();
    const [close, heading] = dialog().children;
    expect(close.getAttribute('aria-label')).toBe('Close');
    expect([heading.className, heading.textContent]).toEqual(['mappop__name', 'Appearance']);
  });

  it('offers the skins, a preview and the sliders at their defaults', () => {
    open();
    expect(dialog().querySelector('.mappop__meta')!.textContent).toBe(
      'A light seasonal backdrop behind your calendar. Automatic follows the seasons and switches for holidays.',
    );
    expect(picker().getAttribute('aria-label')).toBe('Skin');
    expect(menuShown(picker())).toBe('Automatic · Major Holidays');
    expect(menuOptions(picker()).map((o) => o.value)).toEqual(skinOptions(AVAILABLE).map((o) => o.value));
    expect([opacity()!.min, opacity()!.max, opacity()!.value, readout(opacity())]).toEqual(['30', '100', '52', '52%']);
    expect([blur()!.min, blur()!.max, blur()!.value, readout(blur())]).toEqual(['4', '20', '7', '7px']);
  });

  it('the preview is the drawn skin under two sample blocks, for the eye only', () => {
    open();
    expect(preview()!.getAttribute('aria-hidden')).toBe('true');
    expect(preview()!.querySelector('.skinlayer')!.getAttribute('data-skin')).toBe('winter');
    expect(preview()!.querySelectorAll('.block')).toHaveLength(2);
    expect(preview()!.querySelector('button, a, input')).toBeNull();
  });

  it('the landmark in the preview is part of the picture, with nothing to press', async () => {
    vi.useRealTimers(); // the scene's code arrives when it does
    vi.stubGlobal('ResizeObserver', class {
      constructor(private report: ResizeObserverCallback) {}
      observe() { this.report([{ contentRect: { width: 358, height: 168 } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
      disconnect() {}
    });
    open(); // an account, which can save a choice
    const scene = () => preview()!.querySelector('.skinlayer__scene');
    for (let i = 0; i < 400 && !scene(); i++) await act(() => new Promise<void>((r) => { setTimeout(r, 5); }));
    expect(scene()).not.toBeNull();
    expect(preview()!.querySelector('.skinlayer__mark')).toBeNull();
    expect(preview()!.querySelector('button')).toBeNull();
  });

  it('the sample blocks are what the calendar behind has: glass on a desktop, solid on a phone', () => {
    open({ glassFill: 0.3, glassBlur: 12 });
    expect(preview()!.className).toBe('skinpreview glass glass--b12');
    expect(preview()!.style.getPropertyValue('--glass-fill')).toBe('30%');

    act(() => root.render(null));
    onPhone();
    open({ glassFill: 0.3, glassBlur: 12 });
    expect(preview()!.className).toBe('skinpreview');
    expect(preview()!.style.getPropertyValue('--glass-fill')).toBe('');
    expect(preview()!.querySelector('.skinlayer')).not.toBeNull();
    expect(preview()!.querySelectorAll('.block')).toHaveLength(2);
  });

  it('picking a skin stores it, shows it in the preview, and saves it', async () => {
    const boot = open();
    menuPick(picker(), 'lunar-new-year');
    expect(boot.prefs.get()).toEqual({ skin: 'lunar-new-year' });
    expect(menuValue(picker())).toBe('lunar-new-year');
    expect(preview()!.querySelector('.skinlayer')!.getAttribute('data-skin')).toBe('lunar-new-year');
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(boot.sentPrefs).toEqual([{ skin: 'lunar-new-year' }]);
  });

  it('says which holiday Automatic is showing, and nothing where the choice says it already', () => {
    const note = () => dialog().querySelector('.field__note')?.textContent;
    open(undefined, () => new Date(2027, 11, 25));
    expect(note()).toBe('Now showing: Christmas');
    menuPick(picker(), 'seasons');
    expect([note(), preview()!.querySelector('.skinlayer')!.getAttribute('data-skin')]).toEqual([undefined, 'winter']);
    menuPick(picker(), 'all');
    expect(note()).toBe('Now showing: Christmas');
    menuPick(picker(), 'christmas');
    expect(note()).toBeUndefined();
  });

  it('picking Off stores it and removes the preview and the sliders', () => {
    const boot = open();
    expect(preview()).not.toBeNull();
    menuPick(picker(), 'off');
    expect(boot.prefs.get()).toEqual({ skin: 'off' });
    expect(menuShown(picker())).toBe('Off');
    expect(preview()).toBeNull();
    expect(dialog().querySelector('input[type="range"]')).toBeNull();
    expect(dialog().textContent).not.toContain('Course blocks');
    expect(reset()).toBeUndefined();
  });

  it('the sliders store fractions and pixels', () => {
    const boot = open();
    slideTo(opacity()!, 61);
    expect(boot.prefs.get().glassFill).toBe(0.61);
    slideTo(blur()!, 12);
    expect(boot.prefs.get().glassBlur).toBe(12);
    expect([readout(opacity()), readout(blur())]).toEqual(['61%', '12px']);
    // The preview is what they are set by.
    expect(preview()!.classList.contains('glass--b12')).toBe(true);
    expect(preview()!.style.getPropertyValue('--glass-fill')).toBe('61%');
  });

  it('Blur is disabled at 100% opacity', () => {
    open({ glassFill: 0.99 });
    expect(blur()!.disabled).toBe(false);
    slideTo(opacity()!, 100);
    expect(blur()!.disabled).toBe(true);
    expect(preview()!.classList.contains('glass')).toBe(false);
    slideTo(opacity()!, 80);
    expect(blur()!.disabled).toBe(false);
  });

  it('Reset clears both values and is disabled until something was changed', () => {
    const boot = open({ skin: 'winter' });
    expect(reset()!.disabled).toBe(true);
    slideTo(opacity()!, 80);
    slideTo(blur()!, 15);
    expect(reset()!.disabled).toBe(false);
    act(() => reset()!.click());
    expect(boot.prefs.get()).toEqual({ skin: 'winter' });
    expect([readout(opacity()), readout(blur())]).toEqual(['52%', '7px']);
    expect(reset()!.disabled).toBe(true);
  });

  it('offers no sliders on the phone layout or where glass is unsupported', () => {
    const noSliders = () => {
      expect(preview()).not.toBeNull();
      expect(dialog().querySelector('input[type="range"]')).toBeNull();
      expect(reset()).toBeUndefined();
    };
    vi.mocked(glassSupported).mockReturnValue(false);
    open();
    noSliders();

    act(() => root.render(null));
    vi.mocked(glassSupported).mockReturnValue(true);
    onPhone();
    open();
    noSliders();
  });

  describe('in the gallery', () => {
    /** On a day of its own, a holiday unless said otherwise. */
    function openThere(season: 'spring' | null = null, prefs?: UserPrefs, now = () => new Date(2027, 11, 25)) {
      const boot = makeTestBoot({ prefs });
      act(() => root.render(
        <SkinProvider store={boot.prefs} seed={7} now={now}><AppearanceDialog place="gallery" meta="What it does here." season={season} onClose={onClose} /></SkinProvider>,
      ));
      return boot;
    }
    const note = () => dialog().querySelector('.field__note')?.textContent;
    const shown = () => preview()!.querySelector('.skinlayer')!.getAttribute('data-skin');

    it('has a sentence of its own, and nothing about course blocks', () => {
      openThere();
      expect(dialog().querySelector('.mappop__meta')!.textContent).toBe('What it does here.');
      expect(dialog().querySelector('input[type="range"]')).toBeNull();
      expect(reset()).toBeUndefined();
      expect(preview()!.querySelector('.block')).toBeNull();
      expect(dialog().textContent).not.toMatch(/course blocks|CSE|MATH/i);
      expect(menuOptions(picker()).map((o) => o.value)).toEqual(skinOptions(AVAILABLE).map((o) => o.value));
    });

    it('the preview is today’s skin, standing still like the page’s', () => {
      openThere();
      expect([shown(), note()]).toEqual(['christmas', 'Now showing: Christmas']);
      expect(preview()!.querySelector('.skinlayer')!.hasAttribute('data-still')).toBe(true);
    });

    it('on a quarter’s page it is that quarter’s season, and today’s holiday is not said to be showing', () => {
      const boot = openThere('spring');
      expect([shown(), note()]).toEqual(['spring', undefined]);
      menuPick(picker(), 'seasons');
      expect(shown()).toBe('spring');
      menuPick(picker(), 'christmas'); // a skin of one's own is there on every page
      expect([shown(), note()]).toEqual(['christmas', undefined]);
      menuPick(picker(), 'off');
      expect(preview()).toBeNull();
      expect(boot.prefs.get()).toEqual({ skin: 'off' });
    });
  });

  it('in the planner the scene of the preview moves', () => {
    open();
    expect(preview()!.querySelector('.skinlayer')!.hasAttribute('data-still')).toBe(false);
  });

  it('a stored skin that has no drawings here reads as what it falls back to', () => {
    open({ skin: 'halloween' });
    expect(menuShown(picker())).toBe('Automatic · Major Holidays');
    expect(preview()!.querySelector('.skinlayer')!.getAttribute('data-skin')).toBe('winter');
  });
});
