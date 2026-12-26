// The research tools under the composer, grouped by the question each one answers.

import { families, familyColors, CATALOG, getNoteFamily, noteId } from './library.js';
import { entries, total, getMix, setMix, addNote, normalise, setConcentration, onChange, shareUrl, loadPerfume, familyLayer, suggestLayer, el, svg, swatch, LAYERS, LAYER_NAMES } from './composer.js';
import { loadNotes, loadSources, toast } from './store.js';
import { basisBadge, sourceList } from './evidence.js';

const PROFILES = {
  Aftershave: { range: 'under 3%', longevity: '1 to 2 hours', sillage: 'Skin-close', projection: ['Light for 30 minutes', 'Skin-close at 1 to 2 hours', 'Very faint at 2 to 3 hours'] },
  EDC: { range: '3 to 8%', longevity: '2 to 4 hours', sillage: 'Light', projection: ['Light for the first hour', 'Soft at 2 to 3 hours', 'Skin-close at 3 to 4 hours'] },
  EDT: { range: '8 to 15%', longevity: '4 to 6 hours', sillage: 'Moderate', projection: ['Moderate for the first hour', 'Moderate to soft at 2 to 4 hours', 'Skin-close at 4 to 6 hours'] },
  EDP: { range: '15 to 20%', longevity: '6 to 8 hours', sillage: 'Moderate to strong', projection: ['Strong for the first hour', 'Moderate at 2 to 4 hours', 'Skin-close at 4 to 8 hours'] },
  Parfum: { range: '20 to 40%', longevity: '8 to 12 hours or more', sillage: 'Strong', projection: ['Strong for the first 2 hours', 'Moderate at 3 to 6 hours', 'Skin-close at 8 to 12 hours or more'] }
};
const SOLVENTS = {
  'Ethanol 95%': 'Fast lift and clear top note sparkle.',
  IPM: 'Silkier skin feel and smoother diffusion.',
  DPG: 'Slower evaporation and rounder heart.',
  'Fractionated coconut oil': 'Oil-perfume behaviour: closer and slower dry-down.'
};
const FIXATIVES = new Set(['Labdanum', 'Benzoin', 'Iso E Super', 'Ambroxan', 'Musk', 'White Musk', 'Amber', 'Ambergris', 'Cashmeran', 'Oakmoss', 'Patchouli', 'Myrrh', 'Frankincense']);
const step = (title, why, layer, notes) => ({ title, why, notes: notes.map((n) => [layer, n]) });
const TUTORIALS = {
  'Build a classic foug\u00e8re': [step('Bright top', 'Open with freshness.', 'top', ['Bergamot', 'Lavender']), step('Aromatic heart', 'Add herbal structure.', 'heart', ['Geranium', 'Sage']), step('Mossy base', 'Create the classic foug\u00e8re trail.', 'base', ['Oakmoss', 'Vetiver', 'Tonka Bean'])],
  'Construct a chypre': [step('Citrus opening', 'The traditional start.', 'top', ['Bergamot']), step('Floral heart', 'Adds body and elegance.', 'heart', ['Rose', 'Jasmine']), step('Moss and patchouli base', 'Defines the chypre.', 'base', ['Oakmoss', 'Patchouli', 'Labdanum'])],
  'Layer an oriental': [step('Spice start', 'Spark warmth.', 'top', ['Mandarin', 'Cardamom']), step('Floral heart', 'Round the spices.', 'heart', ['Rose', 'Jasmine']), step('Resin and vanilla base', 'A long, warm dry-down.', 'base', ['Benzoin', 'Vanilla', 'Labdanum'])]
};
const PRESET_ACCORDS = [
  { name: 'Rose accord', notes: ['Rose', 'Geranium', 'Linalool'] },
  { name: 'Foug\u00e8re accord', notes: ['Lavender', 'Oakmoss', 'Coumarin', 'Bergamot'] },
  { name: 'Chypre accord', notes: ['Bergamot', 'Rose', 'Patchouli', 'Oakmoss'] },
  { name: 'Amber accord', notes: ['Labdanum', 'Vanilla', 'Benzoin'] }
];
// Our own view of a few pairs. Order within a pair does not matter.
const PAIR_VIEWS = [['Calone', 'Labdanum', 'clash'], ['Hedione', 'Jasmine', 'good'], ['Bergamot', 'Oakmoss', 'good'], ['Rose', 'Patchouli', 'good'], ['Vanilla', 'Incense', 'care']];
const pairKey = (a, b) => [a, b].sort().join('|');
const pairViews = new Map(PAIR_VIEWS.map(([a, b, v]) => [pairKey(a, b), v]));
const PAIR_WORDS = { good: 'works', care: 'take care', clash: 'clashes' };
const IFRA_WORDS = { prohibited: 'Prohibited', restricted: 'Restricted', constituent: 'Contains a regulated substance', listed: 'Has a Standard, type not stated', specification: 'Purity specification', 'none-found': 'No entry found in the named source' };
const PRICE = { Oud: 18, Ambergris: 18, Iris: 18, Saffron: 18, Sandalwood: 5.5, Patchouli: 5.5, Neroli: 5.5, Vanilla: 5.5 };

const FAMILIES = Object.keys(families);
const perfumeNotes = (p) => [...p.top, ...p.heart, ...p.base];
const names = () => [...new Set(entries().map((e) => e.name))];
const listText = (items) => new Intl.ListFormat('en', { type: 'conjunction' }).format(items);

function familyShare(list) {
  const share = Object.fromEntries(FAMILIES.map((f) => [f, 0]));
  list.forEach((e) => (share[e.family] += e.pct));
  return share;
}

export function similar(list = entries()) {
  const mine = familyShare(list);
  const cosine = (a, b) => {
    let d = 0, na = 0, nb = 0;
    FAMILIES.forEach((f) => {
      d += a[f] * b[f];
      na += a[f] ** 2;
      nb += b[f] ** 2;
    });
    return na && nb ? d / Math.sqrt(na * nb) : 0;
  };
  return CATALOG.map((p) => ({ key: p.key, name: p.name, score: Math.round(cosine(mine, familyShare(perfumeNotes(p).map((n) => ({ family: getNoteFamily(n), pct: 1 })))) * 100) }))
    .sort((a, b) => b.score - a.score).slice(0, 3);
}

/** Notes the catalogue often lists next to the ones in the formula. */
export function suggestions(mine) {
  if (!mine.length) return [];
  const found = new Map();
  for (const perfume of CATALOG) {
    const all = new Set(perfumeNotes(perfume));
    const shared = mine.filter((n) => all.has(n));
    if (!shared.length) continue;
    for (const note of all) {
      if (mine.includes(note)) continue;
      const hit = found.get(note) || { note, count: 0, shared: new Set() };
      hit.count++;
      shared.forEach((n) => hit.shared.add(n));
      found.set(note, hit);
    }
  }
  const uses = (note) => CATALOG.filter((p) => perfumeNotes(p).includes(note)).length;
  return [...found.values()]
    .map((s) => ({ ...s, shared: [...s.shared], confidence: s.count >= 6 ? 'High' : s.count >= 3 ? 'Medium' : 'Low' }))
    // Favour notes that keep this company more than they turn up in general.
    .sort((a, b) => b.count ** 2 / uses(b.note) - a.count ** 2 / uses(a.note) || a.note.localeCompare(b.note))
    .slice(0, 4);
}

function readout(title, basis, ...body) {
  const head = el('div', { class: 'readout-head' }, el('h3', { text: title }), basis && basisBadge(basis));
  return el('section', { class: 'readout' }, head, ...body);
}
const line = (text, cls) => el('p', { class: cls, text });

export function initPanel(root) {
  if (root.querySelector('.rd')) return;

  let type = 'EDP';
  let solvent = 'Ethanol 95%';
  let hours = 2;
  const custom = [];
  let notes = null;
  let sources = {};
  let notesFailed = false;
  let sliderKey = null;

  /* stable controls */
  const sliderList = el('div', { class: 'sliders' });
  const totalOut = el('p', { class: 'total', 'aria-live': 'polite' });
  const normaliseButton = el('button', { type: 'button', class: 'btn', onclick: () => normalise() }, 'Normalise to 100%');
  const typeSelect = el('select', { id: 'rd-type', onchange: (e) => { type = e.target.value; render(); } }, ...Object.keys(PROFILES).map((k) => el('option', { text: k })));
  typeSelect.value = type;
  const solventSelect = el('select', { id: 'rd-solvent', onchange: (e) => { solvent = e.target.value; render(); } }, ...Object.keys(SOLVENTS).map((k) => el('option', { text: k })));
  const timeSlider = el('input', { type: 'range', id: 'rd-time', min: '0', max: '12', step: '0.5', value: String(hours), oninput: (e) => { hours = Number(e.target.value); render(); } });
  const accordName = el('input', { type: 'text', id: 'rd-accord-name', maxlength: '40', autocomplete: 'off' });
  const accordNotes = el('input', { type: 'text', id: 'rd-accord-notes', maxlength: '300', placeholder: 'Rose, Geranium, Musk', autocomplete: 'off' });
  const accordStatus = el('p', { class: 'hint', role: 'status' });
  const tutorialSelect = el('select', { id: 'rd-tutorial', onchange: () => renderTutorial() }, ...Object.keys(TUTORIALS).map((t) => el('option', { text: t })));
  const shareButton = el('button', {
    type: 'button', class: 'btn', id: 'rd-share',
    onclick: async () => {
      const url = shareUrl();
      try {
        await navigator.clipboard.writeText(url);
        toast('Share link copied.');
      } catch {
        toast('Could not copy. The link is in your address bar.');
      }
    }
  }, 'Copy share link');

  /* outputs */
  const out = Object.fromEntries(['cost', 'wear', 'fix', 'timeline', 'wearer', 'ifra', 'allergens', 'pairs', 'wheel', 'radar', 'similar', 'suggest', 'accords', 'tutorial'].map((k) => [k, el('div')]));

  const tabs = [
    ['amounts', 'How much of each?', [
      readout('Proportions', null, line('Your own settings. They travel with the share link, rounded to whole percentages.', 'hint'), sliderList, totalOut, normaliseButton),
      readout('Rough cost', 'estimate', out.cost)]],
    ['wear', 'How will it wear?', [
      readout('Strength and carrier', 'estimate',
        el('div', { class: 'fields' }, el('label', { for: 'rd-type' }, 'Concentration type', typeSelect), el('label', { for: 'rd-solvent' }, 'Carrier', solventSelect)), out.wear),
      readout('Over the hours', 'estimate', el('label', { for: 'rd-time', text: 'Hours after spraying' }), timeSlider, out.timeline),
      readout('Fixation', 'estimate', out.fix),
      readout('Who might like it', 'estimate', out.wearer)]],
    ['care', 'What needs care?', [
      readout('IFRA standards', null, out.ifra),
      readout('EU-declarable allergens', null, out.allergens),
      readout('Pairs', null, out.pairs)]],
    ['character', 'What is it like?', [
      readout('Scent wheel', 'estimate', out.wheel),
      readout('Family balance', 'estimate', out.radar),
      readout('Closest in our catalogue', 'estimate', out.similar),
      readout('You could add', 'estimate', out.suggest)]],
    ['start', 'Where to start', [
      readout('Accords', 'estimate', out.accords,
        el('form', {
          class: 'accord-form',
          onsubmit: (e) => {
            e.preventDefault();
            const known = [...new Set(Object.values(families).flat())];
            const list = accordNotes.value.split(',').map((x) => x.trim().slice(0, 60)).filter(Boolean)
              .map((x) => known.find((k) => k.toLowerCase() === x.toLowerCase()) || x);
            const name = accordName.value.trim();
            if (!name || !list.length) {
              accordStatus.textContent = 'Give the accord a name and at least one note.';
              return;
            }
            custom.push({ name, notes: list });
            accordName.value = accordNotes.value = '';
            accordStatus.textContent = `Saved ${name} for this visit.`;
            renderAccords();
          }
        },
          el('label', { for: 'rd-accord-name' }, 'Accord name', accordName),
          el('label', { for: 'rd-accord-notes' }, 'Notes, separated by commas', accordNotes),
          el('button', { type: 'submit', class: 'btn' }, 'Save accord'), accordStatus)),
      readout('Guided builds', null, el('label', { for: 'rd-tutorial', text: 'Choose a build' }), tutorialSelect, out.tutorial)]]
  ];

  const tablist = el('div', { class: 'tablist', role: 'tablist', 'aria-label': 'Research tools' });
  const panels = tabs.map(([id, label, content], i) => {
    const panel = el('div', { class: 'tabpanel', role: 'tabpanel', id: `rd-${id}`, 'aria-labelledby': `rd-tab-${id}`, hidden: i !== 0 }, ...content);
    const tab = el('button', { type: 'button', role: 'tab', id: `rd-tab-${id}`, 'aria-controls': panel.id, onclick: () => show(i) }, label);
    tablist.append(tab);
    return { tab, panel };
  });
  function show(index) {
    panels.forEach(({ tab, panel }, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panel.hidden = i !== index;
    });
  }
  tablist.addEventListener('keydown', (e) => {
    const at = panels.findIndex((p) => p.tab === document.activeElement);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: panels.length - 1 }[e.key];
    if (at < 0 || to === undefined) return;
    e.preventDefault();
    const next = (to + panels.length) % panels.length;
    show(next);
    panels[next].tab.focus();
  });
  show(0);

  root.append(el('section', { class: 'rd', 'aria-labelledby': 'rd-title' },
    el('div', { class: 'rd-head' }, el('h2', { id: 'rd-title', text: 'Research tools' }), shareButton),
    tablist, ...panels.map((p) => p.panel)));

  function renderSliders(list) {
    const key = list.map((e) => `${e.layer}::${e.name}`).join(',');
    if (key !== sliderKey) {
      sliderKey = key;
      sliderList.replaceChildren(...(list.length ? list.map((e, i) => {
        const input = el('input', { type: 'range', id: `rd-conc-${i}`, min: '0', max: '100', step: '0.5', oninput: (ev) => setConcentration(e.layer, e.name, ev.target.value) });
        return el('div', { class: 'slider' },
          el('label', { for: input.id }, swatch(e.family), e.name, el('span', { class: 'slider-layer', text: `${e.layer}${e.layer === 'base' && FIXATIVES.has(e.name) ? ', fixative' : ''}` })),
          el('output', { for: input.id }), input);
      }) : [line('Add notes to set how much of each.', 'empty')]));
    }
    list.forEach((e, i) => {
      const row = sliderList.children[i];
      row.querySelector('input').value = e.pct;
      row.querySelector('output').textContent = `${e.pct.toFixed(1)}%`;
    });
  }

  function renderCost(list) {
    if (!list.length) return out.cost.replaceChildren(line('Add notes to see a rough cost.', 'empty'));
    const cost = list.reduce((s, e) => s + (PRICE[e.name] || 1.2) * (e.pct / 100), 0);
    const tier = cost > 18 ? 'luxury' : cost > 8 ? 'expensive' : cost > 3.5 ? 'moderate' : 'inexpensive';
    out.cost.replaceChildren(
      el('p', {}, 'Material tier: ', el('strong', { text: tier })),
      el('p', {}, 'About ', el('strong', { text: `$${cost.toFixed(2)}` }), ' per gram of concentrate'),
      line('An illustration from three made-up price bands (oud, ambergris, iris and saffron highest). It is not a supplier price.', 'hint'));
  }

  function renderWear(list) {
    const p = PROFILES[type];
    const facts = [['Oil concentration', p.range], ['Longevity', p.longevity], ['Sillage', p.sillage]];
    out.wear.replaceChildren(
      el('dl', { class: 'facts' }, ...facts.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])),
      el('ol', { class: 'projection', 'aria-label': 'Projection over time' }, ...p.projection.map((t) => el('li', { text: t }))),
      line(SOLVENTS[solvent], 'hint'));

    const active = hours <= 0.5 ? 'top' : hours <= 4 ? 'heart' : 'base';
    const playing = list.filter((e) => e.layer === active).map((e) => e.name);
    out.timeline.replaceChildren(
      el('p', {}, el('strong', { text: `${hours} h: ${LAYER_NAMES[active].toLowerCase()}. ` }), playing.length ? listText(playing) : 'Nothing in this layer yet.'));

    const base = list.filter((e) => e.layer === 'base');
    const fixed = base.filter((e) => FIXATIVES.has(e.name)).reduce((s, e) => s + e.pct, 0);
    const score = Math.max(0, Math.min(100, Math.round(fixed * 1.4 + base.length * 4)));
    out.fix.replaceChildren(
      el('p', {}, 'Score ', el('strong', { text: `${score} out of 100` }), `. Fixative share ${fixed.toFixed(1)}%.`),
      el('meter', { min: '0', max: '100', value: String(score), 'aria-label': 'Fixation score' }),
      line('A rule of thumb from how much of the base is a common fixative.', 'hint'));

    if (!list.length) return out.wearer.replaceChildren(line('Add notes to see a suggestion.', 'empty'));
    const counts = {};
    list.forEach((e) => (counts[e.family] = (counts[e.family] || 0) + 1));
    const dom = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    const season = ['Citrus', 'Aquatic'].includes(dom) ? 'spring and summer' : ['Woody', 'Resinous'].includes(dom) ? 'autumn and winter' : 'any season';
    const marketed = dom === 'Floral' ? 'mostly to women' : dom === 'Woody' ? 'mostly to men' : 'to anyone';
    out.wearer.replaceChildren(
      line(`Someone who likes ${dom.toLowerCase()} scents, from day into evening. Suited to ${season}.`),
      line(`Perfume marketing has usually sold blends like this ${marketed}. That is a sales convention, not something in the smell. Wear what you like.`, 'hint'));
  }

  function renderSafety() {
    const mine = names();
    for (const target of [out.ifra, out.allergens]) target.replaceChildren();
    const message = !mine.length ? 'Add notes to check them.' : notesFailed ? 'Note data could not be loaded, so nothing has been checked.' : !notes ? 'Loading note data\u2026' : null;
    if (message) {
      out.ifra.append(line(message, 'empty'));
      out.allergens.append(line(message, 'empty'));
      return;
    }
    const byId = new Map(notes.map((n) => [n.id, n]));
    const data = mine.map((name) => [name, byId.get(noteId(name))]);
    const coverage = (target, checked, unchecked) => {
      target.append(el('p', { class: 'coverage' }, el('strong', { text: `Checked for ${checked} of ${mine.length} ${mine.length === 1 ? 'note' : 'notes'}` })),
        el('meter', { min: '0', max: String(mine.length), value: String(checked), 'aria-label': `Checked for ${checked} of ${mine.length} notes` }));
      if (unchecked.length) target.append(line(`Not checked: ${listText(unchecked)}.`, 'unchecked'));
    };

    const ifraDone = data.filter(([, n]) => n?.safety?.ifra && n.safety.ifra.status !== 'not-checked');
    coverage(out.ifra, ifraDone.length, mine.filter((m) => !ifraDone.some(([name]) => name === m)));
    if (ifraDone.length) {
      out.ifra.append(el('ul', { class: 'findings' }, ...ifraDone.map(([name, n]) => {
        const { status, detail, src } = n.safety.ifra;
        return el('li', { class: `finding finding-${status}` }, el('strong', { text: `${name}: ${IFRA_WORDS[status] || status}. ` }), detail || '', ' ', basisBadge('sourced'), sourceList(src, sources));
      })));
    }
    out.ifra.append(line('Limits depend on the product type and the exact material. This is a pointer for reading, not a compliance check.', 'hint'));

    const allergenDone = data.filter(([, n]) => n?.safety?.allergens?.status === 'checked');
    coverage(out.allergens, allergenDone.length, mine.filter((m) => !allergenDone.some(([name]) => name === m)));
    if (allergenDone.length) {
      out.allergens.append(el('ul', { class: 'findings' }, ...allergenDone.map(([name, n]) => {
        const { names: found, src } = n.safety.allergens;
        return el('li', { class: 'finding' }, el('strong', { text: `${name}: ` }), found.length ? `can contain ${listText(found)}. ` : 'no declarable allergen listed in the named source. ', basisBadge('sourced'), sourceList(src, sources));
      })));
    }
    out.allergens.append(line('These lists are partial. A finished product needs a supplier\u2019s allergen declaration.', 'hint'));
  }

  function renderPairs() {
    const all = names();
    const mine = all.slice(0, 8);
    if (mine.length < 2) return out.pairs.replaceChildren(line('Add at least two notes to compare pairs.', 'empty'));
    const short = (n) => (n.length > 9 ? `${n.slice(0, 8)}\u2026` : n);
    const cell = (a, b) => {
      if (a === b) return el('td', { class: 'pair-self' });
      const count = CATALOG.filter((p) => perfumeNotes(p).includes(a) && perfumeNotes(p).includes(b)).length;
      const view = pairViews.get(pairKey(a, b));
      const label = `${a} with ${b}: listed together in ${count} catalogue ${count === 1 ? 'perfume' : 'perfumes'}${view ? `; our view: ${PAIR_WORDS[view]}` : ''}`;
      return el('td', { class: view ? `pair-${view}` : '', title: label },
        el('span', { 'aria-hidden': 'true', text: String(count) }), view && el('small', { 'aria-hidden': 'true', text: PAIR_WORDS[view] }), el('span', { class: 'visually-hidden', text: label }));
    };
    out.pairs.replaceChildren(
      el('p', {}, 'Numbers count the catalogue perfumes that list both notes ', basisBadge('measured'), '. Words are our own view of a few pairs ', basisBadge('editorial'), '. A blank view is not an approval.'),
      el('div', { class: 'table-scroll', tabindex: '0', role: 'region', 'aria-label': 'Pair table' },
        el('table', { class: 'matrix' },
          el('thead', {}, el('tr', {}, el('td'), ...mine.map((n) => el('th', { scope: 'col', title: n, text: short(n) })))),
          el('tbody', {}, ...mine.map((r) => el('tr', {}, el('th', { scope: 'row', title: r, text: short(r) }), ...mine.map((c) => cell(r, c))))))),
      all.length > 8 ? line('Showing the first 8 notes.', 'hint') : '');
  }

  function renderCharacter(list) {
    if (!list.length) {
      for (const k of ['wheel', 'radar', 'similar', 'suggest']) out[k].replaceChildren(line('Add notes to see this.', 'empty'));
      return;
    }
    const share = familyShare(list);
    const sum = FAMILIES.reduce((s, f) => s + share[f], 0) || 1;
    const present = FAMILIES.filter((f) => share[f] > 0).sort((a, b) => share[b] - share[a]);

    let at = 0;
    const stops = present.map((f) => {
      const from = at;
      at += (share[f] / sum) * 360;
      return `${familyColors[f]} ${from}deg ${at}deg`;
    });
    const wheel = el('div', { class: 'wheel', 'aria-hidden': 'true' });
    wheel.style.background = stops.length ? `conic-gradient(${stops.join(',')})` : 'var(--line)';
    const gaps = FAMILIES.filter((f) => !present.includes(f)).slice(0, 4);
    out.wheel.replaceChildren(el('div', { class: 'wheel-row' }, wheel,
      el('ul', { class: 'legend' }, ...present.map((f) => el('li', {}, swatch(f), `${f} ${Math.round((share[f] / sum) * 100)}%`)))),
      line(gaps.length ? `Not covered yet: ${listText(gaps)}.` : 'Every family is covered.', 'hint'));

    const cx = 180, cy = 130, r = 88;
    const max = Math.max(...FAMILIES.map((f) => share[f]), 1);
    const angle = (i) => (Math.PI * 2 * i) / FAMILIES.length - Math.PI / 2;
    const xy = (i, d) => [cx + Math.cos(angle(i)) * d, cy + Math.sin(angle(i)) * d];
    const radar = svg('svg', { class: 'radar', viewBox: '0 0 360 262', role: 'img', 'aria-label': `Family balance. ${present.map((f) => `${f} ${Math.round((share[f] / sum) * 100)} percent`).join(', ')}` });
    FAMILIES.forEach((f, i) => {
      const [x, y] = xy(i, r);
      const [tx, ty] = xy(i, r + 12);
      radar.append(svg('line', { x1: cx, y1: cy, x2: x, y2: y, class: 'radar-axis' }));
      const label = svg('text', { x: tx, y: ty + 4, 'text-anchor': Math.abs(tx - cx) < 12 ? 'middle' : tx > cx ? 'start' : 'end', class: share[f] ? 'radar-on' : '' });
      label.textContent = f;
      radar.append(label);
    });
    radar.append(svg('polygon', { class: 'radar-shape', points: FAMILIES.map((f, i) => xy(i, (share[f] / max) * r).join(',')).join(' ') }));
    out.radar.replaceChildren(radar);

    out.similar.replaceChildren(el('ul', { class: 'choices' }, ...similar(list).map((s) => el('li', {},
      el('span', { text: `${s.score}% similar to ${s.name}` }),
      el('button', { type: 'button', class: 'btn', 'aria-label': `Load ${s.name}`, onclick: () => loadPerfume(s.key) }, 'Load')))),
      line('Compares family balance only. Catalogue pyramids are marketing descriptions, not formulas.', 'hint'));

    const picks = suggestions(names());
    out.suggest.replaceChildren(picks.length ? el('ul', { class: 'choices' }, ...picks.map((s) => {
      const layer = suggestLayer(s.note);
      return el('li', {},
        el('div', {},
          el('a', { href: `#discover/note/${noteId(s.note)}`, text: s.note }),
          el('span', { class: 'confidence', text: `${s.confidence} confidence` }),
          el('p', { class: 'hint', text: `Listed alongside ${listText(s.shared.slice(0, 3))} in ${s.count} of our ${CATALOG.length} catalogue perfumes.` })),
        el('button', { type: 'button', class: 'btn', onclick: () => addNote(layer, s.note) }, `Add to ${layer}`));
    })) : line('No catalogue perfume pairs anything new with these notes, so we have no suggestion.', 'empty'));
  }

  function renderAccords() {
    out.accords.replaceChildren(el('ul', { class: 'choices' }, ...[...PRESET_ACCORDS, ...custom].map((a) => el('li', {},
      el('div', {}, el('strong', { text: a.name }), el('p', { class: 'hint', text: listText(a.notes) })),
      el('button', { type: 'button', class: 'btn', 'aria-label': `Apply ${a.name}`, onclick: () => a.notes.forEach((n, i) => addNote(familyLayer(n, i), n)) }, 'Apply')))));
  }

  function renderTutorial() {
    const steps = TUTORIALS[tutorialSelect.value];
    out.tutorial.replaceChildren(line('Each button replaces the pyramid with the build up to that step.', 'hint'),
      el('ol', { class: 'steps' }, ...steps.map((s, i) => el('li', {},
        el('div', {}, el('strong', { text: s.title }), el('p', { class: 'hint', text: `${s.why} ${listText(s.notes.map((n) => n[1]))}.` })),
        el('button', {
          type: 'button', class: 'btn', 'aria-label': `Load step ${i + 1}, ${s.title}`,
          onclick: () => {
            const next = { top: [], heart: [], base: [] };
            steps.slice(0, i + 1).forEach((x) => x.notes.forEach(([l, n]) => next[l].push(n)));
            setMix(next);
          }
        }, 'Load')))));
  }

  function render() {
    const list = entries();
    renderSliders(list);
    const sum = total();
    const locked = Math.abs(sum - 100) <= 0.2;
    totalOut.textContent = list.length ? `Total ${sum.toFixed(1)}%${locked ? '' : ', not yet 100%'}` : '';
    totalOut.classList.toggle('is-off', Boolean(list.length) && !locked);
    normaliseButton.disabled = !list.length;
    shareButton.disabled = !list.length;
    renderCost(list);
    renderWear(list);
    renderCharacter(list);
  }

  // Safety and pairs depend only on which notes are present, not on amounts.
  let presence = null;
  function update() {
    render();
    const now = LAYERS.map((l) => getMix()[l].join()).join('|');
    if (now === presence) return;
    presence = now;
    renderSafety();
    renderPairs();
  }

  renderAccords();
  renderTutorial();
  onChange(update);
  update();

  Promise.all([loadNotes(), loadSources().catch(() => ({}))]).then(([n, s]) => {
    notes = n;
    sources = s;
    renderSafety();
  }).catch(() => {
    notesFailed = true;
    renderSafety();
  });
}
