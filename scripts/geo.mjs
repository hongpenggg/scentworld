// Which country is a point in? Used by the data validator (world-atlas countries, 1:50m).
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';

const require = createRequire(import.meta.url);
const topology = require('world-atlas/countries-50m.json');
const numericByAlpha2 = require('./iso3166.json');

// Shapes that world-atlas draws separately (without an ISO number), by the country they are filed under.
const EXTRA_SHAPES = { XK: ['Kosovo'], CY: ['N. Cyprus'], SO: ['Somaliland'] };

let shapes;
function load() {
  if (shapes) return shapes;
  shapes = feature(topology, topology.objects.countries).features.map((f) => {
    const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    return { id: f.id, name: f.properties.name, polygons };
  });
  return shapes;
}

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Even-odd over every ring, so holes (Lesotho inside South Africa) are respected.
const inShape = (shape, lng, lat) =>
  shape.polygons.some((rings) => rings.reduce((inside, ring) => inside !== inRing(lng, lat, ring), false));

export function distanceKm(aLat, aLng, bLat, bLng) {
  const rad = Math.PI / 180;
  const h = Math.sin(((bLat - aLat) * rad) / 2) ** 2
    + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLng - aLng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Approximate distance from a point to a country's outline, in km. */
function distanceToOutline(shape, lng, lat) {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180);
  const project = ([x, y]) => [((((x - lng) % 360) + 540) % 360 - 180) * kx, (y - lat) * 110.57];
  let best = Infinity;
  for (const rings of shape.polygons) {
    for (const ring of rings) {
      let [ax, ay] = project(ring[0]);
      for (let i = 1; i < ring.length; i++) {
        const [bx, by] = project(ring[i]);
        const dx = bx - ax;
        const dy = by - ay;
        const len = dx * dx + dy * dy;
        const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
        best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
        ax = bx;
        ay = by;
      }
    }
  }
  return best;
}

export const isCountryCode = (iso2) => iso2 === 'XK' || Object.hasOwn(numericByAlpha2, iso2);

const BORDER_KM = 20; // the point is inside a neighbour, this close to the expected country
const COAST_KM = 60; // the point is at sea, this close (coasts and small islands are simplified)

/** @returns {{ok:boolean, unverified?:boolean, message?:string}} */
export function checkCountry(iso2, lat, lng) {
  const names = EXTRA_SHAPES[iso2] ?? [];
  const numeric = numericByAlpha2[iso2];
  const all = load();
  const expected = all.filter((s) => (numeric && s.id === numeric) || names.includes(s.name));
  if (!expected.length) {
    return { ok: true, unverified: true, message: `no 1:50m shape for "${iso2}", country not verified` };
  }
  if (expected.some((s) => inShape(s, lng, lat))) return { ok: true };
  const other = all.find((s) => !expected.includes(s) && inShape(s, lng, lat));
  const km = Math.min(...expected.map((s) => distanceToOutline(s, lng, lat)));
  if (km <= (other ? BORDER_KM : COAST_KM)) return { ok: true };
  return {
    ok: false,
    message: `iso2 "${iso2}" but the point is ${other ? `in ${other.name}` : 'at sea'}, ${Math.round(km)} km from ${iso2}`,
  };
}
