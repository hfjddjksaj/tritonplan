import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Me } from '../lib/cloud/api';
import { nav } from '../lib/nav';
import { makeTestBoot } from '../test/boot';
import { AccountMenu } from './AccountMenu';
import { AccountMenuFrame, MenuRow } from './AccountMenuFrame';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const me: Me = { email: 'Student@ucsd.edu', hasPassword: true, hasGoogle: false };
const STAYS = 'Files you added to the gallery stay there, without any link to you.';

let container: HTMLDivElement;
let root: Root;
let requests: string[];
let assign: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  requests = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    requests.push(`${init?.method ?? 'GET'} ${url}`);
    return new Response('{"ok":true}', { status: 200 });
  }));
  assign = vi.spyOn(nav, 'assign').mockImplementation(() => {});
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
  <AccountMenuFrame me={me} gallery onFlash={() => {}} flush={async () => {}} outTo={() => '/'} rows={() => null} {...p} />,
));

describe('AccountMenuFrame', () => {
  it("puts a menu's own rows between the head and the account's, and its dialogs outside the menu", async () => {
    const own = vi.fn();
    const onOpen = vi.fn();
    await frame({
      onOpen,
      rows: (choose) => <MenuRow icon={null} onClick={choose(own)}>Your uploads</MenuRow>,
      children: <p id="own-dialog" />,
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

  it('signing out leads where the caller says, asked once the session is over', async () => {
    let at = '/gallery';
    await frame({ outTo: () => at, flush: async () => { at = '/gallery/MATH-20D/FA26'; } });
    act(() => accountButton().click());
    await press('Sign out');
    expect(requests).toEqual(['POST /api/auth/logout']);
    expect(assign.mock.calls).toEqual([['/gallery/MATH-20D/FA26']]);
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
