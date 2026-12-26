// Explore: the Atlas. Owns the state (hour, layers, selection), routes and the controls.
// three.js is imported only when the browser can draw it; the list works without.
import { loadPlaces, loadOrigins, loadPostcards, loadSources, navigate } from '../store.js';
import { noteId } from '../library.js';
import { el, combobox, clock } from './ui.js';
import { LAYERS, glyphIcon } from './glyphs.js';
import { instantFor, localHour, subsolarPoint } from './time.js';
import { buildModel, buildMarkers, centre, search, strongest } from './model.js';
import { createList } from './list.js';
import { placeView, compareView } from './panels.js';
import { originIndex, originTour } from './origins.js';
import { postcardIndex, postcardView } from './postcards.js';

const SPLIT_DIST = 1.9;
const VISITOR_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const narrow = window.matchMedia('(max-width: 760px)');

let app = null;
let opened = false;

function ensureStyles() {
  const href = new URL('../../css/atlas.css', import.meta.url).href;
  const existing = [...document.querySelectorAll('link[rel="stylesheet"]')].find((l) => l.href === href);
  if (existing) return Promise.resolve();
  return new Promise((resolve) => {
    document.head.append(el('link', { rel: 'stylesheet', href, onload: resolve, onerror: resolve }));
  });
}

export async function mount(root) {
  if (app) return;
  const styles = ensureStyles();
  const status = el('p', { class: 'section-message', role: 'status', text: 'Loading the atlas…' });
  root.replaceChildren(status);
  try {
    const [places, sources] = await Promise.all([loadPlaces(), loadSources().catch(() => ({})), styles]);
    app = createApp(root, buildModel(places), sources);
    await app.startGlobe();
  } catch (error) {
    console.error(error);
    app = null;
    root.replaceChildren(el('div', { class: 'section-message' },
      el('p', { text: 'The atlas could not load its places. Check your connection and try again.' }),
      el('button', { type: 'button', class: 'btn', text: 'Try again', onclick: () => location.reload() })));
  }
}

export function route(parts = []) {
  app?.route(parts[0] === 'explore' ? parts.slice(1) : parts);
}

export function unmount() {
  app?.suspend();
}

function createApp(root, model, sources) {
  const state = {
    hour: 0, base: new Date(), instant: new Date(), refTz: VISITOR_TZ, refName: null,
    enabled: new Set(LAYERS.map((l) => l.id)),
    wantList: false, selected: null, routeKey: null, routed: false,
  };
  state.hour = localHour(state.instant, state.refTz);
  let globe = null;
  let view = null;
  let markers = [];
  let split = false;
  let far = true;
  let returnFocus = null;
  let listening = false;
  let routeToken = 0;

  /* ---------- structure ---------- */

  const canvas = el('canvas', {
    class: 'at-canvas', tabindex: '0', role: 'application',
    'aria-label': 'Globe of smells. Arrow keys turn it, plus and minus zoom, Enter opens the place in the middle. Every place is also in the list view.',
  });
  const labels = el('div', { class: 'at-labels', 'aria-hidden': 'true' });
  const tip = el('div', { class: 'at-tip', role: 'status', hidden: true });
  const list = createList(model);

  const searchBox = combobox({
    label: 'Search places, cities, countries and smells',
    placeholder: 'Search a city or a smell',
    search: (q) => search(model, q),
    choose: chooseResult,
  });
  const layerButtons = LAYERS.map((layer) => {
    const count = model.places.filter((p) => p.layers.includes(layer.id)).length;
    const button = el('button', {
      type: 'button', 'aria-pressed': 'true', class: 'at-layer',
      onclick: () => {
        const on = !state.enabled.has(layer.id);
        state.enabled[on ? 'add' : 'delete'](layer.id);
        button.setAttribute('aria-pressed', String(on));
        refreshMarkers();
        list.setLayers(state.enabled);
      },
    }, glyphIcon(layer.id, 13), el('span', { text: layer.label }),
    el('span', { class: 'at-layer-count', text: String(count) }), el('span', { class: 'visually-hidden', text: ' places' }));
    button.style.setProperty('--layer', layer.color);
    return button;
  });

  const listToggle = el('button', {
    type: 'button', 'aria-pressed': 'false', text: 'List',
    onclick: () => {
      state.wantList = !state.wantList;
      if (state.wantList && narrow.matches && view) navigate('#explore');
      showList();
    },
  });
  const tools = [
    ['origin', 'Origins'], ['postcards', 'Postcards'], ['compare', 'Compare'],
  ].map(([name, text]) => el('a', { href: `#explore/${name}`, 'data-tool': name, text }));

  const timeText = el('p', { class: 'at-time-text' });
  const slider = el('input', {
    type: 'range', min: '0', max: '24', step: '0.25', id: 'at-hour',
    oninput: () => setHour(Number(slider.value)),
  });
  const dock = el('div', { class: 'at-dock' },
    el('label', { for: 'at-hour', class: 'visually-hidden', text: 'Time of day' }),
    el('div', { class: 'at-dock-top' }, timeText,
      el('button', { type: 'button', class: 'at-now', text: 'Now', onclick: now })),
    slider,
    el('div', { class: 'at-ticks', 'aria-hidden': 'true' }, ['00', '06', '12', '18', '24'].map((t) => el('span', { text: t }))),
    el('p', { class: 'at-estimate', text: 'Plume strength is a modelled estimate.' }));

  const zoom = el('div', { class: 'at-zoom' },
    el('button', { type: 'button', 'aria-label': 'Zoom in', text: '+', onclick: () => globe?.zoomBy(0.65) }),
    el('button', { type: 'button', 'aria-label': 'Zoom out', text: '−', onclick: () => globe?.zoomBy(1.55) }));

  const panelBody = el('div', { class: 'at-panel-body' });
  const expand = el('button', {
    type: 'button', class: 'at-expand', 'aria-expanded': 'false', text: 'Expand',
    onclick: () => {
      const on = !stage.classList.contains('is-tall');
      stage.classList.toggle('is-tall', on);
      expand.setAttribute('aria-expanded', String(on));
      expand.textContent = on ? 'Shrink' : 'Expand';
    },
  });
  const panel = el('aside', { class: 'at-panel', hidden: true },
    el('div', { class: 'at-panel-bar' }, expand,
      el('button', { type: 'button', class: 'at-close', text: 'Close', onclick: () => navigate('#explore') })),
    panelBody);

  const topbar = el('div', { class: 'at-top' }, searchBox,
    el('div', { class: 'at-layers-bar', role: 'group', 'aria-label': 'Scent layers' }, layerButtons));
  const toolbar = el('nav', { class: 'at-tools', 'aria-label': 'Atlas views' }, tools, listToggle);
  const stage = el('div', { class: 'atlas on-dark' },
    el('h1', { class: 'visually-hidden', text: 'Explore the scent atlas' }),
    canvas, labels, tip, list.node, topbar, toolbar, zoom, dock, panel);
  root.replaceChildren(stage);

  /* ---------- time ---------- */

  function setHour(hour) {
    state.hour = hour;
    state.instant = instantFor(state.refTz, hour, state.base);
    refreshTime();
  }
  function now() {
    state.base = state.instant = new Date();
    state.hour = localHour(state.instant, state.refTz);
    refreshTime();
  }
  function setReference(tz, name) {
    state.refTz = tz;
    state.refName = name;
    state.base = state.instant;
    state.hour = localHour(state.instant, tz);
  }
  function refreshTime() {
    slider.value = String(state.hour);
    const text = `${clock(state.hour)} ${state.refName ? `in ${state.refName}` : 'where you are'}`;
    timeText.textContent = text;
    slider.setAttribute('aria-valuetext', text);
    globe?.setSun(subsolarPoint(state.instant));
    refreshStrengths();
    globe?.updateMarkers();
    view?.update();
    list.update(state.instant);
  }
  function refreshStrengths() {
    for (const m of markers) {
      m.strength = m.places.reduce((max, p) => Math.max(max, strongest(p, model.hourAt(p, state.instant)).value), 0);
    }
  }

  /* ---------- globe ---------- */

  function refreshMarkers() {
    if (!globe) return;
    markers = buildMarkers(model, { split, far, enabled: state.enabled });
    refreshStrengths();
    globe.setMarkers(markers);
    drawLabels();
  }
  function onZoom(dist) {
    const nextSplit = dist < SPLIT_DIST;
    const nextFar = dist > 2.6;
    if (nextSplit === split && nextFar === far) return;
    split = nextSplit;
    far = nextFar;
    refreshMarkers();
  }

  let stops = [];
  let stopIndex = 0;
  function drawLabels() {
    if (!globe) return;
    const { dist, width, height } = globe.view();
    // Labels keep clear of the controls.
    const origin = stage.getBoundingClientRect();
    const taken = [searchBox, ...layerButtons, toolbar, dock, zoom].map((node) => {
      const r = node.getBoundingClientRect();
      return [r.left - origin.left, r.top - origin.top, r.right - origin.left, r.bottom - origin.top];
    });
    const nodes = [];
    const place = (text, x, y, className) => {
      const w = text.length * 7.2 + 14;
      const box = [x - w / 2, y, x + w / 2, y + 20];
      if (box[0] < 4 || box[2] > width - 4 || y < 4 || y > height - 24) return;
      if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) return;
      taken.push(box);
      const node = el('span', { class: className, text });
      node.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translateX(-50%)`;
      nodes.push(node);
    };
    if (stops.length) {
      stops.forEach((s, i) => {
        const rad = Math.PI / 180;
        const p = globe.project([Math.cos(s.lat * rad) * Math.sin(s.lng * rad), Math.sin(s.lat * rad), Math.cos(s.lat * rad) * Math.cos(s.lng * rad)]);
        if (p) place(`${i + 1}. ${s.place}`, p[0], p[1] - 10, i === stopIndex ? 'at-stop-label is-active' : 'at-stop-label');
      });
    } else {
      const picked = (m) => m.places.find((q) => state.selected?.has(q.id));
      const label = (m) => {
        const p = globe.project(m.vec);
        if (!p) return;
        const chosen = picked(m);
        const text = chosen ? chosen.name : m.places.length > 1 || !split ? m.places[0].city : m.places[0].name;
        place(text, p[0] + m.offset[0], p[1] - m.offset[1] + 8, chosen ? 'is-active' : '');
      };
      const ordered = markers
        .filter((m) => picked(m) || dist < 2.7)
        .sort((a, b) => Number(!!picked(b)) - Number(!!picked(a)) || a.places[0].tier - b.places[0].tier || b.places.length - a.places.length);
      // Places fanned out around their city get a spoke back to where the city really is.
      ordered.filter(picked).forEach(label);
      const cities = new Set();
      const spokes = [];
      for (const m of ordered) {
        if (!m.offset[0] && !m.offset[1]) continue;
        const p = globe.project(m.vec);
        if (!p || p[0] < 0 || p[0] > width || p[1] < 0 || p[1] > height) continue;
        const spoke = el('i', { class: 'at-spoke' });
        spoke.style.width = `${Math.round(Math.hypot(...m.offset))}px`;
        spoke.style.transform = `translate(${Math.round(p[0])}px, ${Math.round(p[1])}px) rotate(${Math.atan2(-m.offset[1], m.offset[0]).toFixed(3)}rad)`;
        spokes.push(spoke);
        const { city, iso2 } = m.places[0];
        if (cities.has(`${city}|${iso2}`)) continue;
        cities.add(`${city}|${iso2}`);
        place(city, p[0], p[1] - 10, 'at-city-label');
      }
      nodes.unshift(...spokes);
      const limit = spokes.length + cities.size + 28;
      for (const m of ordered) {
        if (nodes.length >= limit) break;
        if (!picked(m)) label(m);
      }
    }
    labels.replaceChildren(...nodes);
  }

  function hover(marker) {
    if (!marker) {
      tip.hidden = true;
      return;
    }
    const p = globe.project(marker.vec);
    if (!p) return;
    const first = marker.places[0];
    const many = marker.places.length > 1;
    const best = strongest(first, model.hourAt(first, state.instant));
    tip.replaceChildren(
      el('span', { class: 'at-tip-name', text: many ? first.city : first.name }),
      el('span', { text: many ? `${marker.places.length} places. Select to zoom in.` : `${first.city}, ${first.country}. Strongest now: ${best.smell.label.toLowerCase()}.` }));
    tip.hidden = false;
    const { width } = globe.view();
    const x = Math.max(110, Math.min(width - 110, p[0] + marker.offset[0]));
    tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(p[1] - marker.offset[1] - marker.height - 8)}px) translate(-50%, -100%)`;
  }

  function onPick(marker) {
    tip.hidden = true;
    if (marker.places.length > 1) globe.flyTo(marker, { distance: 1.55 });
    else navigate(`#explore/place/${marker.places[0].id}`);
  }

  async function startGlobe() {
    try {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) throw new Error('WebGL 2 is not available');
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      const [{ createGlobe }, { loadLand }] = await Promise.all([import('./globe.js'), import('./geo.js')]);
      const geo = await loadLand();
      globe = createGlobe({
        canvas, geo,
        reducedMotion: () => motion.matches,
        onFrameView: () => {
          drawLabels();
          if (document.activeElement === canvas && canvas.matches(':focus-visible')) {
            const v = globe.view();
            hover(globePick(v));
          } else tip.hidden = true;
        },
        onPick, onHover: hover, onZoom,
        onLost: () => loseGlobe('The globe stopped drawing, so here is every place as a list. Reload to try the globe again.'),
      });
      globe.setInsets(insets());
      globe.start(opening());
      refreshMarkers();
      refreshTime();
    } catch (error) {
      console.warn('Atlas globe unavailable:', error);
      loseGlobe('This browser cannot draw the globe, so here is every place as a list.');
    }
  }
  // The marker nearest the middle of the free area, for keyboard users.
  function globePick(v) {
    const x = (v.width - v.inset.right + v.inset.left) / 2;
    const y = (v.height - v.inset.bottom + v.inset.top) / 2;
    let best = null;
    let distance = 90;
    for (const m of markers) {
      const p = globe.project(m.vec);
      if (!p) continue;
      const d = Math.hypot(p[0] + m.offset[0] - x, p[1] - m.offset[1] - y);
      if (d < distance) {
        best = m;
        distance = d;
      }
    }
    return best;
  }
  function loseGlobe(message) {
    globe?.destroy();
    globe = null;
    stage.classList.add('no-globe');
    list.say(message);
    listToggle.hidden = true;
    showList();
    refreshTime();
  }

  function visitorPoint() {
    const same = model.places.find((p) => p.tz === VISITOR_TZ);
    if (same) return { lat: Math.max(-35, Math.min(40, same.lat)), lng: same.lng };
    return { lat: 22, lng: -new Date().getTimezoneOffset() / 4 };
  }
  // The one opening move: the Earth turns to face the visitor.
  function opening() {
    const target = visitorPoint();
    return motion.matches || opened ? target : { lat: target.lat * 0.3, lng: target.lng - 75 };
  }

  function insets() {
    const open = !panel.hidden;
    if (narrow.matches) {
      const h = stage.clientHeight || window.innerHeight;
      return { top: open ? 56 : topbar.offsetHeight + 8, bottom: open ? Math.round(h * 0.52) + 70 : dock.offsetHeight + toolbar.offsetHeight + 8 };
    }
    return { right: open ? panel.offsetWidth : 0, bottom: dock.offsetHeight + 4, top: 12 };
  }

  function showList() {
    const on = state.wantList || !globe;
    list.node.hidden = !on;
    stage.classList.toggle('is-list', on);
    listToggle.setAttribute('aria-pressed', String(state.wantList));
    listToggle.textContent = state.wantList ? 'Globe' : 'List';
    tip.hidden = true;
    globe?.setPaused(on);
    list.setLayers(state.enabled);
    list.update(state.instant);
  }

  function chooseResult(result) {
    if (result.kind === 'place') return navigate(`#explore/place/${result.id}`);
    if (result.kind === 'smell' || !globe || state.wantList) {
      state.wantList = true;
      if (view) navigate('#explore');
      showList();
      const text = result.kind === 'smell' ? result.name : result.kind === 'country' ? result.country : model.cities.get(result.key)[0].city;
      list.setFilter(text);
      list.node.querySelector('input').focus();
      return;
    }
    if (view) navigate('#explore');
    const places = result.kind === 'city' ? model.cities.get(result.key) : model.countries.get(result.country);
    globe.flyTo(centre(places), { distance: result.kind === 'city' ? 1.55 : 2.3 });
    canvas.focus({ preventScroll: true });
  }

  /* ---------- routes and panel ---------- */

  async function render(parts) {
    const [kind, a, b] = parts;
    const missing = (what) => ({
      node: el('article', {}, el('h2', { tabindex: '-1', text: `${what} not found` }),
        el('p', { text: 'The link may be out of date. Search for it above, or open the list of all places.' })),
      title: `${what} not found`, update() {},
    });
    const ctx = {
      model, sources,
      hour: () => state.hour,
      showStop(all, i) {
        stops = all;
        stopIndex = i;
        globe?.setArcs(all, Math.max(0, i - 1));
        globe?.flyTo(all[i], { distance: narrow.matches ? undefined : globe.view().fitDist * 0.85, duration: 1400 });
        drawLabels();
      },
    };
    if (kind === 'place') {
      const place = model.byId.get(a);
      return place ? { ...placeView(ctx, place), place } : missing('Place');
    }
    if (kind === 'compare') {
      const first = model.byId.get(a);
      const second = model.byId.get(b);
      return { ...compareView(ctx, first, second), place: first, pair: [first, second].filter(Boolean) };
    }
    if (kind === 'origin') {
      const origins = await loadOrigins();
      if (!a) return originIndex(origins);
      const origin = origins.find((o) => noteId(o.note) === a);
      return origin ? originTour(ctx, origin, 0) : missing('Note');
    }
    if (kind === 'postcards') {
      const cards = await loadPostcards();
      if (!a) return postcardIndex(ctx, cards);
      const card = cards.find((c) => c.id === a);
      return card ? postcardView(ctx, card) : missing('Postcard');
    }
    return null;
  }

  async function handleRoute(parts) {
    resume();
    const key = parts.join('/');
    if (key === state.routeKey) {
      globe?.resize();
      return;
    }
    const first = !state.routed;
    state.routed = true;
    state.routeKey = key;
    const token = ++routeToken;
    let next;
    try {
      next = await render(parts);
    } catch (error) {
      console.error(error);
      next = {
        node: el('article', {}, el('h2', { tabindex: '-1', text: 'This could not load' }),
          el('p', { text: 'Check your connection, close this panel and try again.' })),
        title: 'This could not load', update() {},
      };
    }
    if (token !== routeToken) return;
    const wasOpen = !!view;
    if (!wasOpen && next && !first) returnFocus = document.activeElement;
    const hadFocus = panel.contains(document.activeElement);
    view = next;
    stops = [];
    globe?.setArcs(null);
    const place = view?.place || null;
    state.selected = new Set((view?.pair || (place ? [place] : [])).map((p) => p.id));
    if (place) setReference(place.tz, place.city);
    else if (state.refName) setReference(VISITOR_TZ, null);

    panel.hidden = !view;
    stage.classList.toggle('has-panel', !!view);
    for (const tool of tools) tool.toggleAttribute('data-current', tool.dataset.tool === parts[0]);
    panelBody.replaceChildren(...(view ? [view.node] : []));
    panel.setAttribute('aria-label', view?.title || 'Details');
    panelBody.scrollTop = 0;
    if (state.wantList && narrow.matches && view) {
      state.wantList = false;
      showList();
    }
    globe?.setInsets(insets());
    globe?.setFocus(place?.id || null);
    refreshTime();

    const pair = view?.pair;
    const distance = narrow.matches ? undefined : 1.6;
    if (pair?.length === 2) globe?.flyTo(centre(pair), { distance: globe.view().fitDist });
    else if (place) globe?.flyTo(place, { distance: distance ?? Math.min(1.8, globe.view().fitDist) });
    else if (first && !view && globe) globe.flyTo(visitorPoint(), { duration: opened ? 0 : 2400, distance: globe.view().fitDist });
    else if (!view && wasOpen) globe?.flyTo(globeCentre(), { distance: globe.view().fitDist, duration: 700 });
    opened = true;
    view?.start?.();
    drawLabels();

    // Move focus to what just opened; put it back when it closes.
    if (view && (!first || parts.length) && !panelBody.querySelector('.at-combo input:focus')) {
      panelBody.querySelector('h2')?.focus({ preventScroll: true });
    } else if (!view && wasOpen && (hadFocus || document.activeElement === document.body)) {
      (returnFocus?.isConnected && returnFocus !== document.body ? returnFocus : globe && !state.wantList ? canvas : listToggle)
        .focus({ preventScroll: true });
    }
  }
  const globeCentre = () => {
    const v = globe.view();
    return { lat: v.lat, lng: v.lng };
  };

  function onKey(e) {
    if (e.key !== 'Escape' || e.defaultPrevented || !view || e.target.closest?.('.basis')) return;
    navigate('#explore');
  }
  const onResize = () => {
    fitHeight();
    globe?.setInsets(insets());
  };
  function fitHeight() {
    const header = document.querySelector('.site-header');
    stage.style.setProperty('--top', `${header ? header.offsetHeight : 0}px`);
  }
  function resume() {
    if (listening) return;
    listening = true;
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    fitHeight();
    if (!state.wantList) globe?.setPaused(false);
    // Wait for the section to be visible again before measuring it.
    requestAnimationFrame(() => globe?.resize());
  }

  fitHeight();
  return {
    startGlobe,
    route: handleRoute,
    suspend() {
      listening = false;
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      globe?.setPaused(true);
      tip.hidden = true;
    },
  };
}
