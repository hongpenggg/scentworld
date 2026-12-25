// The note index: a sample index in family order, with filters.
import { noteId } from '../library.js';
import { h, svg, plural } from './dom.js';
import { LAYERS, MATERIALS, COVERAGE_TOTAL, familyColor, fold } from './model.js';

const defaults = () => ({ q: '', family: '', layer: '', material: '', sourced: '', group: 'family' });
const LAYER_GROUPS = { top: 'Top notes', heart: 'Heart notes', base: 'Base notes', none: 'Layer not recorded' };
const SOURCED = {
  any: ['Something sourced', (n) => n.covered > 0],
  half: ['More than half sourced', (n) => n.covered > COVERAGE_TOTAL / 2],
  none: ['Nothing sourced yet', (n) => n.covered === 0]
};

/** Three stacked bars; the filled one is where the note sits in the pyramid. */
export function layerGlyph(layer) {
  const el = svg('svg', { viewBox: '0 0 14 14', width: '14', height: '14', 'aria-hidden': 'true', class: 'layer-glyph' });
  [[5, 1, 4], [3, 5.5, 8], [1, 10, 12]].forEach(([x, y, w], i) => {
    el.append(svg('rect', { x, y, width: w, height: 3, class: LAYERS[i] === layer ? 'on' : 'off' }));
  });
  return el;
}

export function meter(covered) {
  return h('span', { class: 'meter', 'aria-hidden': 'true' }, h('span', { style: { width: `${(covered / COVERAGE_TOTAL) * 100}%` } }));
}

export function createIndexView(model) {
  const state = defaults();

  const rows = new Map(model.list.map((note) => [note.id, h('li', {},
    h('a', { href: `#discover/note/${note.id}`, class: 'row', 'data-id': note.id, style: { '--family': familyColor(note.family) } },
      h('span', { class: 'row-name' }, note.name),
      h('span', { class: 'row-marks' },
        layerGlyph(note.layer),
        meter(note.covered),
        h('span', { class: 'visually-hidden' },
          `, ${note.family}, ${note.layer ? `${note.layer} note` : 'layer not recorded'}, ${note.covered} of ${COVERAGE_TOTAL} sourced`))))
  ]));

  const search = h('input', { type: 'search', id: 'disc-q', autocomplete: 'off', placeholder: 'Try vetiver or smoke' });
  const select = (id, label, options, key) => {
    const el = h('select', { id, on: { change: () => { state[key] = el.value; apply(); } } },
      options.map(([value, text]) => h('option', { value }, text)));
    return { el, wrap: h('div', { class: 'control' }, h('label', { for: id }, label), el) };
  };
  const layer = select('disc-layer', 'Pyramid layer', [['', 'Any layer'], ['top', 'Top'], ['heart', 'Heart'], ['base', 'Base']], 'layer');
  const material = select('disc-material', 'Material', [['', 'Any material'], ...Object.entries(MATERIALS)], 'material');
  const sourced = select('disc-sourced', 'How well sourced', [['', 'Any amount'], ...Object.entries(SOURCED).map(([k, v]) => [k, v[0]])], 'sourced');
  const group = select('disc-group', 'Arrange by', [['family', 'Family'], ['layer', 'Pyramid layer'], ['az', 'Name']], 'group');

  const familyButtons = ['', ...model.familyNames].map((family) => {
    const count = family ? model.list.filter((n) => n.family === family).length : model.list.length;
    return h('button', {
      type: 'button', class: 'family-pick', 'data-family': family,
      style: { '--family': family ? familyColor(family) : 'var(--line-strong)' },
      on: { click: () => { state.family = state.family === family ? '' : family; apply(); } }
    }, h('span', {}, family || 'All families'), h('span', { class: 'count' }, String(count)));
  });

  const status = h('p', { class: 'result-count', role: 'status' });
  const results = h('div', { class: 'results' });
  const clear = h('button', { type: 'button', class: 'btn-quiet', on: { click: () => { reset(); search.focus(); } } }, 'Clear filters');
  const empty = h('div', { class: 'empty', hidden: true },
    h('h2', {}, 'No notes match'),
    h('p', {}, 'Nothing in the index fits all of these filters. Clear them, or search for a family such as woody or aquatic.'),
    h('button', { type: 'button', class: 'btn', on: { click: () => { reset(); search.focus(); } } }, 'Show all notes'));

  const wide = window.matchMedia('(min-width: 800px)');
  const summary = h('summary', {}, 'Filters');
  const filters = h('details', { class: 'filters' }, summary,
    h('fieldset', { class: 'families' }, h('legend', {}, 'Family'), familyButtons),
    layer.wrap, material.wrap, sourced.wrap, group.wrap);
  const syncFilters = () => { filters.open = wide.matches; };
  wide.addEventListener('change', syncFilters);
  syncFilters();

  const el = h('div', { class: 'index' },
    h('div', { class: 'index-side' },
      h('div', { class: 'control search' }, h('label', { for: 'disc-q' }, 'Find a note'), search),
      filters),
    h('div', { class: 'index-main' },
      h('div', { class: 'result-bar' }, status, clear),
      h('p', { class: 'key' },
        layerGlyph('top'), ' top, ', layerGlyph('heart'), ' heart, ', layerGlyph('base'), ' base. The bar shows how much of the profile has a source.'),
      results, empty));

  search.addEventListener('input', () => { state.q = search.value; apply(); });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') results.querySelector('a.row')?.click();
  });

  function reset() {
    Object.assign(state, defaults(), { group: state.group });
    apply();
  }

  function groupsFor(notes) {
    if (state.group === 'layer') {
      return Object.entries(LAYER_GROUPS).map(([key, title]) => ({ title, notes: notes.filter((n) => (n.layer || 'none') === key) }));
    }
    if (state.group === 'az') {
      const letters = new Map();
      for (const note of notes) {
        const letter = fold(note.name)[0].toUpperCase();
        if (!letters.has(letter)) letters.set(letter, []);
        letters.get(letter).push(note);
      }
      return [...letters].map(([title, list]) => ({ title, notes: list }));
    }
    return model.familyNames.map((family) => ({ title: family, color: familyColor(family), notes: notes.filter((n) => n.family === family) }));
  }

  function apply() {
    search.value = state.q;
    layer.el.value = state.layer;
    material.el.value = state.material;
    sourced.el.value = state.sourced;
    group.el.value = state.group;
    for (const b of familyButtons) b.setAttribute('aria-pressed', String(b.dataset.family === state.family));

    const terms = fold(state.q).split(/\s+/).filter(Boolean);
    const q = terms.join(' ');
    const notes = model.list.filter((n) =>
      terms.every((t) => n.search.includes(t)) &&
      (!state.family || n.family === state.family) &&
      (!state.layer || n.layer === state.layer) &&
      (!state.material || n.material === state.material) &&
      (!state.sourced || SOURCED[state.sourced][1](n)));
    // A name that starts with the search comes first within its group.
    if (q) notes.sort((a, b) => b.nameSearch.startsWith(q) - a.nameSearch.startsWith(q) || a.name.localeCompare(b.name));

    results.replaceChildren(...groupsFor(notes).filter((g) => g.notes.length).map((g) => h('section', {
      class: g.color ? 'group group-family' : 'group',
      style: g.color ? { '--family': g.color } : {},
      id: g.color ? `disc-family-${noteId(g.title)}` : undefined
    },
      h('h2', {}, g.title, ' ', h('span', { class: 'count' }, String(g.notes.length))),
      h('ul', { class: 'rows' }, g.notes.map((n) => rows.get(n.id))))));

    const filtered = state.q || state.family || state.layer || state.material || state.sourced;
    status.textContent = filtered ? `${notes.length} of ${plural(model.list.length, 'note')}` : plural(notes.length, 'note');
    clear.hidden = !filtered;
    empty.hidden = notes.length > 0;
    const active = [state.family, state.layer, state.material, state.sourced].filter(Boolean).length;
    summary.textContent = active ? `Filters (${active} on)` : 'Filters';
  }

  apply();

  return {
    el,
    /** Used by #discover/family/<id>. */
    showFamily(id) {
      const family = model.familyNames.find((f) => noteId(f) === id);
      if (!family) return false;
      Object.assign(state, defaults(), { family });
      apply();
      return true;
    },
    rowFor: (id) => rows.get(id)?.querySelector('a')
  };
}
