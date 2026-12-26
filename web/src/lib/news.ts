/**
 * An announcement shown once to every account that signs in while it is current. Closing it is kept with the
 * account (`UserPrefs.news`), so no other device shows it again.
 */
import type { UserPrefs } from '@triton/shared';

/** `until`: the first local moment it is old news, 1 February 2027. */
export const SKINS_NEWS = { id: 'skins', until: new Date(2027, 1, 1) } as const;

/** The skins need no announcing to someone who has already set theirs. */
export function skinsNewsDue({ news, skin, glassFill, glassBlur }: UserPrefs, now: Date): boolean {
  const found = skin !== undefined || glassFill !== undefined || glassBlur !== undefined;
  return news !== SKINS_NEWS.id && !found && now < SKINS_NEWS.until;
}
