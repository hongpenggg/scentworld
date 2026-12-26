// The composer: formula state (works without any DOM), share-link codec, and the Compose view.

import { families, familyColors, CATALOG, getNoteFamily, noteId } from './library.js';
import { toast, loadNotes } from './store.js';
import { dream, critique } from './ai.js';
import { basisBadge } from './evidence.js';

export const LAYERS = ['top', 'heart', 'base'];
export const LAYER_NAMES = { top: 'Top notes', heart: 'Heart notes', base: 'Base notes' };
const LAYER_HINTS = { top: 'The first impression', heart: 'The emotion', base: 'The memory' };

const mix = { top: [], heart: [], base: [] };
const concentrations = new Map(); // "layer::name" -> percent
const listeners = new Set();

/* ---------- formula state ---------- */

const key = (layer, name) => `${layer}::${name}`;
const round1 = (n) => Math.round(n * 10) / 10;

export const getMix = () => ({ top: [...mix.top], heart: [...mix.heart], base: [...mix.base] });
export const entries = () => LAYERS.flatMap((layer) => mix[layer].map((name) => ({
  layer, name, family: getNoteFamily(name), pct: concentrations.get(key(layer, name)) || 0
})));
export const total = () => round1(entries().reduce((sum, e) => sum + e.pct, 0));

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  syncUrl();
  for (const fn of listeners) fn(getMix());
}

function normaliseState() {
  const all = entries();
  if (!all.length) return;
  const sum = all.reduce((a, e) => a + e.pct, 0);
  all.forEach((e) => concentrations.set(key(e.layer, e.name), sum ? Math.round((e.pct / sum) * 1000) / 10 : round1(100 / all.length)));
  const last = key(all.at(-1).layer, all.at(-1).name);
  concentrations.set(last, round1(concentrations.get(last) + (100 - total())));
}

// Same rule as the old R&D panel: new notes get an equal share, then everything is scaled to 100.
function syncConcentrations() {
  const all = entries();
  const keep = new Set(all.map((e) => key(e.layer, e.name)));
  for (const k of concentrations.keys()) if (!keep.has(k)) concentrations.delete(k);
  const missing = all.filter((e) => !concentrations.has(key(e.layer, e.name)));
  if (!missing.length) return;
  const share = round1(100 / all.length);
  missing.forEach((e) => concentrations.set(key(e.layer, e.name), share));
  normaliseState();
}

export function normalise() {
  normaliseState();
  emit();
}

export function setConcentration(layer, name, value) {
  if (!mix[layer]?.includes(name)) return;
  concentrations.set(key(layer, name), Math.max(0, Math.min(100, Number(value) || 0)));
  emit();
}

function insert(layer, name) {
  if (!LAYERS.includes(layer) || typeof name !== 'string' || !name || mix[layer].includes(name)) return false;
  mix[layer].push(name);
  return true;
}

export function addNote(layer, name) {
  const added = insert(layer, name);
  if (added) {
    syncConcentrations();
    emit();
  }
  return added;
}

export function removeNote(layer, name) {
  if (!mix[layer]?.includes(name)) return;
  mix[layer] = mix[layer].filter((n) => n !== name);
  concentrations.delete(key(layer, name));
  emit();
}

export function setMix(next) {
  LAYERS.forEach((l) => (mix[l] = []));
  concentrations.clear();
  LAYERS.forEach((l) => (next?.[l] || []).forEach((n) => insert(l, typeof n === 'string' ? n : n?.name)));
  syncConcentrations();
  emit();
}

export const loadPerfume = (perfumeKey) => {
  const perfume = CATALOG.find((p) => p.key === perfumeKey);
  if (perfume) setMix(perfume);
  return Boolean(perfume);
};

/** The layer a note usually sits in: what the catalogue does, otherwise a rule of thumb by family. */
export function suggestLayer(name) {
  const counts = LAYERS.map((l) => CATALOG.filter((p) => p[l].includes(name)).length);
  const best = Math.max(...counts);
  return best ? LAYERS[counts.indexOf(best)] : familyLayer(name, 1);
}

export function familyLayer(name, index = 0) {
  const family = getNoteFamily(name);
  if (['Citrus', 'Greens', 'Aquatic'].includes(family)) return 'top';
  if (['Woody', 'Musks', 'Resinous', 'Earthy', 'Animalic', 'Gourmand'].includes(family)) return 'base';
  if (['Floral', 'Fruit', 'Warm Spices'].includes(family)) return 'heart';
  return LAYERS[index % 3];
}

/* ---------- share links: the ?formula= format is unchanged ---------- */

export function encodeFormula() {
  return entries().map((e) => `${encodeURIComponent(e.name)}:${Math.round(e.pct)}:${e.layer}`).join(',');
}

export function decodeFormula(text) {
  return String(text || '').split(',').slice(0, 90).flatMap((part) => {
    const [rawName, rawPct, rawLayer] = part.split(':');
    const layer = rawLayer || 'heart';
    let name;
    try {
      name = decodeURIComponent(rawName || '');
    } catch {
      return []; // a damaged link loses that note rather than breaking the page
    }
    if (!name || name.length > 60 || !LAYERS.includes(layer)) return [];
    const pct = Number(rawPct || 0);
    return [{ name, layer, pct: Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0 }];
  });
}

export function shareUrl() {
  const url = new URL(location.href);
  url.hash = '';
  url.searchParams.set('formula', encodeFormula());
  return url.toString();
}

let urlHasOurs = false;

/** Keep ?formula= in the address equal to the mix. */
export function syncUrl() {
  if (typeof location === 'undefined') return;
  const encoded = encodeFormula();
  if (!encoded && !urlHasOurs) return; // never rewrite the address for an empty composer
  const url = new URL(location.href);
  if (encoded) url.searchParams.set('formula', encoded);
  else url.searchParams.delete('formula');
  urlHasOurs = true;
  history.replaceState(history.state, '', url);
}

function restore() {
  if (typeof location === 'undefined') return;
  const list = decodeFormula(new URLSearchParams(location.search).get('formula'));
  if (!list.length) return;
  list.forEach((x) => {
    if (insert(x.layer, x.name)) concentrations.set(key(x.layer, x.name), x.pct);
  });
  normaliseState();
  syncUrl();
}
restore();

/* ---------- scenes ---------- */

const SCENES = {
  Floral: ['The Conservatory', 'You step into a glass conservatory at twilight. Humidity clings to the air like silk. Night-blooming flowers release their narcotic perfume in waves, thick and intoxicating. Petals bruise beneath your fingertips, staining them with fragrant oils.', 'A soft, romantic sweetness softens every sharp edge.'],
  Woody: ['Ancient Library', 'Mahogany shelves stretch into shadow. Dust motes dance in a single shaft of amber light. The room smells of aged paper, dry timber, and centuries of quiet contemplation. You run your hand along worn spines, feeling the weight of forgotten stories.', 'Deep, grounding shadows anchor the memory in stillness.'],
  Citrus: ['Amalfi Morning', 'Brilliant white sunlight explodes over terra cotta tiles. The Mediterranean wind carries the sharp, electric scent of freshly torn citrus rinds and sea spray. Everything sparkles—the light, the air, the salt on your skin.', 'Bright, sparkling energy cuts through like morning light.'],
  Fruit: ['Summer Harvest', 'A woven basket overflows with ripening fruit. The air is thick, sticky, and buzzing with lazy heat. Juice stains your fingers. Wasps circle overhead. The scent is almost too sweet, like childhood condensed into a single, perfect afternoon.', 'Playful, mouth-watering juiciness adds unexpected joy.'],
  Greens: ['Highland Storm', 'You stand in a meadow just after rain. The earth is cold, wet, and alive. Crushed grass releases sharp, green aromas with every step. The wind cuts through you, carrying the scent of distant pines and wild herbs.', 'Sharp, botanical freshness makes the air feel cold and alive.'],
  Musks: ['Velvet Reverie', 'A dimly lit room. Silk curtains pool on the floor. The atmosphere is intimate, warm, and hazy—like the scent of clean skin, soft cashmere, and sleep. You sink into something formless and comforting, losing track of time.', 'A hazy, dreamlike fog wraps around you like a second skin.'],
  'Warm Spices': ['The Spice Bazaar', 'Golden light filters through cloth canopies. The air burns pleasantly with cinnamon, cardamom, and distant incense smoke. Clay walls radiate heat. You taste the warmth on your tongue before you even breathe it in.', 'Glowing amber warmth radiates from the center.'],
  Synthetic: ['Neon Rain', 'A futuristic city reflects in wet pavement. The air smells of ozone, cold metal, and electricity. Blue light hums in the mist. Everything feels clean, sharp, and almost alien—like standing inside a machine that dreams.', 'A strange, modern vibration hums just beneath the surface.'],
  Gourmand: ['The Patisserie', 'Warm butter and caramelized sugar fill a tiny Parisian bakery. Golden pastries cool on wire racks. The air is rich, sweet, and impossibly comforting—like being wrapped in a blanket made of childhood memories.', 'A golden, bakery warmth makes you feel safe and nostalgic.'],
  Aquatic: ['Coastal Dawn', 'You wake on a deserted beach. The tide has just retreated, leaving behind wet sand and scattered shells. Salt crusts your skin. Seaweed and mineral-rich water perfume the cold, misty air.', 'The distant crash of waves echoes in your bones.'],
  Resinous: ['Sacred Temple', 'Frankincense smoke curls toward a vaulted ceiling. Amber resin glows in brass censers. The space feels ancient, reverent, and thick with devotion. Stone walls hold the prayers of centuries.', 'Sacred smoke adds weight and gravitas to the scene.'],
  Boozy: ['The Cellar', 'Oak barrels line damp stone walls. The air is cool, dark, and redolent with aged spirits. A single candle flickers. The scent is intoxicating, loosening memory and time until both blur into golden warmth.', 'Intoxicating fumes swirl, loosening memory and time.'],
  Earthy: ['Forest Floor', 'You kneel on damp soil. Mushrooms push through rotting leaves. The scent is primal, organic, and grounding—life returning to earth, death feeding new growth. Your hands sink into soft moss.', 'Primal, organic decay grounds you in the present.'],
  Animalic: ['The Stable', 'Worn leather saddles hang on hooks. Hay rustles in the loft above. The air is warm, musky, and alive with the scent of hide, horse, and hard work. It smells raw, honest, and deeply human.', 'Raw, musky warmth reminds you of living things.']
};

const SPECIALS = [
  [['Oud', 'Agarwood'], 'Sacred smoke curls lazily upward.'],
  [['Vanilla'], 'A golden, creamy sweetness soothes the soul.'],
  [['Leather', 'Suede'], 'You sink into a well-worn leather chair.'],
  [['Sea Water', 'Sea Salt'], 'The scent of brine clings to your clothes.'],
  [['Fig'], 'Milky sap from crushed fruit stains your hands.'],
  [['Yuzu'], 'An exotic, sparkling zest awakens your senses.'],
  [['Coffee'], 'The bitter-sweet aroma of espresso lingers.'],
  [['Tobacco'], 'Dry tobacco leaves rest in a leather pouch.'],
  [['Iris'], 'A powdery, aristocratic elegance lifts the scene.'],
  [['Patchouli'], 'Dark, earthy patchouli roots you to the ground.'],
  [['Honey'], 'Golden honey drips slowly, catching the light.'],
  [['Incense'], 'Coils of incense smoke spiral upward.']
];

const HYBRIDS = {
  'Floral|Woody': 'The Enchanted Woods',
  'Citrus|Synthetic': 'Cyberpunk Soda',
  'Musks|Warm Spices': 'Cashmere Embrace',
  'Greens|Floral': 'Monet\u2019s Garden',
  'Aquatic|Citrus': 'Mediterranean Breeze',
  'Woody|Resinous': 'Cathedral of Trees',
  'Gourmand|Warm Spices': 'Chai & Nostalgia'
};

export function detectPerfume() {
  const same = (a, b) => a.every((n) => b.includes(n)) && b.every((n) => a.includes(n));
  return CATALOG.find((p) => LAYERS.every((l) => same(p[l], mix[l]))) || null;
}

export function getScene() {
  const all = entries();
  if (!all.length) return { title: 'The Void', text: 'The air is still. The canvas is blank. Add a note to begin the memory.', perfume: null };
  const perfume = detectPerfume();
  if (perfume) return { title: perfume.name, text: perfume.description, perfume };
  const counts = {};
  all.forEach((e) => (counts[e.family] = (counts[e.family] || 0) + 1));
  const [first, second = first] = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  const names = all.map((e) => e.name);
  const extras = SPECIALS.filter(([triggers]) => triggers.some((t) => names.includes(t))).slice(0, 2).map((s) => s[1]);
  return {
    title: HYBRIDS[`${first}|${second}`] || SCENES[first][0],
    text: [SCENES[first][1], SCENES[second][2], ...extras].join(' '),
    perfume: null
  };
}

/* ---------- view ---------- */

const SVG_NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm5 12 4.5 4.5',
  close: 'M6 6l12 12M18 6 6 18'
};

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

function icon(name) {
  const node = svg('svg', { viewBox: '0 0 24 24', width: 18, height: 18, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'aria-hidden': 'true' });
  node.append(svg('path', { d: ICONS[name] }));
  return node;
}

export function swatch(family) {
  const dot = el('span', { class: 'swatch', 'aria-hidden': 'true' });
  dot.style.background = familyColors[family];
  return dot;
}

let ready = false;

export function initComposer(root) {
  if (ready) return;
  ready = true;

  let selected = null; // library note waiting for a layer
  let returnFocus = null;
  let shownMix = '';
  let requestSerial = 0;
  const wide = window.matchMedia('(min-width: 900px)');

  /* library */
  const search = el('input', { type: 'search', id: 'note-search', placeholder: 'Rose, smoke, fig', autocomplete: 'off' });
  const familyList = el('div', { class: 'families' });
  const noMatch = el('p', { class: 'no-match', hidden: true });
  const groups = Object.entries(families).map(([family, notes], i) => {
    const panel = el('div', { class: 'family-notes', id: `family-${i}`, hidden: true });
    const chips = notes.map((name) => el('button', {
      type: 'button', class: 'note-chip', draggable: 'true', 'data-note': name, 'aria-pressed': 'false',
      onclick: (e) => select(name, e.currentTarget),
      ondragstart: (e) => {
        e.dataTransfer.setData('text/plain', name);
        e.dataTransfer.effectAllowed = 'copy';
        root.classList.add('is-dragging');
      },
      ondragend: () => root.classList.remove('is-dragging')
    }, swatch(family), name));
    panel.append(...chips);
    const toggle = el('button', { type: 'button', class: 'family-toggle', 'aria-expanded': 'false', 'aria-controls': panel.id }, swatch(family), el('span', { text: family }), el('span', { class: 'family-count', text: String(notes.length) }));
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      if (!search.value.trim()) groups.forEach((g) => setOpen(g, false));
      setOpen(group, open);
    });
    const group = { node: el('div', { class: 'family' }, toggle, panel), toggle, panel, chips };
    familyList.append(group.node);
    return group;
  });
  const setOpen = (group, open) => {
    group.toggle.setAttribute('aria-expanded', String(open));
    group.panel.hidden = !open;
  };
  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    let any = false;
    groups.forEach((g) => {
      let visible = 0;
      g.chips.forEach((chip) => {
        chip.hidden = Boolean(q) && !chip.dataset.note.toLowerCase().includes(q);
        if (!chip.hidden) visible++;
      });
      g.node.hidden = !visible;
      setOpen(g, Boolean(q) && visible > 0);
      any ||= visible > 0;
    });
    noMatch.hidden = any;
    noMatch.textContent = `No note called \u201C${search.value.trim()}\u201D. Try a shorter word.`;
  });

  const closeDrawer = el('button', { type: 'button', class: 'btn-quiet drawer-close', 'aria-label': 'Close the note library', onclick: () => setDrawer(false) }, icon('close'));
  const library = el('aside', { class: 'library', id: 'library', 'aria-labelledby': 'library-title' },
    el('div', { class: 'library-head' },
      el('div', { class: 'library-title' }, el('h2', { id: 'library-title', text: 'Notes' }), closeDrawer),
      el('label', { class: 'visually-hidden', for: 'note-search', text: 'Search notes' }),
      el('div', { class: 'search' }, icon('search'), search),
      el('p', { class: 'hint', text: 'Drag a note onto the pyramid, or select it and choose a layer.' })),
    familyList, noMatch);
  const scrim = el('div', { class: 'scrim', hidden: true, onclick: () => setDrawer(false) });
  const libraryButton = el('button', { type: 'button', class: 'btn library-button', 'aria-controls': 'library' });

  function drawerOpen() {
    return root.classList.contains('drawer-open');
  }
  function setDrawer(open) {
    const was = drawerOpen();
    root.classList.toggle('drawer-open', open);
    scrim.hidden = !open;
    labelLibraryButton();
    if (open) search.focus();
    else if (was && library.contains(document.activeElement)) libraryButton.focus();
  }
  function labelLibraryButton() {
    const shown = wide.matches ? !root.classList.contains('library-hidden') : drawerOpen();
    libraryButton.textContent = wide.matches ? (shown ? 'Hide notes' : 'Show notes') : 'Add notes';
    libraryButton.setAttribute('aria-expanded', String(shown));
  }
  libraryButton.addEventListener('click', () => {
    if (!wide.matches) return setDrawer(true);
    root.classList.toggle('library-hidden');
    labelLibraryButton();
  });
  wide.addEventListener('change', () => setDrawer(false));

  /* layer picker (click to assign) */
  const pickerTitle = el('p', { class: 'picker-title' });
  const pickerAbout = el('p', { class: 'picker-about' });
  const pickerLink = el('a', { class: 'picker-link' });
  const pickerButtons = LAYERS.map((layer) => el('button', { type: 'button', class: 'btn', 'data-layer': layer, onclick: () => place(layer) }, LAYER_NAMES[layer].split(' ')[0]));
  const picker = el('div', { class: 'picker on-dark', role: 'group', 'aria-label': 'Choose a layer', hidden: true },
    el('div', { class: 'picker-text' }, pickerTitle, pickerAbout),
    el('div', { class: 'picker-actions' }, ...pickerButtons, pickerLink, el('button', { type: 'button', class: 'btn-quiet', onclick: () => cancel(true) }, 'Cancel')));

  function select(name, chip) {
    cancel(false);
    selected = name;
    returnFocus = chip;
    chip.setAttribute('aria-pressed', 'true');
    root.classList.add('is-selecting');
    pickerTitle.textContent = `Where should ${name} go?`;
    pickerLink.textContent = `About ${name}`;
    pickerLink.href = `#discover/note/${noteId(name)}`;
    pickerAbout.replaceChildren();
    loadNotes().then((notes) => {
      const note = notes.find((n) => n.id === noteId(name));
      if (selected !== name || !note) return;
      pickerAbout.replaceChildren(`${note.summary} `);
      if (note.fields?.character) pickerAbout.append(basisBadge(note.fields.character.basis));
    }).catch(() => {});
    const best = suggestLayer(name);
    pickerButtons.forEach((b) => {
      const suggested = b.dataset.layer === best;
      b.classList.toggle('btn-primary', suggested);
      b.classList.toggle('btn', !suggested);
      b.setAttribute('aria-label', suggested ? `${LAYER_NAMES[b.dataset.layer]} (usual for ${name})` : LAYER_NAMES[b.dataset.layer]);
    });
    picker.hidden = false;
    if (drawerOpen()) setDrawer(false);
    pickerButtons[LAYERS.indexOf(best)].focus({ preventScroll: true });
  }
  function cancel(restoreFocus) {
    if (!selected) return;
    selected = null;
    picker.hidden = true;
    root.classList.remove('is-selecting');
    returnFocus?.setAttribute('aria-pressed', 'false');
    if (restoreFocus) (returnFocus?.offsetParent ? returnFocus : libraryButton).focus({ preventScroll: true });
  }
  function place(layer) {
    if (!selected) return;
    const name = selected;
    cancel(true);
    if (!addNote(layer, name)) toast(`${name} is already in the ${LAYER_NAMES[layer].toLowerCase()}.`);
    else announce.textContent = `${name} added to ${LAYER_NAMES[layer].toLowerCase()}.`;
  }
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || root.hidden) return;
    if (selected) cancel(true);
    else if (drawerOpen()) setDrawer(false);
  });

  /* pyramid */
  const announce = el('p', { class: 'visually-hidden', role: 'status' });
  const zones = LAYERS.map((layer) => {
    const list = el('ul', { class: 'placed-list' });
    const title = el('button', {
      type: 'button', class: 'zone-title',
      onclick: (e) => {
        e.stopPropagation();
        if (selected) return place(layer);
        if (!wide.matches) setDrawer(true);
        else {
          root.classList.remove('library-hidden');
          labelLibraryButton();
          search.focus();
        }
      }
    }, el('span', { class: 'zone-name', text: LAYER_NAMES[layer] }), el('span', { class: 'zone-hint', text: LAYER_HINTS[layer] }));
    const zone = el('div', { class: 'zone', id: `zone-${layer}`, 'data-layer': layer }, title, list);
    zone.addEventListener('click', () => selected && place(layer));
    zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      zone.classList.add('is-over');
    });
    zone.addEventListener('dragleave', (e) => {
      if (!zone.contains(e.relatedTarget)) zone.classList.remove('is-over');
    });
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('is-over');
      root.classList.remove('is-dragging');
      const name = e.dataTransfer.getData('text/plain');
      if (groups.some((g) => g.chips.some((c) => c.dataset.note === name))) addNote(layer, name);
    });
    return { layer, zone, list };
  });

  const perfumeSelect = el('select', { id: 'perfume-select' }, el('option', { value: '', text: 'Choose one' }),
    ...CATALOG.map((p) => el('option', { value: p.key, text: `${p.name}, ${p.brand}` })));
  perfumeSelect.addEventListener('change', () => {
    loadPerfume(perfumeSelect.value);
    perfumeSelect.value = '';
  });
  const reset = el('button', {
    type: 'button', class: 'btn-quiet', id: 'reset-mix',
    onclick: () => {
      cancel(false);
      setMix({});
      announce.textContent = 'All notes removed.';
    }
  }, 'Reset');

  /* scene and AI */
  const plumes = svg('svg', { class: 'plumes', viewBox: '0 0 200 120', preserveAspectRatio: 'xMidYMax meet', 'aria-hidden': 'true' });
  const sceneTitle = el('h2', { id: 'scene-title' });
  const sceneText = el('p', { id: 'scene-desc' });
  const sceneByline = el('p', { class: 'ai-label', hidden: true, text: 'Written by AI from your notes.' });
  const dreamButton = el('button', { type: 'button', class: 'btn-primary', id: 'btn-dream' }, 'Dream up a scene');
  const dreamStatus = el('p', { class: 'ai-status', role: 'status' });
  const scene = el('section', { class: 'scene on-dark', 'aria-labelledby': 'scene-title' },
    plumes,
    el('div', { class: 'scene-body', 'aria-live': 'polite' }, sceneTitle, sceneText, sceneByline),
    el('div', { class: 'scene-actions' }, dreamButton, dreamStatus));

  const critiqueButton = el('button', { type: 'button', class: 'btn', id: 'btn-critique' }, 'Consult the Alchemist');
  const critiqueStatus = el('p', { class: 'ai-status', role: 'status' });
  const critiqueText = el('p', { id: 'alchemist-text' });
  const critiqueBox = el('div', { class: 'alchemist-answer', hidden: true }, el('h3', { text: 'The Alchemist says' }), critiqueText, el('p', { class: 'ai-label', text: 'Written by AI. It is an opinion, not a safety or formulation check.' }));
  const alchemist = el('div', { class: 'alchemist' }, el('div', { class: 'alchemist-row' }, critiqueButton, el('span', { class: 'hint', text: 'A short critique and one suggestion.' })), critiqueStatus, critiqueBox);

  function wireAi(button, status, busy, emptyMessage, run, show) {
    const label = button.textContent;
    button.addEventListener('click', async () => {
      if (!entries().length) {
        status.textContent = emptyMessage;
        return;
      }
      const serial = requestSerial;
      button.disabled = true;
      button.textContent = busy;
      status.textContent = '';
      try {
        const result = await run(getMix());
        if (serial === requestSerial) show(result);
      } catch (error) {
        if (serial === requestSerial) status.textContent = error.message;
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    });
  }
  wireAi(dreamButton, dreamStatus, 'Dreaming\u2026', 'Add at least one note before dreaming.', dream, (result) => {
    sceneTitle.textContent = result.name;
    sceneText.textContent = result.description;
    sceneByline.hidden = false;
  });
  wireAi(critiqueButton, critiqueStatus, 'Consulting\u2026', 'The vessel is empty. Add ingredients before seeking counsel.', critique, (result) => {
    critiqueText.textContent = result.critique;
    critiqueBox.hidden = false;
  });

  function drawPlumes() {
    plumes.replaceChildren();
    const all = entries();
    const weight = {};
    all.forEach((e) => (weight[e.family] = (weight[e.family] || 0) + e.pct));
    const top = Object.entries(weight).sort((a, b) => b[1] - a[1]).slice(0, 6);
    top.forEach(([family, value], i) => {
      const x = 100 + (i - (top.length - 1) / 2) * 26;
      const h = 34 + Math.min(1, value / (top[0][1] || 1)) * 78;
      const y = 120 - h;
      const d = `M${x} 120 C${x - 13} ${120 - h * 0.3} ${x + 14} ${120 - h * 0.62} ${x - 2} ${y}`;
      plumes.append(
        svg('path', { d, stroke: familyColors[family], 'stroke-width': 11, 'stroke-opacity': 0.3, fill: 'none', 'stroke-linecap': 'round' }),
        svg('path', { d, stroke: familyColors[family], 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' }));
    });
  }

  function render() {
    const all = entries();
    const current = JSON.stringify(getMix());
    zones.forEach(({ layer, list }) => {
      const items = all.filter((e) => e.layer === layer).map((e) => {
        const item = el('li', { class: 'placed' },
          swatch(e.family),
          el('a', { href: `#discover/note/${noteId(e.name)}`, text: e.name, title: `About ${e.name}`, onclick: (ev) => ev.stopPropagation() }),
          el('span', { class: 'placed-pct', text: `${Math.round(e.pct)}%` }),
          el('button', {
            type: 'button', class: 'remove', 'aria-label': `Remove ${e.name} from ${LAYER_NAMES[layer].toLowerCase()}`,
            onclick: (ev) => {
              ev.stopPropagation();
              removeNote(layer, e.name);
              (list.querySelector('.remove') || list.previousElementSibling).focus();
              announce.textContent = `${e.name} removed.`;
            }
          }, icon('close')));
        // The share of the formula, drawn under the note.
        item.style.setProperty('--share', `${Math.min(100, e.pct)}%`);
        return item;
      });
      // While only the percentages change, keep the same buttons so focus is not lost.
      if (current === shownMix) {
        [...list.children].forEach((node, i) => {
          node.style.setProperty('--share', items[i].style.getPropertyValue('--share'));
          node.querySelector('.placed-pct').textContent = items[i].querySelector('.placed-pct').textContent;
        });
      } else list.replaceChildren(...items);
    });
    drawPlumes();
    if (current === shownMix) return;
    shownMix = current;
    requestSerial++;
    const { title, text } = getScene();
    sceneTitle.textContent = title;
    sceneText.textContent = text;
    sceneByline.hidden = true;
    critiqueBox.hidden = true;
    dreamStatus.textContent = '';
    critiqueStatus.textContent = '';
  }

  const panelHost = el('div', { class: 'rd-host' });
  root.replaceChildren(
    library, scrim,
    el('div', { class: 'bench' },
      el('div', { class: 'bench-head' },
        el('div', {}, el('h1', { text: 'Compose a memory' }), el('p', { text: 'Layer notes to reveal the scene.' })),
        el('div', { class: 'bench-tools' },
          libraryButton,
          el('label', { class: 'perfume-pick', for: 'perfume-select' }, el('span', { text: 'Start from a perfume' }), perfumeSelect),
          reset)),
      el('div', { class: 'bench-main' },
        el('section', { class: 'pyramid', 'aria-label': 'Fragrance pyramid' }, ...zones.map((z) => z.zone), announce),
        el('div', { class: 'memory' }, scene, alchemist)),
      panelHost),
    picker);

  labelLibraryButton();
  onChange(render);
  render();
  return panelHost;
}
