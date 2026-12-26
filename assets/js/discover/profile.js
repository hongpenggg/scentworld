// One note, every attribute, each with its basis.
import { noteId, getNoteFamily } from '../library.js';
import { addNote, getMix, suggestLayer } from '../composer.js';
import { basisBadge, sourceList } from '../evidence.js';
import { toast } from '../store.js';
import { h, plural } from './dom.js';
import {
  LAYERS, MATERIALS, FIELDS, COVERAGE_TOTAL, familyColor, fieldBasis, hasValue,
  ifraStatus, allergenStatus, catalogueUses, companions
} from './model.js';

const IFRA = {
  prohibited: ['Prohibited', 'An IFRA Standard says this material should not be used as a fragrance ingredient.'],
  restricted: ['Restricted', 'An IFRA Standard limits how much may be used. The limit depends on the type of product.'],
  constituent: ['Contains a regulated substance', 'No IFRA Standard names this material itself, but one covers a substance found in it. That Standard still applies.'],
  listed: ['Has a Standard', 'IFRA publishes a Standard for this material. The index we read does not say whether it prohibits or limits it, so read the Standard.'],
  specification: ['Specification', 'An IFRA Standard sets conditions the material has to meet, such as purity, before it is used.'],
  'none-found': ['No Standard found', 'We found no IFRA Standard in the source searched. That is not a statement that the material is safe.'],
  'not-checked': ['Not checked', 'We have not checked IFRA Standards for this note, so nothing can be concluded either way.']
};

const UNSOURCED = 'Not yet sourced';

export function renderProfile(model, note, { origins, places, sources }) {
  const profile = note.profile;
  const refs = [];
  const refItems = new Map();

  // Numbered references: each field points into the one list at the foot of the page.
  const cite = (ids) => {
    if (!ids?.length) return null;
    return h('span', { class: 'cites' }, ids.length > 1 ? 'Sources ' : 'Source ', ids.map((id) => {
      if (!refs.includes(id)) refs.push(id);
      const n = refs.indexOf(id) + 1;
      return h('button', {
        type: 'button', class: 'cite', 'aria-label': `Show source ${n}`,
        on: { click: () => { const li = refItems.get(id); li.scrollIntoView({ block: 'center' }); li.focus({ preventScroll: true }); } }
      }, String(n));
    }));
  };

  const row = (label, ...content) => h('div', { class: 'attr' }, h('dt', {}, label), h('dd', {}, content));
  const missing = () => h('span', { class: 'missing' }, UNSOURCED);

  const fieldRow = ([key, label]) => {
    const field = profile?.fields?.[key];
    if (!hasValue(field)) return row(label, missing());
    const basis = fieldBasis(field);
    const value = Array.isArray(field.value)
      ? h('ul', { class: 'values' }, field.value.map((v) => h('li', {}, v)))
      : h('span', {}, field.value);
    const layer = key === 'volatility' && note.layer ? h('span', { class: 'layer-word' }, `Used as a ${note.layer} note`) : null;
    return row(label,
      h('div', { class: `claim claim-${basis}` }, value, layer),
      h('div', { class: 'claim-foot' }, basisBadge(basis), cite(field.src)));
  };

  const material = note.material
    ? row('Material', h('span', {}, MATERIALS[note.material] || note.material), h('div', { class: 'claim-foot' }, h('span', { class: 'ours' }, 'Our classification')))
    : row('Material', missing());

  const table = h('dl', { class: 'attrs' },
    row('Family', h('a', { href: `#discover/family/${noteId(note.family)}` }, note.family),
      h('div', { class: 'claim-foot' }, h('span', { class: 'ours' }, 'Our classification'))),
    material,
    FIELDS.map(fieldRow));

  // Completeness
  const covered = note.covered;
  const completeness = h('div', { class: 'completeness' },
    h('span', { class: 'segments', 'aria-hidden': 'true' },
      Array.from({ length: COVERAGE_TOTAL }, (_, i) => h('span', { class: i < covered ? 'on' : '' }))),
    h('p', {}, h('strong', {}, `${covered} of ${COVERAGE_TOTAL} fields sourced`),
      ' (seven attributes, the IFRA check and the allergen check).'));

  // Safety
  const status = ifraStatus(profile);
  const ifra = profile?.safety?.ifra;
  const [ifraLabel, ifraText] = IFRA[status] || IFRA['not-checked'];
  const allergens = profile?.safety?.allergens;
  const checked = allergenStatus(profile) === 'checked';
  const safety = h('section', { class: 'block', 'aria-labelledby': 'disc-safety' },
    h('h2', { id: 'disc-safety' }, 'Safety'),
    h('dl', { class: 'attrs' },
      row('IFRA',
        h('p', { class: `notice notice-${status}` }, h('strong', {}, `${ifraLabel}. `), ifraText),
        status !== 'not-checked' && ifra.detail ? h('p', {}, ifra.detail) : null,
        h('div', { class: 'claim-foot' }, status !== 'not-checked' ? [basisBadge('sourced'), cite(ifra.src)] : null)),
      row('Allergens',
        !checked
          ? h('p', { class: 'notice notice-not-checked' }, h('strong', {}, 'Not checked. '), 'We have not checked which EU-declarable allergens this material can contain.')
          : allergens.names.length
            ? [h('p', {}, 'This material can contain these EU-declarable allergens. The list is partial, so there may be others.'), h('ul', { class: 'values' }, allergens.names.map((a) => h('li', {}, a)))]
            : h('p', {}, 'No EU-declarable allergen was identified in the source checked. People can still react to it.'),
        checked ? h('div', { class: 'claim-foot' }, basisBadge('sourced'), cite(allergens.src)) : null)),
    h('p', { class: 'aside' }, 'This is not a safety assessment. ',
      h('a', { href: '#discover/learn/safety-notices' }, 'How to read IFRA and allergen notices')));

  // Actions
  const suggested = note.layer || suggestLayer(note.name);
  const layerSelect = h('select', { id: 'disc-add-layer' },
    LAYERS.map((l) => h('option', { value: l, selected: l === suggested }, `${l[0].toUpperCase()}${l.slice(1)} note`)));
  const addButton = h('button', { type: 'button', class: 'btn-primary' }, 'Add to formula');
  const added = h('p', { class: 'add-status', role: 'status' });
  const syncAdd = () => {
    const already = getMix()[layerSelect.value].includes(note.name);
    addButton.disabled = already;
    added.replaceChildren(...(already
      ? [`In your formula as a ${layerSelect.value} note. `, h('a', { href: '#compose' }, 'Open Compose')]
      : []));
  };
  addButton.addEventListener('click', () => {
    if (addNote(layerSelect.value, note.name)) toast(`${note.name} added as a ${layerSelect.value} note`);
    syncAdd();
  });
  layerSelect.addEventListener('change', syncAdd);
  syncAdd();

  const origin = origins.find((o) => o.note === note.name);
  const actions = h('div', { class: 'actions' },
    h('div', { class: 'add' }, h('label', { for: 'disc-add-layer', class: 'visually-hidden' }, 'Layer to add it to'), layerSelect, addButton),
    origin ? h('a', { class: 'btn', href: `#explore/origin/${note.id}` }, 'See where it comes from') : null,
    added);

  // Famous uses
  const uses = catalogueUses(note.name);
  const usesBlock = h('section', { class: 'block' },
    h('h2', {}, 'Famous uses'),
    uses.length
      ? [h('p', { class: 'aside' }, `${plural(uses.length, 'fragrance')} listed in our catalogue; pyramids are marketing descriptions, not formulas.`),
        h('ul', { class: 'uses' }, uses.map(({ perfume, layers }) => h('li', {},
          h('span', { class: 'use-name' }, perfume.name), h('span', { class: 'use-brand' }, perfume.brand),
          h('span', { class: 'use-layer' }, `${layers.join(' and ')} note`))))]
      : h('p', {}, 'No fragrance in our catalogue lists this note. The catalogue is small, so that says little about how often perfumers use it.'));

  // Places
  const smelling = [];
  for (const place of places) {
    for (const smell of place.smells) if (smell.note === note.name) smelling.push({ place, smell });
  }
  const order = { documented: 0, inferred: 1, editorial: 2 };
  smelling.sort((a, b) => (order[a.smell.basis] - order[b.smell.basis]) || a.place.name.localeCompare(b.place.name));
  const placeItem = ({ place, smell }) => h('li', {},
    h('a', { href: `#explore/place/${place.id}` }, place.name === place.city ? place.name : `${place.name}, ${place.city}`),
    h('span', { class: 'smell-label' }, smell.label),
    basisBadge(smell.basis));
  const placeList = h('ul', { class: 'places' }, smelling.slice(0, 8).map(placeItem));
  const more = smelling.length > 8
    ? h('button', { type: 'button', class: 'btn', on: { click: () => {
      const extra = smelling.slice(8).map(placeItem);
      placeList.append(...extra);
      extra[0].querySelector('a').focus();
      more.remove();
    } } }, `Show all ${smelling.length} places`)
    : null;
  const placesBlock = h('section', { class: 'block' },
    h('h2', {}, 'Where the Atlas smells of it'),
    smelling.length ? [placeList, more] : h('p', {}, 'No place in the Atlas is tagged with this note yet.'));

  // Related
  const link = (name, extra) => {
    const other = model.byName.get(name);
    return h('li', { style: { '--family': familyColor(other?.family || getNoteFamily(name)) } },
      other ? h('a', { href: `#discover/note/${other.id}` }, name) : h('span', {}, name),
      extra ? h('span', { class: 'count' }, extra) : null);
  };
  const together = companions(note.name).slice(0, 10);
  const kin = model.list.filter((n) => n.family === note.family && n.id !== note.id);
  const nearest = [...kin].sort((a, b) => (b.layer === note.layer) - (a.layer === note.layer)).slice(0, 10);
  const related = h('section', { class: 'block' },
    h('h2', {}, 'Related notes'),
    h('h3', {}, 'Listed alongside it'),
    together.length
      ? [h('p', { class: 'aside' }, 'The number is how many catalogue fragrances list both.'),
        h('ul', { class: 'related' }, together.map(([name, count]) => link(name, String(count))))]
      : h('p', {}, 'No catalogue fragrance lists it, so there is nothing to count.'),
    h('h3', {}, `Also ${note.family.toLowerCase()}`),
    h('ul', { class: 'related' }, nearest.map((n) => link(n.name))),
    kin.length > nearest.length ? h('p', {}, h('a', { href: `#discover/family/${noteId(note.family)}` }, `All ${kin.length + 1} ${note.family.toLowerCase()} notes`)) : null);

  // Sources (built last so that every citation has been numbered)
  const list = refs.length ? sourceList(refs, sources) : null;
  list?.querySelectorAll(':scope > li').forEach((li, i) => { li.tabIndex = -1; refItems.set(refs[i], li); });
  const sourcesBlock = h('section', { class: 'block refs' },
    h('h2', {}, 'Sources and further reading'),
    list || h('p', {}, profile ? 'No source cited for this note yet. Anything shown above is general perfumery knowledge.' : 'No profile has been written for this note yet.'));

  return h('article', { class: 'profile', style: { '--family': familyColor(note.family) } },
    h('p', { class: 'back' }, h('a', { href: '#discover' }, 'Back to all notes')),
    h('header', { class: 'profile-head' },
      h('h1', { tabindex: '-1' }, note.name),
      profile?.aliases?.length ? h('p', { class: 'aliases' }, `Also called ${profile.aliases.join(', ')}`) : null,
      h('p', { class: 'summary' }, profile?.summary || `A ${note.family.toLowerCase()} note. Its profile has not been written yet.`),
      actions),
    h('div', { class: 'profile-grid' },
      h('div', {}, completeness, table, safety, sourcesBlock),
      h('div', { class: 'profile-side' }, placesBlock, usesBlock, related)));
}
