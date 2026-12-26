/**
 * What the gallery remembers for as long as its tab is open. A page that is loaded again finds it, as phones do with one
 * that has been out of sight for a while, and so does one that Back leads to. A page that is opened anew starts without.
 */
import { SEARCH_MAX } from './course-search';

const KEY = 'triton-planner:gallery-tab:v1';

interface Tab {
  /** How far down each page was when one left it: nav.tsx. */
  left: [place: string, top: number][];
  /** What is typed over the list of courses. */
  search: string;
}

let tab: Tab | null = null;

export function inTab(): Tab {
  return (tab ??= (isBack() && read()) || { left: [], search: '' });
}

export function keepInTab(part: Partial<Tab>): void {
  tab = { ...inTab(), ...part };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(tab));
  } catch {
    /* full or blocked: then only while the page is open */
  }
}

/** For another account: what the last one searched and saw is not theirs to find. */
export function forgetTab(): void {
  tab = null;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* blocked: then nothing was kept */
  }
}

const CHECK = 'triton-planner:gallery-check:v1';

/**
 * This tab leaves for the check at Google. `returnTo`: the address it comes back to, which loads the page anew, so this is
 * kept beside the rest.
 */
export function leaveForCheck(returnTo: string): void {
  try {
    sessionStorage.setItem(CHECK, returnTo);
  } catch {
    /* full or blocked: then the page does not say how the check went */
  }
}

/** Where the check this tab has left for was to come back to, or null. Once. */
export function takeCheck(): string | null {
  try {
    const returnTo = sessionStorage.getItem(CHECK);
    sessionStorage.removeItem(CHECK);
    return returnTo;
  } catch {
    return null;
  }
}

/** This page has been here before: it was loaded again, or come back to. */
function isBack(): boolean {
  const [load] = (performance.getEntriesByType?.('navigation') ?? []) as PerformanceNavigationTiming[];
  return load?.type === 'reload' || load?.type === 'back_forward';
}

function read(): Tab | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<Tab> | null;
    const whole = typeof kept?.search === 'string' && kept.search.length <= SEARCH_MAX && Array.isArray(kept.left)
      && kept.left.every((l) => Array.isArray(l) && typeof l[0] === 'string' && typeof l[1] === 'number');
    return whole ? (kept as Tab) : null;
  } catch {
    return null;
  }
}

/** Tests only: what a page load does. */
export function resetTabForTests(): void {
  tab = null;
}
