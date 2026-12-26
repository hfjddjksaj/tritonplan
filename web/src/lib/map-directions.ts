/** The way to a building on Google Maps. Apart from buildings.ts, which is part of the planner's first load: only the map asks for it. */
import { placeQuery, type MapsTarget } from './buildings';

/** Google's own name for a travel mode. It has no scooter, and walking is the honest stand-in. */
export type MapsTravelMode = 'walking' | 'bicycling';

/**
 * Directions from one place to another (user-initiated navigation only).
 *
 * ⚠ Not `googleMapsLink(destination)`. Linking to a SEARCH for the far
 * building drops the half a reader came for — they are looking at a route and
 * asking to take it with them, not asking where the building is.
 */
export function googleMapsDirections(
  origin: MapsTarget,
  destination: MapsTarget,
  travelmode: MapsTravelMode = 'walking',
): string {
  const params = new URLSearchParams({
    api: '1',
    origin: placeQuery(origin),
    destination: placeQuery(destination),
    travelmode,
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
