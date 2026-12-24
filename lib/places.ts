import { CITIES, LOCATIONS } from "./locations";

export type Place = { id: string; name: string; lat: number; lng: number; count: number; time?: string };
export type Cell = { lat: number; lng: number; count: number };

const DEFAULT_RADIUS_M = 700;
/** Below this, an unlisted spot is shown only to about 1 km so it can't point at someone's home. */
const MIN_EXACT = 5;

export function inIsrael(lat: number, lng: number) {
  return lat >= 29.4 && lat <= 33.4 && lng >= 34.2 && lng <= 35.95;
}

function distanceM(aLat: number, aLng: number, bLat: number, bLng: number) {
  const x = (bLng - aLng) * Math.cos(((aLat + bLat) / 2) * (Math.PI / 180));
  return Math.hypot(x, bLat - aLat) * 111_320;
}

function nearestLocation(lat: number, lng: number) {
  let best = null;
  let bestDistance = Infinity;
  for (const location of LOCATIONS) {
    const d = distanceM(lat, lng, location.lat, location.lng);
    if (d <= (location.radiusM ?? DEFAULT_RADIUS_M) && d < bestDistance) {
      best = location;
      bestDistance = d;
    }
  }
  return best;
}

function areaName(lat: number, lng: number) {
  let name = "";
  let bestDistance = Infinity;
  for (const [city, cLat, cLng] of CITIES) {
    const d = distanceM(lat, lng, cLat, cLng);
    if (d < bestDistance) [name, bestDistance] = [city, d];
  }
  return `אזור ${name}`;
}

export function placeName(lat: number, lng: number) {
  return nearestLocation(lat, lng)?.name ?? areaName(lat, lng);
}

/** Turns ~100 m cells into places: listed locations first, then groups of nearby check-ins. */
export function groupCells(cells: Cell[]): Place[] {
  const listed = new Map(LOCATIONS.map((l) => [l.id, { id: l.id, name: l.name, lat: l.lat, lng: l.lng, time: l.time, count: 0 } as Place]));
  const crowds: Cell[] = [];

  for (const cell of [...cells].sort((a, b) => b.count - a.count)) {
    const location = nearestLocation(cell.lat, cell.lng);
    if (location) {
      listed.get(location.id)!.count += cell.count;
      continue;
    }
    const crowd = crowds.find((c) => distanceM(c.lat, c.lng, cell.lat, cell.lng) <= DEFAULT_RADIUS_M);
    if (crowd) crowd.count += cell.count;
    else crowds.push({ ...cell });
  }

  const unlisted = new Map<string, Place>();
  for (const { lat, lng, count } of crowds) {
    const digits = count >= MIN_EXACT ? 3 : 2;
    const [pLat, pLng] = [Number(lat.toFixed(digits)), Number(lng.toFixed(digits))];
    const id = `${pLat},${pLng}`;
    const existing = unlisted.get(id);
    if (existing) existing.count += count;
    else unlisted.set(id, { id, name: areaName(pLat, pLng), lat: pLat, lng: pLng, count });
  }

  return [...listed.values(), ...unlisted.values()]
    .filter((place) => place.count > 0)
    .sort((a, b) => b.count - a.count);
}
