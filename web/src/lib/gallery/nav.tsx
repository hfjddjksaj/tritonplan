/**
 * Where one is in the gallery, and how one gets from page to page without loading it again: the address, links, Back and
 * Forward, and what a change of page asks for (the focus, the scroll position, the name in the tab).
 */
import {
  createContext, useContext, useEffect, useLayoutEffect, useRef, useSyncExternalStore,
  type AnchorHTMLAttributes, type HTMLAttributes, type MouseEvent,
} from 'react';
import { GALLERY_NAME, PRODUCT_NAME } from '../brand';
import { fileId, parseRoute, routePath, type GalleryRoute } from './routes';
import { inTab, keepInTab, takeCheck } from './tab';

/* ------------------------------------------------------------------ where one is */

const watching = new Set<() => void>();
let seen: { address: string; route: GalleryRoute } | null = null;

/** The same object for as long as one is on the same page. */
function here(): GalleryRoute {
  const { pathname, search } = window.location;
  const address = pathname + search;
  if (seen?.address !== address) {
    const route = parseRoute(pathname, search);
    seen = { address, route: seen && routePath(seen.route) === routePath(route) ? seen.route : route };
  }
  return seen.route;
}

const tell = () => { for (const fn of [...watching]) fn(); };

/** Another address for the entry one is on. */
const rewrite = (address: string) => window.history.replaceState(window.history.state, '', address);

/** Puts the proper form of the address in its place. What else is in the query stays. */
function tidy(): void {
  const { pathname, search, hash } = window.location;
  const route = here();
  const [path, own = ''] = routePath(route).split('?') as [string, string?];
  const params = new URLSearchParams(search);
  const written = params.get('course');
  if (pathname === path && (route.page !== 'upload' || written === new URLSearchParams(own).get('course'))) return;
  if (route.page === 'upload') params.delete('course');
  const query = [own, params.toString()].filter(Boolean).join('&');
  rewrite(path + (query && `?${query}`) + hash);
}

function watch(fn: () => void): () => void {
  if (!watching.size) {
    entry = entryKey();
    arriving = had = null;
    window.addEventListener('popstate', onTravel);
    tidy();
  }
  watching.add(fn);
  return () => {
    watching.delete(fn);
    if (!watching.size) window.removeEventListener('popstate', onTravel);
  };
}

export function useRoute(): GalleryRoute {
  // A new function each time: with the same one, React 18 misses the way back to a page for whoever sets state of their own
  // while they render the page after it.
  return useSyncExternalStore(watch, () => here());
}

/**
 * Opens a page. `'replace'` is for an address that turns out to have another form (the newest quarter, the file that took
 * a file's place): it adds no step to go back to, and moves neither the focus nor the page. Another kind of page in the
 * place of this one begins where any other does.
 */
export function go(route: GalleryRoute, how: 'push' | 'replace' = 'push'): void {
  const before = here();
  const path = routePath(route);
  if (path === routePath(before)) return;
  const from = document.activeElement;
  const top = route.page === 'home' ? leftAt(route) : 0;
  if (how === 'replace') {
    rewrite(path);
    // Who is still to have the focus is not changed by it.
    if (route.page !== before.page) arriving = { from, met: true, ...arriving, top };
  } else {
    leave(before);
    entry = Math.random().toString(36).slice(2);
    window.history.pushState({ gallery: entry }, '', path);
    arriving = { from, top };
  }
  tell();
}

/** Back or Forward, after the address has changed and before the page has. */
function onTravel(): void {
  const before = seen?.route;
  if (before) leave(before);
  entry = entryKey();
  tidy();
  if (here() !== before) arriving = { from: document.activeElement, top: leftAt(here()) };
  tell();
}

/* ------------------------------------------------------------------ links */

/** What a plain click on a link does. For whoever has to ask something first. */
export const OpenRoute = createContext<(to: GalleryRoute) => void>(go);

/** A click that means this page. Any other (a new tab, a new window, a download) is the browser's. */
export const isPlainClick = (e: MouseEvent): boolean =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

export function GalleryLink({
  to,
  onClick,
  ...rest
}: { to: GalleryRoute } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>): JSX.Element {
  const open = useContext(OpenRoute);
  return (
    <a
      {...rest}
      href={routePath(to)}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || !isPlainClick(e) || (rest.target && rest.target !== '_self')) return;
        e.preventDefault();
        open(to);
      }}
    />
  );
}

/* ------------------------------------------------------------------ coming back from Google */

const RESULTS = ['ok', 'not-ucsd', 'taken', 'failed'] as const;

export interface Returned {
  /** The file that was to be opened. */
  open: string | null;
  /** How the check with the UCSD account went that this tab had left for. Without one, somebody has written it there. */
  ucsd: (typeof RESULTS)[number] | null;
}

/**
 * Reads `?open=` and `?ucsd=` and takes them out of the address, so that a reload or Back does not repeat them. Once: a
 * second call finds nothing. Not for the render, nor for an effect that takes an empty answer for news, because
 * StrictMode runs both twice.
 */
export function takeReturned(): Returned {
  const { pathname, search, hash } = window.location;
  const params = new URLSearchParams(search);
  const open = params.get('open');
  const ucsd = params.get('ucsd');
  const without = (name: string) => {
    params.delete(name);
    const rest = params.toString();
    return pathname + (rest && `?${rest}`);
  };
  const checked = takeCheck() === without('ucsd');
  const address = without('open');
  if (open !== null || ucsd !== null) rewrite(address + hash);
  return { open: fileId(open), ucsd: (checked && RESULTS.find((r) => r === ucsd)) || null };
}

/* ------------------------------------------------------------------ a change of page */

/** The entry of the browser's history one is on, by the name `go` gave it; the one the page was loaded with has none. */
let entry = '';
const entryKey = () => (window.history.state as { gallery?: string } | null)?.gallery ?? '';
/**
 * Whose position it is: an entry's own, or the front page's, however one comes to it. On a phone that is the list of
 * courses, which is one and the same behind them all.
 */
const spotOf = (route: GalleryRoute) => (route.page === 'home' ? 'home' : entry);
/** The step of the history one is on, by its name. Another address for it (`'replace'`) makes it no other step. */
export const stepNow = (): string => entry;
/** How far down it was when one left it. */
const leftAt = (route: GalleryRoute) => new Map(inTab().left).get(spotOf(route)) ?? 0;
/** So many of them are remembered. */
const LEFT_MAX = 50;
/** The heading on screen. */
let heading: HTMLElement | null = null;
/** The page has changed and is not all there yet. `from`: what had the focus then. `met`: its heading has been seen. */
let arriving: { from: Element | null; top: number; met?: boolean } | null = null;
/** What had the focus when the last heading went. */
let had: Element | null = null;

/** What a page scrolls in: the box around its heading, or any other part of it, that scrolls, or the one under its bar. */
export function scrollerOf(el: HTMLElement): Element {
  const under = el.closest('[data-over]')?.nextElementSibling;
  if (under) return under;
  for (let box = el.parentElement; box; box = box.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(box).overflowY)) return box;
  }
  return document.documentElement;
}

function leave(route: GalleryRoute): void {
  if (!heading || arriving) return; // left before it was there: what is remembered of it holds
  const place = spotOf(route);
  const others = inTab().left.filter(([p]) => p !== place);
  keepInTab({ left: [...others, [place, scrollerOf(heading).scrollTop] as [string, number]].slice(-LEFT_MAX) });
}

/**
 * The heading of a page, once on each. After a change of page it gets the focus, and the box it scrolls in is at its
 * top, or where one left it: after Back and Forward, and always on the front page. A heading may come late, once the page
 * knows what it is about; the focus is then left to whoever has moved on meanwhile. Nothing of this on the first load.
 * One that takes the place of another on the same page has the focus if that went with the other. A dialog over the page
 * keeps it.
 * `ready`: what stands under it is there as well. Until then the page may be too short for the place one is to come back to.
 * `atOnce`: on the first load as well, unless something has it: for a page one has come to read, because the keys that
 * scroll move the box around what has the focus.
 */
export function PageHeading({ ready = true, atOnce = false, ...props }: {
  ready?: boolean;
  atOnce?: boolean;
} & HTMLAttributes<HTMLHeadingElement>): JSX.Element {
  const route = useRoute();
  const ref = useRef<HTMLHeadingElement>(null);
  const fresh = useRef(atOnce);
  useLayoutEffect(() => () => { had = document.activeElement; }, []); // this runs while it is still there
  useEffect(() => {
    const el = ref.current!;
    heading = el;
    const at = document.activeElement;
    const free = !at || at === document.body;
    let take = free && (fresh.current || (had !== null && !had.isConnected));
    fresh.current = false;
    had = null;
    if (arriving) {
      const { from, top, met } = arriving;
      arriving = ready ? null : { from, top, met: true };
      // A dialog that has gone with the page before has given the focus back to where it was opened.
      const closed = from?.isConnected === false && from.closest('[aria-modal]');
      if (!met && (free || at === from || closed)) take = true;
      if (ready) scrollerOf(el).scrollTop = top;
    }
    if (take && !document.querySelector('[aria-modal]')) el.focus({ preventScroll: true });
    return () => {
      if (heading === el) heading = null;
    };
  }, [route, ready]);
  return <h1 tabIndex={-1} {...props} ref={ref} />;
}

/** What the tab says. null: the gallery's own name. Once on each page. */
export function useTitle(page: string | null): void {
  useEffect(() => {
    document.title = page ? `${page} · ${GALLERY_NAME}` : `${GALLERY_NAME} · ${PRODUCT_NAME}`;
  }, [page]);
}
