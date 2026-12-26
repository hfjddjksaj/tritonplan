import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode, useState, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { AuthCard } from './auth/AuthCard';
import { Dialog } from './Dialog';
import { MenuSelect } from './MenuSelect';
import { tip, TIP_DELAY, TooltipLayer } from './Tooltip';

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
  vi.useRealTimers();
});

const render = (ui: ReactElement) => act(() => root.render(ui));
const named = (name: string) =>
  [...document.body.querySelectorAll<HTMLElement>('button, a, input')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name)!;
const click = (name: string) => act(() => { named(name).focus(); named(name).click(); });
const panel = (label = 'One') => document.body.querySelector<HTMLElement>(`[role="dialog"][aria-label="${label}"]`)!;
const focused = () => document.activeElement;
/** True: the browser is left to do it. */
const tab = (shiftKey = false) => {
  let left = true;
  act(() => {
    left = focused()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }));
  });
  return left;
};
const escape = () => act(() => { focused()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });

/** A page with a button that opens a dialog, in the ways the site has them. */
function Page({ dialog }: { dialog: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" {...tip('What it opens')} onClick={() => setOpen(true)}>Open</button>
      <a href="/x">Beside</a>
      {open && dialog(() => setOpen(false))}
      <TooltipLayer />
    </>
  );
}
const PLAIN = (close: () => void) => (
  <Dialog label="One" onClose={close}>
    <button type="button">First</button>
    <button type="button" disabled>Off</button>
    <button type="button" tabIndex={-1}>Passed over</button>
    <a href="/y">Last</a>
    <button type="button" disabled>Off too</button>
  </Dialog>
);
const CARD = (close: () => void) => (
  <AuthCard heading="Sign in" dialog={{ onClose: close, delayed: false }}><a href="/y">Last</a></AuthCard>
);

/** [name, group, more] of radio buttons, a field where there is only a name, and a button that is off, as before an answer. */
const CHOICES = (...rows: [name: string, group?: string, more?: { defaultChecked?: boolean; disabled?: boolean }][]) => (close: () => void) => (
  <Dialog label="One" onClose={close}>
    {rows.map(([name, group, more]) => <input key={name} aria-label={name} type={group ? 'radio' : 'text'} name={group} {...more} />)}
    <button type="button" disabled>Save</button>
  </Dialog>
);
describe('a group of radio buttons is one stop for Tab', () => {
  const ON = { defaultChecked: true };
  /** From `at`, to where the dialog takes the focus itself; null: that is the browser's to do. */
  const from = (at: string, shift = false) => {
    named(at).focus();
    return tab(shift) ? null : focused()!.getAttribute('aria-label');
  };

  it('at the end, none of them chosen: out by any of them, in by the last', () => {
    render(<Page dialog={CHOICES(['Field'], ['a', 'g'], ['b', 'g'], ['c', 'g'])} />);
    click('Open');
    expect([from('Field'), from('a'), from('b'), from('c')]).toEqual([null, 'Close', 'Close', 'Close']);
    expect([from('Close', true), from('c', true), from('a', true), from('Field', true)]).toEqual(['c', null, null, null]);
  });

  it('at the end, one of them chosen: that one, both ways', () => {
    render(<Page dialog={CHOICES(['Field'], ['a', 'g'], ['b', 'g', ON], ['c', 'g'])} />);
    click('Open');
    expect([from('Field'), from('b'), from('Close', true), from('b', true)]).toEqual([null, 'Close', 'b', null]);
  });

  it('at the beginning, chosen or not: the browser goes on from there', () => {
    for (const more of [undefined, ON]) {
      render(<Page key={String(more)} dialog={CHOICES(['a', 'g', more], ['b', 'g'], ['Field'])} />);
      click('Open');
      expect([from('Close'), from('a'), from('b'), from('Field')]).toEqual([null, null, null, 'Close']);
      expect([from('a', true), from('Close', true)]).toEqual([null, 'Field']);
    }
  });

  it('with something between its buttons, as "Save to my plans" has it: the end is what comes last by Tab', () => {
    render(<Page dialog={CHOICES(['new', 'mode', ON], ['Name'], ['replace', 'mode'])} />);
    click('Open');
    expect([from('new'), from('Name'), from('Close', true)]).toEqual([null, 'Close', 'Name']);
  });

  it('one that is off is none of it, and another group is another stop', () => {
    render(<Page dialog={CHOICES(['a', 'g', ON], ['b', 'h'], ['c', 'h', { disabled: true }])} />);
    click('Open');
    expect([from('a'), from('b'), from('Close', true)]).toEqual([null, 'Close', 'b']);
  });

  it('those of another form are not of it either, nor are those without a name of one another', () => {
    render(<Page dialog={(close) => (
      <Dialog label="One" onClose={close}>
        <form><input type="radio" name="g" aria-label="a" defaultChecked /></form>
        <form><input type="radio" name="g" aria-label="b" /></form>
        <input type="radio" aria-label="c" defaultChecked />
        <input type="radio" aria-label="d" />
      </Dialog>
    )} />);
    click('Open');
    expect([from('a'), from('b'), from('c'), from('d'), from('Close', true)]).toEqual([null, null, null, 'Close', 'd']);
  });
});

describe.each([
  ['Dialog', PLAIN, () => panel()],
  ['the sign-in card over a page', CARD, () => document.body.querySelector<HTMLElement>('.authdlg__card')!],
])('the focus and %s', (_, dialog, itself) => {
  it('goes to the panel, not to a field or a button in it, and comes back when it closes', () => {
    render(<Page dialog={dialog} />);
    const at = vi.spyOn(HTMLElement.prototype, 'focus');
    click('Open');
    expect(focused()).toBe(itself());
    expect(at).toHaveBeenLastCalledWith({ preventScroll: true });
    at.mockRestore();
    escape();
    expect(itself()).toBeNull();
    expect(focused()).toBe(named('Open'));
    click('Open');
    click('Close');
    expect(focused()).toBe(named('Open'));
  });

  it('stays in it with Tab: only at its two ends is the browser not left to do it', () => {
    render(<Page dialog={dialog} />);
    click('Open');
    expect(tab()).toBe(true);
    expect(tab(true)).toBe(false);
    expect(focused()).toBe(named('Last'));
    expect(tab(true)).toBe(true);
    expect(tab()).toBe(false);
    expect(focused()).toBe(named('Close'));
    expect(tab()).toBe(true);
    expect(tab(true)).toBe(false);
    expect(focused()).toBe(named('Last'));
  });

  it('is lost with what had it: Tab goes on in the dialog', () => {
    render(<Page dialog={dialog} />);
    click('Open');
    named('Last').focus();
    act(() => named('Last').blur());
    expect(focused()).toBe(document.body);
    expect(tab()).toBe(false);
    expect(focused()).toBe(named('Close'));
    act(() => named('Close').blur());
    tab(true);
    expect(focused()).toBe(named('Last'));
    act(() => named('Last').blur());
    escape();
    expect(focused()).toBe(named('Open'));
  });

  it('brings up no tooltip, neither on the way in nor on the way back', () => {
    vi.useFakeTimers();
    render(<Page dialog={dialog} />);
    const quiet = () => {
      act(() => { vi.advanceTimersByTime(TIP_DELAY * 2); });
      expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
    };
    // jsdom takes every focus for one by the keyboard, which is when a tooltip comes.
    act(() => named('Open').focus());
    act(() => { vi.advanceTimersByTime(TIP_DELAY * 2); });
    expect(document.body.querySelector('[role="tooltip"]')).not.toBeNull();
    act(() => named('Open').click());
    quiet();
    escape();
    expect(focused()).toBe(named('Open'));
    quiet();
  });

  it('works twice over in StrictMode', () => {
    render(<StrictMode><Page dialog={dialog} /></StrictMode>);
    click('Open');
    expect(focused()).toBe(itself());
    escape();
    expect(focused()).toBe(named('Open'));
  });
});

describe('Dialog', () => {
  it.each([[false], [true]])('leaves the focus to a field that takes it by itself (StrictMode: %s)', (strict) => {
    const page = <Page dialog={(close) => <Dialog label="One" onClose={close}><input aria-label="Field" autoFocus /></Dialog>} />;
    render(strict ? <StrictMode>{page}</StrictMode> : page);
    click('Open');
    expect(focused()).toBe(named('Field'));
    escape();
    expect(focused()).toBe(named('Open'));
  });

  it('one that takes the place of another gives the focus back to where the first was opened', () => {
    function Two({ close }: { close: () => void }) {
      const [second, setSecond] = useState(false);
      return second
        ? <Dialog key="2" label="Two" onClose={close} />
        : <Dialog key="1" label="One" onClose={close}><button type="button" onClick={() => setSecond(true)}>Next</button></Dialog>;
    }
    render(<Page dialog={(close) => <Two close={close} />} />);
    click('Open');
    click('Next');
    expect(focused()).toBe(panel('Two'));
    escape();
    expect(focused()).toBe(named('Open'));
  });

  it('takes the focus from nobody who has moved on', () => {
    const page = (open: boolean) => <>{open && <Dialog label="One" onClose={() => {}} />}<input aria-label="Outside" /></>;
    render(page(true));
    act(() => named('Outside').focus());
    render(page(false));
    expect(focused()).toBe(named('Outside'));
  });

  it('leaves Tab to a list that is open over it, and to a dialog that holds the focus', () => {
    render(
      <Dialog label="One" onClose={() => {}}>
        <MenuSelect label="Pick" value="a" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} onChange={() => {}} />
      </Dialog>,
    );
    act(() => named('Pick').click());
    expect(focused()!.getAttribute('role')).toBe('option');
    tab();
    expect(focused()).toBe(named('Pick'));

    render(<><Dialog label="One" onClose={() => {}} /><Dialog label="Two" onClose={() => {}}><input aria-label="Field" /><i /></Dialog></>);
    expect(focused()).toBe(panel('Two'));
    expect(tab()).toBe(true);
    act(() => named('Field').focus());
    expect(tab(true)).toBe(true);
    expect(focused()).toBe(named('Field'));
  });
});

describe('the sign-in card that comes a moment after the page', () => {
  it('takes the focus once it can be seen, from wherever it is by then', () => {
    const page = (open: boolean) => (
      <>
        <button type="button">Elsewhere</button>
        {open && <AuthCard heading="Sign in" dialog={{ onClose: () => {}, delayed: true }} />}
      </>
    );
    render(page(true));
    // Nothing that is hidden can have the focus, which jsdom does not know.
    act(() => named('Elsewhere').focus());
    act(() => { document.body.querySelector('.authdlg')!.dispatchEvent(new Event('animationend', { bubbles: true })); });
    expect(focused()).toBe(document.body.querySelector('.authdlg__card'));
    render(page(false));
    expect(focused()).toBe(named('Elsewhere'));
  });
});
