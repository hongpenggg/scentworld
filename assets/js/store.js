// Shared loaders and app-wide helpers.

const cache = new Map();

function load(name) {
  if (!cache.has(name)) {
    const url = new URL(`../../data/${name}.json`, import.meta.url);
    const promise = fetch(url).then((res) => {
      if (!res.ok) throw new Error(`Could not load ${name} data (HTTP ${res.status})`);
      return res.json();
    });
    // A failed load is not cached, so a later visit can try again.
    promise.catch(() => cache.delete(name));
    cache.set(name, promise);
  }
  return cache.get(name);
}

export const loadPlaces = () => load('places');
export const loadNotes = () => load('notes');
export const loadOrigins = () => load('origins');
export const loadPostcards = () => load('postcards');
export const loadSources = () => load('sources');

/** Go to a route such as "#discover/note/rose". The query string (the formula) is kept. */
export function navigate(hash) {
  const next = hash.startsWith('#') ? hash : `#${hash}`;
  if (location.hash !== next) location.hash = next;
}

let region;
let timer;

/** Short status message, announced to screen readers. */
export function toast(msg) {
  if (!region) {
    region = document.createElement('div');
    region.className = 'toast';
    region.setAttribute('role', 'status');
    document.body.append(region);
  }
  region.textContent = msg;
  region.classList.add('is-shown');
  clearTimeout(timer);
  timer = setTimeout(() => region.classList.remove('is-shown'), 3200);
}
