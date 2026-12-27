import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { GalleryLink, go, OpenRoute, PageHeading, takeReturned, useRoute, useTitle } from './nav';
import { routePath, type GalleryRoute } from './routes';
import { leaveForCheck, resetTabForTests, takeCheck } from './tab';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = '0b0e1a52-7c1f-4d7e-9a55-3f1f6d1c2b3a';
const HOME: GalleryRoute = { page: 'home' };
const MATH: GalleryRoute = { page: 'course', course: 'MATH 20D', quarter: 'FA26' };
const WINTER: GalleryRoute = { page: 'course', course: 'MATH 20D', quarter: 'WI27' };
const UPLOADS: GalleryRoute = { page: 'uploads' };

let container: HTMLDivElement;
let root: Root;
/** What a click on a link would have done in a browser; jsdom cannot navigate. */
let followed: string[];
const onDocClick = (e: MouseEvent) => {
  const a = (e.target as Element).closest('a');
  if (a && !e.defaultPrevented) followed.push(a.getAttribute('href')!);
  e.preventDefault();
};

beforeEach(() => {
  followed = [];
  window.history.pushState(null, '', '/gallery');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  window.addEventListener('click', onDocClick);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  resetTabForTests();
  window.removeEventListener('click', onDocClick);
  vi.restoreAllMocks();
});

const address = () => window.location.pathname + window.location.search;
const visit = (path: string) => window.history.replaceState(null, '', path);
/** The browser's own Back and Forward, which take effect a moment later. */
const travel = (by: number) => act(async () => {
  const arrived = new Promise((r) => { window.addEventListener('popstate', r, { once: true }); });
  window.history.go(by);
  await arrived;
});

let renders = 0;
function Where() {
  const route = useRoute();
  renders += 1;
  return <p id="where">{routePath(route)}</p>;
}
const where = () => container.querySelector('#where')!.textContent;
const render = (node: ReactNode) => act(() => root.render(node));

describe('an address', () => {
  it.each([
    ['/gallery/math-020d/fa26', '/gallery/MATH-20D/FA26'],
    ['/gallery/f/nonsense', '/gallery'],
    ['/gallery/upload?course=math-20d&x=1', '/gallery/upload?course=MATH-20D&x=1'],
    ['/gallery/MATH-20D/XX99?open=1&ucsd=ok', '/gallery/MATH-20D?open=1&ucsd=ok'],
  ])('%s is replaced by its proper form, %s, and Back is where it was', (written, proper) => {
    visit(written);
    const entries = window.history.length;
    render(<StrictMode><Where /></StrictMode>);
    expect(address()).toBe(proper);
    expect(where()).toBe(routePath({ page: 'home' }) === proper ? '/gallery' : proper.replace(/[?&](x|open|ucsd)=\w+/g, ''));
    expect(window.history.length).toBe(entries);
  });

  it('in its proper form is left alone', () => {
    visit('/gallery/MATH-20D/FA26?x=%20y#z');
    const replaced = vi.spyOn(window.history, 'replaceState');
    render(<Where />);
    expect(replaced).not.toHaveBeenCalled();
  });
});

describe('go', () => {
  it('adds one entry and shows the page; replacing adds none; to where one is, nothing happens', () => {
    render(<Where />);
    const entries = window.history.length;
    act(() => go(MATH));
    expect(address()).toBe('/gallery/MATH-20D/FA26');
    expect(where()).toBe('/gallery/MATH-20D/FA26');
    expect(window.history.length).toBe(entries + 1);
    act(() => go(WINTER, 'replace'));
    expect(where()).toBe('/gallery/MATH-20D/WI27');
    expect(window.history.length).toBe(entries + 1);
    const drawn = renders;
    act(() => go({ ...WINTER }));
    act(() => go({ ...WINTER }, 'replace'));
    expect(window.history.length).toBe(entries + 1);
    expect(renders).toBe(drawn);
  });

  it('Back and Forward show the pages they lead to', async () => {
    render(<Where />);
    act(() => go(MATH));
    act(() => go(UPLOADS));
    await travel(-1);
    expect(where()).toBe('/gallery/MATH-20D/FA26');
    await travel(-1);
    expect(where()).toBe('/gallery');
    await travel(2);
    expect(where()).toBe('/gallery/uploads');
  });
});

describe('GalleryLink', () => {
  const link = () => container.querySelector('a')!;
  const press = (init: MouseEventInit = {}) => act(() => {
    link().dispatchEvent(new MouseEvent(init.button ? 'auxclick' : 'click', { bubbles: true, cancelable: true, ...init }));
  });

  it('is a real link, and a plain click on it stays in the page', () => {
    render(<><Where /><GalleryLink to={MATH} className="btn" aria-current="page">MATH 20D</GalleryLink></>);
    expect(link().outerHTML).toBe('<a class="btn" aria-current="page" href="/gallery/MATH-20D/FA26">MATH 20D</a>');
    press();
    expect(followed).toEqual([]);
    expect(where()).toBe('/gallery/MATH-20D/FA26');
  });

  it.each<[string, MouseEventInit]>([
    ['Ctrl', { ctrlKey: true }], ['Cmd', { metaKey: true }], ['Shift', { shiftKey: true }], ['Alt', { altKey: true }],
    ['the middle button', { button: 1 }],
  ])('with %s the click is left to the browser', (_, init) => {
    render(<><Where /><GalleryLink to={MATH}>MATH 20D</GalleryLink></>);
    press(init);
    if (!init.button) expect(followed).toEqual(['/gallery/MATH-20D/FA26']);
    expect(where()).toBe('/gallery');
  });

  it('with a target it is the browser’s too', () => {
    render(<><Where /><GalleryLink to={MATH} target="_blank">MATH 20D</GalleryLink></>);
    press();
    expect(followed).toEqual(['/gallery/MATH-20D/FA26']);
    expect(where()).toBe('/gallery');
  });

  it('its own onClick comes first, and may keep one here', () => {
    const onClick = vi.fn((e: React.MouseEvent) => e.preventDefault());
    render(<><Where /><GalleryLink to={MATH} onClick={onClick}>MATH 20D</GalleryLink></>);
    press();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(where()).toBe('/gallery');
  });

  it('what a plain click does can be changed from above', () => {
    const open = vi.fn();
    render(<OpenRoute.Provider value={open}><Where /><GalleryLink to={UPLOADS}>Your uploads</GalleryLink></OpenRoute.Provider>);
    press({ ctrlKey: true });
    expect(open).not.toHaveBeenCalled();
    press();
    expect(open.mock.calls).toEqual([[UPLOADS]]);
    expect(where()).toBe('/gallery');
  });
});

describe('takeReturned', () => {
  it('reads what the sign-in added to the address, once, and leaves the rest', async () => {
    visit(`/gallery/MATH-20D/FA26?open=${ID}&ucsd=ok&x=1`);
    leaveForCheck(`/gallery/MATH-20D/FA26?open=${ID}&x=1`);
    render(<Where />);
    const entries = window.history.length;
    expect(takeReturned()).toEqual({ open: ID, ucsd: 'ok' });
    expect(address()).toBe('/gallery/MATH-20D/FA26?x=1');
    expect(window.history.length).toBe(entries);
    expect(takeReturned()).toEqual({ open: null, ucsd: null });
    act(() => go(HOME));
    await travel(-1);
    expect(address()).toBe('/gallery/MATH-20D/FA26?x=1');
    await travel(1);
    expect(address()).toBe('/gallery');
  });

  it.each([
    ['?open=nonsense&ucsd=failed', { open: null, ucsd: 'failed' }],
    ['?ucsd=anything', { open: null, ucsd: null }],
    [`?open=${ID}`, { open: ID, ucsd: null }],
    ['', { open: null, ucsd: null }],
  ])('%s', (query, returned) => {
    visit(`/gallery${query}`);
    leaveForCheck(`/gallery${query.replace(/[?&]ucsd=.*/, '')}`);
    expect(takeReturned()).toEqual(returned);
    expect(address()).toBe('/gallery');
  });

  it.each([null, '/gallery', `/gallery/MATH-20D/FA26?open=${ID.replace('0', '1')}`, '', '{', 'null'])(
    'how a check went counts only for the address it was made for: %s is another',
    (begun) => {
      sessionStorage.clear();
      if (begun !== null) leaveForCheck(begun);
      visit(`/gallery/MATH-20D/FA26?open=${ID}&ucsd=failed`);
      expect(takeReturned()).toEqual({ open: ID, ucsd: null });
      expect(address()).toBe('/gallery/MATH-20D/FA26');
      expect(takeCheck()).toBeNull();
    },
  );
});

describe('a change of page', () => {
  /** A page whose text scrolls in a box of its own, as the gallery's do. */
  function Page() {
    const route = useRoute();
    useTitle(route.page === 'home' ? null : routePath(route));
    return (
      <div>
        <input />
        <a href="/x">Beside</a>
        <div id="scroller" style={{ overflowY: 'auto' }}>
          <PageHeading key={route.page} className="gal-title">{routePath(route)}</PageHeading>
        </div>
      </div>
    );
  }
  const heading = () => container.querySelector('h1')!;
  const scroller = () => container.querySelector('#scroller')!;
  beforeEach(() => render(<StrictMode><Page /></StrictMode>));

  it('leaves the focus where it was on the first load', () => {
    expect(document.activeElement).toBe(document.body);
    expect(heading().outerHTML).toBe('<h1 tabindex="-1" class="gal-title">/gallery</h1>');
  });

  it('gives the focus to the new heading, also when that is the same element', () => {
    const at = vi.spyOn(HTMLElement.prototype, 'focus');
    act(() => go(MATH));
    expect(document.activeElement).toBe(heading());
    expect(at).toHaveBeenLastCalledWith({ preventScroll: true });
    container.querySelector('a')!.focus();
    act(() => go(WINTER));
    expect(document.activeElement).toBe(heading());
    expect(heading().textContent).toBe('/gallery/MATH-20D/WI27');
  });

  it('a correction of the address is no change of page', () => {
    act(() => go(MATH, 'replace'));
    expect(document.activeElement).toBe(document.body);
    container.querySelector('input')!.focus();
    act(() => go(WINTER, 'replace'));
    expect(document.activeElement).toBe(container.querySelector('input'));
  });

  it('takes the focus from nobody who has moved on before the heading came', () => {
    function Late({ ready }: { ready: boolean }) {
      useRoute();
      return <><input />{ready && <PageHeading>Lecture 1</PageHeading>}</>;
    }
    render(<Late ready={false} />);
    act(() => go(MATH));
    render(<Late ready />);
    expect(document.activeElement).toBe(heading());

    render(<Late ready={false} />);
    act(() => go(WINTER));
    container.querySelector('input')!.focus();
    render(<Late ready />);
    expect(document.activeElement).toBe(container.querySelector('input'));
    // And it is over: what comes later is no change of page either.
    container.querySelector('input')!.blur();
    render(<Late ready={false} />);
    render(<Late ready />);
    expect(document.activeElement).toBe(document.body);
  });

  it('comes after a dialog that went with the page before, and not before one that is open', () => {
    const Page = ({ dialogs, ready }: { dialogs: string[]; ready: boolean }) => {
      useRoute();
      return (
        <>
          <button type="button">Opener</button>
          {ready && <PageHeading>Lecture 1</PageHeading>}
          {dialogs.map((id) => <div key={id} id={id} aria-modal="true" tabIndex={-1} />)}
        </>
      );
    };
    const focus = (what: string) => act(() => container.querySelector<HTMLElement>(what)!.focus());
    for (const then of [[], ['next']]) {
      act(() => go(HOME));
      render(<Page dialogs={['first']} ready={false} />);
      focus('#first');
      act(() => go(MATH));
      render(<Page dialogs={then} ready={false} />);
      focus(then.length ? '#next' : 'button'); // as Dialog does: into the next one, or back to who had it
      render(<Page dialogs={then} ready />);
      expect(document.activeElement).toBe(container.querySelector(then.length ? '#next' : 'h1'));
    }
  });

  it('begins at the top, and Back is where one was', async () => {
    scroller().scrollTop = 300;
    act(() => go(MATH));
    expect(scroller().scrollTop).toBe(0);
    scroller().scrollTop = 120;
    act(() => go(WINTER));
    expect(scroller().scrollTop).toBe(0);
    await travel(-1);
    expect(scroller().scrollTop).toBe(120);
    expect(document.activeElement).toBe(heading());
    await travel(-1);
    expect(scroller().scrollTop).toBe(300);
    await travel(2);
    expect(scroller().scrollTop).toBe(0);
  });

  it('the front page is found as it was left, also by a link: on a phone it is the list of courses', () => {
    scroller().scrollTop = 300;
    act(() => go(MATH));
    scroller().scrollTop = 120;
    act(() => go(HOME));
    expect(scroller().scrollTop).toBe(300);
    act(() => go(MATH));
    expect(scroller().scrollTop).toBe(0);
  });

  it('Back is where one was after the page has been loaded again in between, but not after it was opened anew', async () => {
    /** What is left of the page when the browser loads it, in the way it says it did. */
    const load = (type: string) => {
      act(() => root.render(null));
      vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type } as unknown as PerformanceEntry]);
      resetTabForTests();
      render(<Page />);
    };
    scroller().scrollTop = 300;
    act(() => go(MATH));
    scroller().scrollTop = 120;
    act(() => go(WINTER));
    load('reload');
    expect(scroller().scrollTop).toBe(0);
    await travel(-1);
    expect(scroller().scrollTop).toBe(120);
    load('back_forward');
    await travel(-1);
    expect(scroller().scrollTop).toBe(300);

    act(() => go(MATH));
    load('navigate');
    await travel(-1);
    expect(scroller().scrollTop).toBe(0);
  });

  it('another kind of page in its place begins at its top, and takes the focus from nobody', () => {
    act(() => go(MATH));
    scroller().scrollTop = 120;
    act(() => container.querySelector('input')!.focus());
    act(() => go(UPLOADS, 'replace'));
    expect(scroller().scrollTop).toBe(0);
    expect(document.activeElement).toBe(container.querySelector('input'));
  });

  describe('a heading that is there before what stands under it', () => {
    function Early({ ready }: { ready: boolean }) {
      const route = useRoute();
      return <><input /><div id="scroller" style={{ overflowY: 'auto' }}><PageHeading ready={ready}>{routePath(route)}</PageHeading></div></>;
    }
    /** What a browser makes of a position further down than the page goes. */
    const short = () => { scroller().scrollTop = 0; };
    beforeEach(() => {
      render(<Early ready />);
      act(() => go(MATH));
      scroller().scrollTop = 120;
      act(() => go(WINTER));
      render(<Early ready={false} />);
    });

    it('has the focus at once, and the page is where one was as soon as it is long enough', async () => {
      await travel(-1);
      expect(document.activeElement).toBe(heading());
      short();
      container.querySelector('input')!.focus();
      render(<Early ready />);
      expect(scroller().scrollTop).toBe(120);
      expect(document.activeElement).toBe(container.querySelector('input'));
      scroller().scrollTop = 50;
      render(<Early ready={false} />);
      render(<Early ready />);
      expect(scroller().scrollTop).toBe(50);
    });

    it('its position is not for another kind of page that comes in its place, but for another address of its own', async () => {
      await travel(-1);
      short();
      act(() => go({ ...MATH, quarter: 'SP26' }, 'replace'));
      render(<Early ready />);
      expect(scroller().scrollTop).toBe(120);

      act(() => go(WINTER));
      render(<Early ready={false} />);
      await travel(-1);
      scroller().scrollTop = 60; // as far down as there is anything yet
      act(() => go(UPLOADS, 'replace'));
      render(<Early ready />);
      expect(scroller().scrollTop).toBe(0);
    });

    it('left before that, the page is still found where one was', async () => {
      await travel(-1);
      short();
      await travel(1);
      await travel(-1);
      render(<Early ready />);
      expect(scroller().scrollTop).toBe(120);
    });
  });

  describe('a heading that gives way to another on the same page', () => {
    function Two({ first, gap = false }: { first: boolean; gap?: boolean }) {
      useRoute();
      return (
        <>
          <input />
          {!gap && (first ? <section><PageHeading ready={false}>One</PageHeading></section> : <div><PageHeading>Two</PageHeading></div>)}
        </>
      );
    }
    const input = () => container.querySelector('input')!;
    const focused = () => `${document.activeElement!.tagName} ${document.activeElement!.textContent}`;

    it('hands the focus on, also when there is none for a while', () => {
      render(<Two first />);
      act(() => go(MATH));
      expect(focused()).toBe('H1 One');
      render(<Two first={false} />);
      expect(focused()).toBe('H1 Two');
      render(<Two first={false} gap />);
      expect(document.activeElement).toBe(document.body);
      render(<Two first />);
      expect(focused()).toBe('H1 One');
    });

    it('if it had it: not on the first load, and not from whoever has moved on', () => {
      act(() => root.render(null));
      render(<Two first />);
      render(<Two first={false} />);
      expect(document.activeElement).toBe(document.body);
      act(() => go(MATH));
      expect(focused()).toBe('H1 Two');
      input().focus();
      render(<Two first />);
      expect(document.activeElement).toBe(input());
    });
  });

  it('names the page in the tab', () => {
    expect(document.title).toBe('Syllabus Gallery · TritonPlan');
    act(() => go(MATH));
    expect(document.title).toBe('/gallery/MATH-20D/FA26 · Syllabus Gallery');
  });
});
