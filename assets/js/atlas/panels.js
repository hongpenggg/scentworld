// The place panel and the comparison view.
import { getNoteFamily, familyColors } from '../library.js';
import { basisBadge, sourceList } from '../evidence.js';
import { navigate, toast } from '../store.js';
import { el, meter, curve, addButton, addToFormula, combobox, clock } from './ui.js';
import { glyphIcon, layerById } from './glyphs.js';
import { strengthAt } from './time.js';
import { comparePlaces } from './compare.js';
import { search } from './model.js';

export function placeView(ctx, place) {
  const smells = place.smells.map((smell) => {
    const strength = meter();
    const line = curve(smell.day);
    const node = el('li', { class: 'at-smell' },
      el('div', { class: 'at-smell-head' }, el('h3', { text: smell.label }), strength),
      line,
      el('div', { class: 'at-smell-foot' },
        el('span', { class: 'at-smell-note' },
          basisBadge(smell.basis),
          el('span', { text: smell.note ? `In the library as ${smell.note}` : 'No library note fits this one' })),
        smell.note ? addButton(smell.note) : null));
    if (smell.note) node.style.setProperty('--family', familyColors[getNoteFamily(smell.note)]);
    return { node, smell, strength, line };
  });
  const notes = [...new Set(place.smells.map((s) => s.note).filter(Boolean))];
  const sources = [...new Set([...place.sources, ...place.smells.flatMap((s) => s.sources)])];
  const nearby = (ctx.model.cities.get(`${place.city}|${place.iso2}`) || []).filter((p) => p.id !== place.id);
  const where = [place.city, place.region !== place.city ? place.region : null, place.country].filter(Boolean).join(', ');

  const node = el('article', {},
    el('h2', { tabindex: '-1', text: place.name }),
    el('p', { class: 'at-where', text: where }),
    el('p', { class: 'at-layers' }, place.layers.map((l) => el('span', {}, glyphIcon(l, 12), layerById.get(l).label))),
    el('p', { class: 'at-story', text: place.story }),
    el('p', {}, basisBadge(place.sources.length ? 'sourced' : 'editorial'), place.season ? el('span', { class: 'at-season', text: ` Season: ${place.season}` }) : null),
    el('div', { class: 'at-actions' },
      notes.length ? el('button', {
        type: 'button', class: 'btn-primary', text: 'Compose this place',
        onclick: () => {
          const added = notes.filter(addToFormula).length;
          navigate('#compose');
          toast(added
            ? `Added ${added} ${added === 1 ? 'note' : 'notes'} from ${place.name} to your formula.`
            : `Your formula already has the notes from ${place.name}.`);
        },
      }) : null,
      el('a', { class: 'btn', href: `#explore/compare/${place.id}`, text: 'Compare with another place' })),
    el('ul', { class: 'at-smells' }, smells.map((s) => s.node)),
    el('p', { class: 'at-small', text: 'Strength through the day is a modelled estimate, not a measurement. The pin is approximate.' }),
    nearby.length ? el('section', {},
      el('h3', { text: `Also in ${place.city}` }),
      el('ul', { class: 'at-nearby' }, nearby.map((p) => el('li', {},
        el('a', { href: `#explore/place/${p.id}` }, glyphIcon(p.layers[0], 11), el('span', { text: p.name })))))) : null,
    el('section', {}, el('h3', { text: 'Sources' }), sourceList(sources, ctx.sources)));

  return {
    node,
    title: place.name,
    update() {
      const hour = ctx.hour();
      for (const s of smells) {
        s.strength.set(strengthAt(s.smell.day, hour));
        s.line.set(hour);
      }
    },
  };
}

export function compareView(ctx, a, b) {
  const picker = (label, current, other, side) => combobox({
    label,
    placeholder: side === 'a' ? 'Choose the first place' : 'Choose the second place',
    initial: current?.name || '',
    search: (q) => search(ctx.model, q, { placesOnly: true }),
    choose: (id) => {
      const first = side === 'a' ? id : a?.id;
      const second = side === 'b' ? id : other?.id;
      navigate(`#explore/compare/${[first, second].filter(Boolean).join('/')}`);
    },
  });
  const node = el('article', {},
    el('h2', { tabindex: '-1', text: 'Compare two places' }),
    el('div', { class: 'at-pickers' },
      el('div', {}, el('p', { class: 'at-side at-side-a', text: 'First place' }), picker('First place', a, b, 'a')),
      el('div', {}, el('p', { class: 'at-side at-side-b', text: 'Second place' }), picker('Second place', b, a, 'b'))));
  if (!a || !b) {
    node.append(el('p', { text: 'Pick two places to see which smells they share at the same hour of the day, each by its own clock.' }));
    return { node, title: 'Compare two places', update() {} };
  }
  const result = el('div');
  node.append(result);
  let shownHour = null;

  function render(hour) {
    const data = comparePlaces(a, b, getNoteFamily, hour);
    const strength = (smell, name) => `${name}: ${['not now', 'faint', 'clear', 'strong'][Math.round(strengthAt(smell.day, hour))]}`;
    const group = (title, list, describe, empty) => el('section', {},
      el('h3', { text: title }),
      list.length ? el('ul', { class: 'at-set' }, list.map((entry) => el('li', {},
        el('span', { class: 'at-set-name', text: entry.note || entry.label }),
        el('span', { class: 'at-small', text: describe(entry) }))))
        : el('p', { class: 'at-small', text: empty }));
    const max = Math.max(1, ...data.families.flatMap((f) => [f.a, f.b]));
    const bar = (value, side) => {
      const fill = el('i', { class: `at-bar-${side}` });
      fill.style.width = `${(value / max) * 100}%`;
      return el('span', { class: `at-bar at-bar-side-${side}` }, fill, el('span', { text: value.toFixed(1) }));
    };
    result.replaceChildren(
      el('p', { class: 'at-small', text: `At ${clock(hour)} local time in both places. Strengths are modelled estimates.` }),
      group('Shared', data.shared, (e) => `${strength(e.a, a.name)}. ${strength(e.b, b.name)}.`, 'No smell in common.'),
      group(`Only in ${a.name}`, data.onlyA, (e) => strength(e.a, 'Now'), 'Nothing unique.'),
      group(`Only in ${b.name}`, data.onlyB, (e) => strength(e.b, 'Now'), 'Nothing unique.'),
      el('section', {},
        el('h3', { text: 'Balance of note families' }),
        el('p', { class: 'at-small', text: `Total strength at this hour. ${a.name} is the solid bar on the left, ${b.name} the striped bar on the right.` }),
        el('table', { class: 'at-balance' },
          el('thead', { class: 'visually-hidden' }, el('tr', {},
            el('th', { scope: 'col', text: 'Family' }), el('th', { scope: 'col', text: a.name }), el('th', { scope: 'col', text: b.name }))),
          el('tbody', {}, data.families.map((f) => el('tr', {},
            el('th', { scope: 'row', text: f.family }), el('td', {}, bar(f.a, 'a')), el('td', {}, bar(f.b, 'b'))))))));
  }

  return {
    node,
    title: `${a.name} compared with ${b.name}`,
    update() {
      const hour = Math.round(ctx.hour() * 4) / 4;
      if (hour !== shownHour) {
        shownHour = hour;
        render(hour);
      }
    },
  };
}
