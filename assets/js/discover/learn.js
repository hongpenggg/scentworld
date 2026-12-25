// Short lessons. General perfumery knowledge, labelled as such.
import { noteId } from '../library.js';
import { getMix, setMix } from '../composer.js';
import { basisBadge } from '../evidence.js';
import { navigate, toast } from '../store.js';
import { h, svg, plural } from './dom.js';
import { LAYERS, familyColor } from './model.js';

/** A formula the visitor can open in Compose. Replacing an existing formula asks first. */
function example(title, text, mix) {
  const box = h('div', { class: 'example' });
  const load = () => {
    setMix(mix);
    toast(`${title} is in your formula`);
    navigate('#compose');
  };
  const button = h('button', { type: 'button', class: 'btn' }, 'Try this in Compose');
  const confirm = h('div', { class: 'confirm', hidden: true });
  button.addEventListener('click', () => {
    const count = LAYERS.reduce((n, l) => n + getMix()[l].length, 0);
    if (!count) return load();
    const yes = h('button', { type: 'button', class: 'btn-primary', on: { click: load } }, 'Replace my formula');
    const no = h('button', { type: 'button', class: 'btn', on: { click: () => { confirm.hidden = true; button.hidden = false; button.focus(); } } }, 'Keep it');
    confirm.replaceChildren(h('p', {}, `This replaces the ${plural(count, 'note')} in your formula.`), yes, no);
    confirm.hidden = false;
    button.hidden = true;
    yes.focus();
  });
  box.append(h('h3', {}, title), h('p', {}, text),
    h('dl', { class: 'pyramid' }, LAYERS.map((l) => h('div', {},
      h('dt', {}, `${l[0].toUpperCase()}${l.slice(1)}`),
      h('dd', {}, mix[l].join(', ') || 'Nothing')))),
    button, confirm);
  return box;
}

const noteLink = (name) => h('a', { href: `#discover/note/${noteId(name)}` }, name);

/** A row of choices that swaps the panel beneath it. */
function picker(label, options, render) {
  const panel = h('div', { class: 'picker-panel', 'aria-live': 'polite' });
  const buttons = options.map((option, i) => h('button', {
    type: 'button', class: 'pick', on: { click: () => choose(i) }
  }, option.name));
  function choose(i) {
    buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
    panel.replaceChildren(...[render(options[i])].flat());
  }
  choose(0);
  return h('div', { class: 'picker' }, h('div', { class: 'picks', role: 'group', 'aria-label': label }, buttons), panel);
}

// ---- Pyramid and volatility ----

const CURVES = {
  top: { label: 'Top', dash: '', at: (t) => Math.exp(-t / 0.55) },
  heart: { label: 'Heart', dash: '9 5', at: (t) => 0.82 * (1 - 0.6 * Math.exp(-t / 0.25)) * Math.exp(-t / 3) },
  base: { label: 'Base', dash: '2 4', at: (t) => 0.55 * (1 - 0.55 * Math.exp(-t / 0.6)) * Math.exp(-t / 14) }
};
const HOURS = 8;

function clock(t) {
  const minutes = Math.round(t * 12) * 5;
  if (minutes === 0) return 'Just sprayed';
  const hrs = Math.floor(minutes / 60);
  const min = minutes % 60;
  return `${hrs ? plural(hrs, 'hour') : ''}${hrs && min ? ' ' : ''}${min ? plural(min, 'minute') : ''} after spraying`;
}

function evaporation() {
  const W = 640, H = 260, L = 8, R = 8, T = 10, B = 28;
  // Square-root time, so the fast first hour is not squashed into a sliver.
  const x = (t) => L + Math.sqrt(t / HOURS) * (W - L - R);
  const y = (v) => T + (1 - v) * (H - T - B);
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'evap', role: 'img', 'aria-label': 'Schematic chart: top notes fade within about an hour, heart notes over several hours, base notes last longest.' });
  chart.append(svg('line', { x1: L, x2: W - R, y1: y(0), y2: y(0), class: 'axis' }));
  for (const [t, text] of [[0, '0'], [0.25, '15 min'], [1, '1 h'], [2, '2 h'], [4, '4 h'], [8, '8 h']]) {
    chart.append(svg('text', { x: x(t), y: H - 8, class: 'tick', 'text-anchor': t === 0 ? 'start' : t === HOURS ? 'end' : 'middle' }, text));
  }
  for (const [key, curve] of Object.entries(CURVES)) {
    const points = Array.from({ length: 161 }, (_, i) => {
      const t = HOURS * (i / 160) ** 2;
      return `${x(t).toFixed(1)},${y(curve.at(t)).toFixed(1)}`;
    }).join(' ');
    chart.append(svg('polyline', { points, class: `curve curve-${key}`, 'stroke-dasharray': curve.dash }));
  }
  const cursor = svg('line', { y1: T, y2: H - B, class: 'cursor' });
  chart.append(cursor);

  const time = h('output', { for: 'disc-time', class: 'time' });
  const slider = h('input', { type: 'range', id: 'disc-time', min: '0', max: '100', value: '0' });
  const bars = Object.entries(CURVES).map(([key, curve]) => {
    const fill = h('span', { class: `bar-fill curve-${key}` });
    const value = h('span', { class: 'bar-value' });
    return { key, curve, fill, value, el: h('li', {}, h('span', { class: 'bar-name' }, curve.label), h('span', { class: 'bar' }, fill), value) };
  });
  const word = (v) => (v > 0.6 ? 'Strong' : v > 0.3 ? 'Clear' : v > 0.1 ? 'Faint' : 'Nearly gone');
  const update = () => {
    const t = HOURS * (Number(slider.value) / 100) ** 2;
    time.textContent = clock(t);
    slider.setAttribute('aria-valuetext', clock(t));
    cursor.setAttribute('x1', x(t));
    cursor.setAttribute('x2', x(t));
    for (const bar of bars) {
      const v = bar.curve.at(t);
      bar.fill.style.width = `${v * 100}%`;
      bar.value.textContent = word(v);
    }
  };
  slider.addEventListener('input', update);
  update();

  const key = h('ul', { class: 'legend' }, Object.entries(CURVES).map(([k, c]) => h('li', {},
    svg('svg', { viewBox: '0 0 34 8', width: '34', height: '8', 'aria-hidden': 'true' },
      svg('line', { x1: 0, x2: 34, y1: 4, y2: 4, class: `curve curve-${k}`, 'stroke-dasharray': c.dash })),
    c.label)));

  return h('figure', { class: 'figure' }, key, chart,
    h('div', { class: 'time-control' }, h('label', { for: 'disc-time' }, 'Time on skin'), time, slider),
    h('ul', { class: 'bars' }, bars.map((b) => b.el)),
    h('figcaption', {}, 'Schematic. The curves show the idea, not measurements of any material or perfume. Skin, temperature and dose all change the timing.'));
}

// ---- Lessons ----

const FAMILY_EXAMPLES = [
  {
    name: 'Fougère', text: 'French for fern. Built on lavender over oakmoss with a sweet hay note, usually from coumarin or tonka. No fern is involved.',
    mix: { top: ['Bergamot', 'Lavender'], heart: ['Geranium', 'Sage'], base: ['Oakmoss', 'Tonka Bean', 'Vetiver'] }
  },
  {
    name: 'Chypre', text: 'Named after François Coty’s Chypre of 1917. A bright citrus opening over a mossy, woody base with labdanum.',
    mix: { top: ['Bergamot'], heart: ['Rose', 'Jasmine'], base: ['Oakmoss', 'Patchouli', 'Labdanum'] }
  },
  {
    name: 'Amber', text: 'Warm, sweet and resinous. Older books call this family oriental; many houses now say amber instead.',
    mix: { top: ['Mandarin', 'Cardamom'], heart: ['Rose', 'Cinnamon'], base: ['Labdanum', 'Benzoin', 'Vanilla'] }
  }
];

const METHODS = [
  {
    name: 'Steam distillation', gives: 'Essential oil', used: ['Lavender', 'Patchouli', 'Vetiver'],
    steps: ['Steam passes through the plant material and carries off the volatile molecules.', 'The vapour is cooled back to liquid.', 'The oil separates from the water and is drawn off. The scented water is called a hydrosol.'],
    mix: { top: ['Lavender'], heart: ['Geranium'], base: ['Patchouli', 'Vetiver'] }
  },
  {
    name: 'Cold expression', gives: 'Expressed oil', used: ['Bergamot', 'Lemon', 'Orange'],
    steps: ['Citrus peel is pricked, grated or pressed without heat.', 'The oil is washed out of the pulp.', 'A centrifuge separates the oil. Skipping heat keeps the smell close to fresh peel.'],
    mix: { top: ['Bergamot', 'Lemon', 'Orange'], heart: [], base: [] }
  },
  {
    name: 'Solvent extraction', gives: 'Concrete, then absolute', used: ['Jasmine', 'Tuberose', 'Oakmoss'],
    steps: ['A solvent dissolves the scented compounds and waxes out of delicate material.', 'The solvent is evaporated, leaving a waxy solid called a concrete.', 'Washing the concrete with alcohol and removing the wax gives the absolute.'],
    mix: { top: [], heart: ['Jasmine', 'Tuberose'], base: ['Oakmoss'] }
  },
  {
    name: 'Carbon dioxide extraction', gives: 'CO2 extract', used: ['Ginger', 'Vanilla', 'Pink Pepper'],
    steps: ['Carbon dioxide under pressure behaves as a solvent.', 'It runs through the material at a fairly low temperature.', 'Releasing the pressure lets the gas escape and leaves the extract behind.'],
    mix: { top: ['Pink Pepper', 'Ginger'], heart: [], base: ['Vanilla'] }
  },
  {
    name: 'Enfleurage', gives: 'Pomade, then absolute', used: ['Tuberose', 'Jasmine'],
    steps: ['Fresh petals are laid on a thin layer of fat.', 'Spent flowers are swapped for fresh ones until the fat is saturated.', 'Alcohol draws the scent out of the fat. It is slow and costly, and now rare.'],
    mix: { top: [], heart: ['Tuberose', 'Jasmine'], base: [] }
  },
  {
    name: 'Tincture', gives: 'Tincture', used: ['Vanilla', 'Benzoin', 'Ambergris'],
    steps: ['The material is left to steep in alcohol.', 'Over weeks or months the alcohol takes up its scent.', 'The liquid is filtered off and used as it is.'],
    mix: { top: [], heart: [], base: ['Vanilla', 'Benzoin', 'Ambergris'] }
  }
];

const STRENGTHS = [
  { name: 'Eau de cologne', low: 3, high: 8, note: 'Light and short-lived. The word cologne is also used loosely for any men’s fragrance.' },
  { name: 'Eau de toilette', low: 8, high: 15, note: 'A common everyday strength.' },
  { name: 'Eau de parfum', low: 15, high: 20, note: 'Richer, and often with more base showing.' },
  { name: 'Parfum', low: 20, high: 40, note: 'Also called extrait. Usually worn close and in small amounts.' }
];

const MATERIAL_TYPES = [
  {
    name: 'Natural', text: 'Taken from a plant or animal source by distillation, pressing or extraction. It holds many molecules at once and varies with place, season and producer.',
    examples: ['Patchouli', 'Bergamot', 'Frankincense'], caveat: 'Natural does not mean gentle. Many common allergens occur in natural oils.',
    mix: { top: ['Bergamot'], heart: [], base: ['Patchouli', 'Frankincense'] }
  },
  {
    name: 'Synthetic', text: 'Made by chemical synthesis. Some copy a molecule found in nature, others do not occur in nature at all. A single molecule behaves the same from batch to batch.',
    examples: ['Hedione', 'Iso E Super', 'Ambroxan'], caveat: 'Synthetic does not mean cheap or crude.',
    mix: { top: [], heart: ['Hedione'], base: ['Iso E Super', 'Ambroxan'] }
  },
  {
    name: 'Accord', text: 'A blend that reads as one smell. Perfumers build accords for things that give up no usable oil, such as lily of the valley or sea air.',
    examples: ['Lily-of-the-valley', 'Sea Water', 'Leather'], caveat: 'An accord named after a flower may contain nothing from that flower.',
    mix: { top: ['Sea Water'], heart: ['Lily-of-the-valley'], base: ['Leather'] }
  }
];

function familiesSection(model) {
  return [
    h('p', {}, 'A family is a shorthand for the overall impression. There is no single official list: books and brands group things differently. Ours has ',
      String(model.familyNames.length), ' families, and some notes could sit in two.'),
    h('ul', { class: 'family-organ' }, model.familyNames.map((family) => h('li', { style: { '--family': familyColor(family) } },
      h('a', { href: `#discover/family/${noteId(family)}` }, family),
      h('span', { class: 'count' }, plural(model.list.filter((n) => n.family === family).length, 'note'))))),
    h('h2', {}, 'Three classic shapes'),
    h('p', {}, 'Beyond single families, some combinations are common enough to have names.'),
    picker('Classic structures', FAMILY_EXAMPLES, (f) => example(f.name, f.text, f.mix))
  ];
}

function safetySection() {
  const terms = [
    { name: 'Parfum', text: 'The fragrance mixture as a whole. Its ingredients are generally not listed one by one.' },
    { name: 'Linalool', text: 'A declarable allergen found in many materials, lavender among them. It is named so that people who react to it can avoid it.' },
    { name: 'Limonene', text: 'A declarable allergen abundant in citrus peel oils.' },
    { name: 'Alcohol denat.', text: 'The solvent. It is not part of the allergen list.' }
  ];
  const statuses = [
    ['Prohibited', 'Should not be used as a fragrance ingredient.'],
    ['Restricted', 'Allowed up to a limit that differs by product type, since a rinsed shampoo and a leave-on lotion expose skin differently.'],
    ['Specification', 'Allowed if it meets a condition, such as a purity requirement.'],
    ['No Standard found', 'We searched a named source and found nothing. It says nothing about your skin.'],
    ['Not checked', 'We have not looked.']
  ];
  return [
    h('h2', {}, 'IFRA Standards'),
    h('p', {}, 'IFRA, the International Fragrance Association, is an industry body. Its Standards are rules the industry sets for itself. They are not law, and they are amended over time.'),
    h('dl', { class: 'attrs' }, statuses.map(([term, text]) => h('div', { class: 'attr' }, h('dt', {}, term), h('dd', {}, text)))),
    h('h2', {}, 'Allergen names on a label'),
    h('p', {}, 'In the EU, certain fragrance allergens must be named in a cosmetic’s ingredient list once they pass 0.001% in leave-on products or 0.01% in rinse-off products. A 2023 amendment made that list much longer, with a transition period running to 2028.'),
    h('p', {}, 'Choose a word from this invented label.'),
    picker('Words on an example label', terms, (t) => h('p', {}, h('strong', {}, `${t.name}. `), t.text)),
    h('p', {}, 'A named allergen is a disclosure, not a ban. The absence of a warning on this site is never a sign that something is safe. If you have reacted to fragrance before, ask a dermatologist.'),
    example('A formula worth reading closely', 'Citrus and lavender materials commonly carry declarable allergens. Open it and look at what the panel reports, and what it says it has not checked.',
      { top: ['Bergamot', 'Lemon'], heart: ['Lavender', 'Rose'], base: ['Oakmoss'] }),
    h('h2', {}, 'Further reading'),
    h('ul', { class: 'reading' }, [
      ['IFRA: reading the Standards', 'https://ifrafragrance.org/safe-use/reading-the-standards'],
      ['European Commission: fragrance allergens labelling', 'https://single-market-economy.ec.europa.eu/sectors/cosmetics/cosmetic-products-specific-topics/fragrance-allergens-labelling_en'],
      ['Regulation (EU) 2023/1545 on EUR-Lex', 'https://eur-lex.europa.eu/eli/reg/2023/1545/oj']
    ].map(([title, url]) => h('li', {}, h('a', { href: url, target: '_blank', rel: 'noopener' }, title)))),
    h('p', { class: 'aside' }, 'We found these links through a search and have not read the pages in full. Check the current text before relying on it.')
  ];
}

function evidenceSection() {
  const groups = [
    ['For places and their smells', [
      ['documented', 'A source describes the smell at that place.'],
      ['inferred', 'A source shows a fish market is there. We reason that it smells of fish.'],
      ['editorial', 'We wrote it from our own reasoning.']]],
    ['For note profiles', [
      ['measured', 'A figure or composition with a source, or a count we can make from our own data.'],
      ['sourced', 'A statement with a source.'],
      ['estimate', 'General perfumery knowledge with no source.']]]
  ];
  const quiz = [
    { name: 'A guidebook describes the smell of roasting coffee in one street', answer: 'documented', why: 'The source speaks about the smell itself, at that place.' },
    { name: 'A city website lists a flower market on the square', answer: 'inferred', why: 'The source shows the flowers are there. The smell is our step.' },
    { name: 'We think a harbour probably smells of salt at dawn', answer: 'editorial', why: 'No source is involved.' }
  ];
  return [
    h('p', {}, 'Every claim on this site carries a label, so you can tell what was found from what was reasoned. The border of each label differs too: solid for the strongest, dashed or dotted for the weaker ones.'),
    groups.map(([title, items]) => [h('h2', {}, title),
      h('dl', { class: 'attrs' }, items.map(([basis, text]) => h('div', { class: 'attr' }, h('dt', {}, basisBadge(basis)), h('dd', {}, text))))]),
    h('h2', {}, 'Two more things'),
    h('p', {}, 'Strength by time of day is always a modelled estimate. A sourced place still has a guessed curve.'),
    h('p', {}, 'A coverage count such as “3 of 9 fields sourced” says how much we have checked. It does not rate the material.'),
    h('h2', {}, 'Which label would you give it?'),
    picker('Example claims', quiz, (q) => {
      const answer = h('div', { 'aria-live': 'polite' });
      const choices = ['documented', 'inferred', 'editorial'].map((b) => h('button', { type: 'button', class: 'btn', on: { click: () => {
        answer.replaceChildren(h('p', {}, h('strong', {}, b === q.answer ? 'Yes. ' : `Not quite, it is ${q.answer}. `), q.why));
      } } }, `${b[0].toUpperCase()}${b.slice(1)}`));
      return [h('p', {}, q.name, '.'), h('div', { class: 'choices' }, choices), answer];
    }),
    example('Labels in practice', 'Open this in Compose and read the label beside each readout: which are measured, which are sourced and which are estimates.',
      { top: ['Bergamot'], heart: ['Lavender'], base: ['Sandalwood'] })
  ];
}

export const LESSONS = [
  {
    slug: 'pyramid', title: 'The pyramid and evaporation', blurb: 'Why a perfume smells different an hour later.',
    body: () => [
      h('p', {}, 'Molecules leave your skin at different speeds. Small, light ones go first; larger, heavier ones linger. Perfumers describe this as three layers.'),
      h('p', {}, 'Top notes, often citrus and light greens, make the first impression. Heart notes, often florals and spices, carry the middle hours. Base notes, such as woods, resins and musks, stay longest and slow the others down.'),
      evaporation(),
      h('p', {}, 'The pyramid on a shop card is a description of the intended effect. It is not a list of ingredients, and the layers overlap from the start.'),
      example('One note pair per layer', 'Open it and listen for which layer you would notice first.',
        { top: ['Bergamot', 'Lemon'], heart: ['Jasmine', 'Rose'], base: ['Sandalwood', 'Vanilla'] })
    ]
  },
  { slug: 'families', title: 'Fragrance families', blurb: 'How perfumers group smells, and the classic shapes.', body: familiesSection },
  {
    slug: 'materials', title: 'Natural, synthetic and accord', blurb: 'Three kinds of thing that share one list of notes.',
    body: () => [
      h('p', {}, 'A note is a name for a smell. What goes into the bottle to produce it can be one of three things, and most perfumes use all of them.'),
      picker('Kinds of material', MATERIAL_TYPES, (m) => [
        h('p', {}, m.text), h('p', {}, m.caveat),
        h('p', {}, 'Examples: ', m.examples.flatMap((n, i) => [i ? ', ' : '', noteLink(n)])),
        example(`${m.name} example`, 'A small formula built around this idea.', m.mix)])
    ]
  },
  {
    slug: 'extraction', title: 'How scent is extracted', blurb: 'Steam, pressure, solvents, fat and patience.',
    body: () => [
      h('p', {}, 'The method depends on what the material can survive. The same plant can give quite different smells by different methods.'),
      picker('Extraction methods', METHODS, (m) => [
        h('ol', { class: 'steps' }, m.steps.map((s) => h('li', {}, s))),
        h('p', {}, `What you get: ${m.gives.toLowerCase()}. Often used for `, m.used.flatMap((n, i) => [i ? ', ' : '', noteLink(n)]), '.'),
        example(`Materials from ${m.name.toLowerCase()}`, 'These are typical of the method. A given supplier may work differently.', m.mix)])
    ]
  },
  {
    slug: 'concentration', title: 'Concentration types', blurb: 'What eau de toilette and eau de parfum usually mean.',
    body: () => [
      h('p', {}, 'The name on the bottle hints at how much fragrance concentrate is dissolved in the solvent. These ranges are trade convention, not regulation. One house’s eau de toilette can be stronger than another’s eau de parfum.'),
      picker('Concentration types', STRENGTHS, (s) => [
        h('div', { class: 'strength' },
          h('div', { class: 'strength-bar', role: 'img', 'aria-label': `About ${s.low} to ${s.high} percent concentrate` },
            h('span', { class: 'strength-low', style: { width: `${s.low}%` } }),
            h('span', { class: 'strength-range', style: { width: `${s.high - s.low}%` } })),
          h('p', {}, h('strong', {}, `About ${s.low} to ${s.high}% concentrate. `), `In a 50 ml bottle that is roughly ${s.low / 2} to ${s.high / 2} ml. ${s.note}`))]),
      h('p', {}, 'Strength is one influence on how long a scent lasts. The materials matter as much.'),
      example('A cologne-style formula', 'Mostly citrus, with a light herb and wood. You can change the concentration in Compose.',
        { top: ['Bergamot', 'Lemon', 'Orange'], heart: ['Neroli', 'Rosemary'], base: ['Cedar'] })
    ]
  },
  { slug: 'safety-notices', title: 'Reading IFRA and allergen notices', blurb: 'What a restriction means, and what silence does not.', body: safetySection },
  { slug: 'evidence-labels', title: 'Reading our evidence labels', blurb: 'Documented, inferred, editorial, measured, sourced, estimate.', body: evidenceSection }
];

export function renderLessonList() {
  return h('div', { class: 'lessons' },
    h('h1', { tabindex: '-1' }, 'Lessons'),
    h('p', { class: 'lead' }, `Seven short pieces on how perfume works, each with a formula you can open in Compose.`),
    h('ol', {}, LESSONS.map((l) => h('li', {},
      h('a', { href: `#discover/learn/${l.slug}` }, l.title), h('p', {}, l.blurb)))));
}

export function renderLesson(slug, model) {
  const i = LESSONS.findIndex((l) => l.slug === slug);
  if (i < 0) return null;
  const lesson = LESSONS[i];
  const next = LESSONS[i + 1];
  const prev = LESSONS[i - 1];
  const el = h('article', { class: 'lesson' },
    h('p', { class: 'back' }, h('a', { href: '#discover/learn' }, 'All lessons')),
    h('h1', { tabindex: '-1' }, lesson.title),
    slug === 'evidence-labels' ? null : h('p', { class: 'provenance' }, basisBadge('estimate'), ' Written from general perfumery knowledge. It is not cited line by line.'),
    lesson.body(model),
    h('nav', { class: 'pager', 'aria-label': 'More lessons' },
      prev ? h('a', { class: 'btn', href: `#discover/learn/${prev.slug}` }, `Previous: ${prev.title}`) : h('span'),
      next ? h('a', { class: 'btn', href: `#discover/learn/${next.slug}` }, `Next: ${next.title}`) : null));
  return { el, title: lesson.title };
}
