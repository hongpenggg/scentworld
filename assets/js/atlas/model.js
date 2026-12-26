// Indexes over the places data, and the strength of each place at a given instant.
import { strengthAt, localHour } from './time.js';
import { layerById, rgb } from './glyphs.js';
import { fold } from './ui.js';

const wrap = (h) => ((h % 24) + 24) % 24;
const utcHour = (date) => wrap(date.getTime() / 3600000);

export function buildModel(places) {
  const byId = new Map(places.map((p) => [p.id, p]));
  const cities = new Map();
  const countries = new Map();
  const smells = new Map();
  const push = (map, key, value) => (map.get(key) || map.set(key, []).get(key)).push(value);
  for (const place of places) {
    push(cities, `${place.city}|${place.iso2}`, place);
    push(countries, place.country, place);
    for (const smell of place.smells) {
      const name = smell.note || smell.label;
      const list = smells.get(name) || smells.set(name, new Set()).get(name);
      list.add(place);
    }
  }
  const offsets = new Map();
  let offsetDay = null;
  /** Local hour of a place at an instant. Zone offsets are computed once per day. */
  function hourAt(place, instant) {
    const day = Math.floor(instant.getTime() / 86400000);
    if (day !== offsetDay) {
      offsets.clear();
      offsetDay = day;
    }
    if (!offsets.has(place.tz)) offsets.set(place.tz, wrap(localHour(instant, place.tz) - utcHour(instant)));
    return wrap(utcHour(instant) + offsets.get(place.tz));
  }
  return { places, byId, cities, countries, smells, hourAt };
}

export function strongest(place, hour) {
  let best = null;
  let value = -1;
  for (const smell of place.smells) {
    const s = strengthAt(smell.day, hour);
    if (s > value) {
      best = smell;
      value = s;
    }
  }
  return { smell: best, value: Math.max(0, value) };
}

export function centre(places) {
  // Mean of unit vectors, so groups across the antimeridian stay together.
  let x = 0;
  let y = 0;
  let z = 0;
  for (const p of places) {
    const lat = (p.lat * Math.PI) / 180;
    const lng = (p.lng * Math.PI) / 180;
    x += Math.cos(lat) * Math.cos(lng);
    y += Math.cos(lat) * Math.sin(lng);
    z += Math.sin(lat);
  }
  return { lat: (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI, lng: (Math.atan2(y, x) * 180) / Math.PI };
}

const seedOf = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
};

/**
 * Markers for the globe. Zoomed out, the places of one city share a plume; zoomed in they
 * separate, spread on a small ring when they are too close together to pick.
 */
export function buildMarkers(model, { split, far, enabled }) {
  const markers = [];
  const shown = (p) => p.layers.some((l) => enabled.has(l));
  for (const [key, all] of model.cities) {
    const members = all.filter(shown);
    if (!members.length) continue;
    const mid = centre(members);
    const tight = members.every((p) => Math.abs(p.lat - mid.lat) < 0.7 && Math.abs(((p.lng - mid.lng + 540) % 360) - 180) < 0.9);
    if (members.length > 1 && tight && !split) {
      markers.push(marker(`city:${key}`, members, mid, enabled, [0, 0], 1.15));
      continue;
    }
    const spread = members.length > 1 && tight;
    const ring = spread
      ? [...members].sort((a, b) => Math.atan2(a.lat - mid.lat, a.lng - mid.lng) - Math.atan2(b.lat - mid.lat, b.lng - mid.lng))
      : members;
    const radius = 14 + members.length * 7;
    ring.forEach((p, i) => {
      const angle = Math.PI + (i / ring.length) * Math.PI * 2 + 0.3;
      const offset = spread ? [Math.cos(angle) * radius, Math.sin(angle) * radius] : [0, 0];
      const scale = p.tier === 1 ? 1 : p.tier === 2 ? 0.95 : far ? 0.72 : 0.9;
      markers.push(marker(p.id, [p], spread ? mid : p, enabled, offset, scale));
    });
  }
  return markers;
}

function marker(key, places, at, enabled, offset, scale) {
  const counts = new Map();
  for (const p of places) {
    p.layers.filter((l) => enabled.has(l)).forEach((l, i) => counts.set(l, (counts.get(l) || 0) + (i ? 0.4 : 1)));
  }
  const [first, second = first] = [...counts].sort((a, b) => b[1] - a[1]).map(([l]) => l);
  const layer = layerById.get(first);
  return {
    key, places, offset, scale, lat: at.lat, lng: at.lng,
    color: rgb(layer.color), tip: rgb(layerById.get(second).color), glyph: layer.index,
    seed: seedOf(key), strength: 0, height: 0,
  };
}

export function search(model, query, { placesOnly = false } = {}) {
  const q = fold(query);
  const rank = (text) => {
    const t = fold(text);
    return t.startsWith(q) ? 0 : t.includes(` ${q}`) ? 1 : t.includes(q) ? 2 : 9;
  };
  const found = [];
  const consider = (score, order, title, detail, value) => {
    if (score < 9) found.push({ score: score * 10 + order, title, detail, value });
  };
  for (const p of model.places) {
    const score = Math.min(rank(p.name), placesOnly ? Math.min(rank(p.city), rank(p.country)) : 9);
    consider(score, 2, p.name, `${p.city}, ${p.country}`, placesOnly ? p.id : { kind: 'place', id: p.id });
  }
  if (!placesOnly) {
    for (const [key, list] of model.cities) {
      consider(rank(list[0].city), 0, list[0].city, `City in ${list[0].country}, ${list.length === 1 ? '1 place' : `${list.length} places`}`, { kind: 'city', key });
    }
    for (const [country, list] of model.countries) {
      consider(rank(country), 1, country, `Country, ${list.length === 1 ? '1 place' : `${list.length} places`}`, { kind: 'country', country });
    }
    for (const [name, set] of model.smells) {
      consider(rank(name), 3, name, `Smell, ${set.size === 1 ? '1 place' : `${set.size} places`}`, { kind: 'smell', name });
    }
  }
  return found.sort((a, b) => a.score - b.score || a.title.localeCompare(b.title)).slice(0, 9);
}
