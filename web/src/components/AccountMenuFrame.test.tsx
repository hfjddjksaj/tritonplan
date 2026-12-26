import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Me } from '../lib/cloud/api';
import { nav } from '../lib/nav';
import { makeTestBoot } from '../test/boot';
import { AccountMenu } from './AccountMenu';
import { AccountMenuFrame } from './AccountMenuFrame';
import { MenuRow } from './MenuRow';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const me: Me = { email: 'Student@ucsd.edu', hasPassword: true, hasGoogle: false };
const STAYS = 'Files you added to the gallery stay there, without any link to you.';

let container: HTMLDivElement;
let root: Root;
let requests: string[];

beforeEach(() => {
  requests = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    requests.push(`${init?.method ?? 'GET'} ${url}`);
    return new Response('{"ok":true}', { status: 200 });
  }));
  vi.spyOn(nav, 'assign').mockImplementation(() => {});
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

const accountButton = () => container.querySelector<HTMLButtonElement>('.acctbtn')!;
const press = (label: string) => act(async () => {
  const el = [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((b) => b.textContent === label);
  if (!el) throw new Error(`no row "${label}"`);
  el.click();
  for (let i = 0; i < 10; i++) await Promise.resolve();
});
const frame = (p: Partial<Parameters<typeof AccountMenuFrame>[0]> = {}) => act(async () => root.render(
  <AccountMenuFrame me={me} gallery onFlash={() => {}} onSignOut={() => {}} rows={() => null} {...p} />,
));

describe('AccountMenuFrame', () => {
  it("puts a menu's own rows between the head and the account's, and its dialogs outside the menu", async () => {
    const own = vi.fn();
    const onOpen = vi.fn();
    await frame({
      onOpen,
      rows: (choose) => <MenuRow icon={null} onClick={choose(own)}>Your uploads</MenuRow>,
      children: () => <p id="own-dialog" />,
    });
    expect(container.querySelector('#own-dialog')!.closest('.menu-wrap')).toBeNull();
    expect(onOpen).not.toHaveBeenCalled();
    act(() => accountButton().click());
    expect(onOpen).toHaveBeenCalledTimes(1);
    const menu = container.querySelector('[role="menu"]')!;
    expect(menu.firstElementChild!.textContent).toBe('SSigned in asStudent@ucsd.edu');
    expect([...menu.querySelectorAll('[role="menuitem"], [role="separator"]')].map((el) => el.textContent || '—')).toEqual([
      '—', 'Your uploads', '—', 'Change password', 'Sign out', 'Delete account…',
    ]);
    await press('Your uploads');
    expect(own).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(onOpen).toHaveBeenCalledTimes(1); // closing is not opening
  });

  it('gets the focus back from a dialog that one of its rows has opened', async () => {
    await frame();
    act(() => accountButton().click());
    const row = [...container.querySelectorAll<HTMLElement>('[role="menuitem"]')].at(-1)!;
    act(() => row.focus());
    await press('Delete account…');
    expect(document.activeElement).toBe(document.body.querySelector('[role="dialog"] input'));
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(accountButton());
  });

  it('says that the account is deleted before the page is left, and only then', async () => {
    const order: string[] = [];
    vi.mocked(nav.assign).mockImplementation((to) => { order.push(to); });
    await frame({ onDeleted: () => { order.push('deleted'); } });
    act(() => accountButton().click());
    await press('Delete account…');
    const input = document.body.querySelector<HTMLInputElement>('[role="dialog"] input')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, me.email);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const go = () => act(async () => {
      input.form!.requestSubmit();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    vi.mocked(fetch).mockResolvedValueOnce(new Response('{"error":"server"}', { status: 500 }));
    await go();
    expect(order).toEqual([]);
    await go();
    expect(order).toEqual(['deleted', '/']);
  });

  it('shows the account it is given now; only a Google disconnected here is remembered, for that account', async () => {
    const both = { ...me, hasGoogle: true };
    const rowsNow = () => [...container.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent);
    await frame({ me: both });
    act(() => accountButton().click());
    await press('Disconnect Google');
    act(() => accountButton().click());
    expect(rowsNow()).toEqual(['Change password', 'Sign out', 'Delete account…']);
    await frame({ me: { ...both } }); // the caller's own copy may be older than the click
    expect(rowsNow()).toEqual(['Change password', 'Sign out', 'Delete account…']);
    await frame({ me: { email: 'other@ucsd.edu', hasPassword: true, hasGoogle: true } });
    expect(container.querySelector('.menu__email')!.textContent).toBe('other@ucsd.edu');
    expect(accountButton().textContent).toBe('O');
    expect(rowsNow()).toEqual(['Change password', 'Disconnect Google', 'Sign out', 'Delete account…']);
    await frame({ me: { email: 'other@ucsd.edu', hasPassword: false, hasGoogle: true } });
    expect(rowsNow()).toEqual(['Set a password', 'Sign out', 'Delete account…']);
  });

  it('signing out is what the caller makes of it, who may ask first in a dialog of its own', async () => {
    const onSignOut = vi.fn();
    await frame({ onSignOut, children: (dialog?: string) => dialog && <p id="own-dialog">{dialog}</p> });
    act(() => accountButton().click());
    await press('Sign out');
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(requests).toEqual([]);
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(container.querySelector('#own-dialog')).toBeNull();
    act(() => onSignOut.mock.calls[0]![0]('leaving'));
    expect(container.querySelector('#own-dialog')!.textContent).toBe('leaving');
  });
});

describe('one dialog at a time', () => {
  const dialogs = () => [...document.body.querySelectorAll('[role="dialog"]')].map((d) => d.getAttribute('aria-label'));
  const OWN = [['Share with friends', 'Share with friends'], ['Calendar subscription', 'Calendar subscription']] as const;
  const ACCOUNT = [['Change password', 'Change password'], ['Delete account…', 'Delete account']] as const;
  const pairs = OWN.flatMap((o) => ACCOUNT.flatMap((a) => [[o, a], [a, o]] as const));

  beforeEach(async () => {
    const boot = makeTestBoot();
    await act(async () => root.render(
      <AccountMenu
        me={me} terms={boot.terms ?? { version: 1, activeTermKey: '', terms: {} }} sharePlans={[]}
        onFlash={() => {}} flush={async () => {}}
      />,
    ));
    boot.engine.dispose();
  });

  // The backdrop stops the mouse; by keyboard the account button is still there.
  it.each(pairs.map(([a, b]) => [a[0], b[0], a[1], b[1]]))('%s, then %s: the second replaces the first', async (first, second, one, two) => {
    act(() => accountButton().click());
    await press(first);
    expect(dialogs()).toEqual([one]);
    act(() => accountButton().click());
    expect(dialogs()).toEqual([one]); // looking into the menu closes nothing
    await press(second);
    expect(dialogs()).toEqual([two]);
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(dialogs()).toEqual([]);
  });

  it.each(['Share with friends', 'Change password'])('a row without a dialog leaves %s open', async (name) => {
    act(() => accountButton().click());
    await press(name);
    act(() => accountButton().click());
    await press('Import from old TritonPlan');
    expect(dialogs()).toEqual([name]);
  });
});

describe('Delete account', () => {
  const dialogText = () => document.body.querySelector('[role="dialog"]')!.textContent;

  it.each([[true], [undefined], [false]])("in the planner's menu, with the gallery open: %s", async (gallery) => {
    const boot = makeTestBoot();
    await act(async () => root.render(
      <AccountMenu
        me={me} gallery={gallery} terms={boot.terms ?? { version: 1, activeTermKey: '', terms: {} }} sharePlans={[]}
        onFlash={() => {}} flush={async () => {}}
      />,
    ));
    act(() => accountButton().click());
    await press('Delete account…');
    expect(dialogText()).toContain("your calendar link. It can't be undone.");
    expect(dialogText()!.includes(STAYS)).toBe(gallery === true);
    boot.engine.dispose();
  });

  it('says what stays in the gallery from any other menu too', async () => {
    await frame();
    act(() => accountButton().click());
    await press('Delete account…');
    expect(dialogText()).toContain(STAYS);
  });
});
