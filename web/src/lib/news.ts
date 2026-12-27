/**
 * What is new, told once to every account that signs in while it is current: one dialog, a page for each piece of news.
 * Closing it is kept with the account (`UserPrefs.news`), so no other device shows it again.
 */
import type { UserPrefs } from '@triton/shared';

/** In the order they came. The account keeps the last one it was shown, which stands for those before it as well. */
const NEWS = ['skins', 'gallery'] as const;
export type NewsId = (typeof NEWS)[number];

/** The first local moment all of it is old, 1 February 2027. */
const UNTIL = new Date(2027, 1, 1);

/**
 * The dialog's pages and the one it opens at, or null when there is nothing this account has yet to hear. What it has
 * heard keeps its page: one can leaf back to it.
 */
export function newsDue(
  { news, skin, glassFill, glassBlur }: UserPrefs,
  gallery: boolean,
  now: Date,
): { pages: readonly NewsId[]; first: NewsId } | null {
  if (now >= UNTIL) return null;
  const pages = NEWS.filter((id) => id !== 'gallery' || gallery);
  const heard = NEWS.indexOf(news as NewsId);
  // The skins need no announcing to someone who has already set theirs.
  const found = skin !== undefined || glassFill !== undefined || glassBlur !== undefined;
  const first = pages.find((id) => NEWS.indexOf(id) > heard && !(id === 'skins' && found));
  return first ? { pages, first } : null;
}
