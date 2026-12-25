// Every place as text, grouped by country. Also the whole Atlas when WebGL is unavailable.
import { el, fold, meter } from './ui.js';
import { glyphIcon, layerById } from './glyphs.js';
import { strongest } from './model.js';

export function createList(model) {
  const filter = el('input', { type: 'search', id: 'at-list-filter', placeholder: 'Filter by place, city, country or smell' });
  const count = el('p', { class: 'at-list-count', role: 'status' });
  const message = el('p', { class: 'at-list-message', hidden: true });
  const body = el('div');
  const node = el('section', { class: 'at-list', hidden: true, 'aria-labelledby': 'at-list-title' },
    el('h2', { id: 'at-list-title', tabindex: '-1', text: 'All places' }), message,
    el('label', { for: 'at-list-filter', class: 'visually-hidden', text: 'Filter the list' }), filter, count, body);

  const rows = [];
  const groups = [...model.countries].sort(([a], [b]) => a.localeCompare(b)).map(([country, places]) => {
    const items = [...places].sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name)).map((place) => {
      const strength = meter();
      const smell = el('span', { class: 'at-row-smell' });
      const item = el('li', {}, el('a', { href: `#explore/place/${place.id}` },
        el('span', { class: 'at-row-glyphs' }, place.layers.map((l) => glyphIcon(l, 11))),
        el('span', { class: 'at-row-main' },
          el('span', { class: 'at-row-name', text: place.name }),
          el('span', { class: 'at-row-city', text: place.city }),
          el('span', { class: 'visually-hidden', text: `. ${place.layers.map((l) => layerById.get(l).label).join(', ')}. ` })),
        el('span', { class: 'at-row-now' }, smell, strength)));
      rows.push({
        place, item, smell, strength,
        text: fold([place.name, place.city, country, ...place.smells.flatMap((s) => [s.label, s.note || ''])].join(' ')),
      });
      return item;
    });
    const group = el('div', { class: 'at-country' }, el('h3', { text: country }), el('ul', {}, items));
    body.append(group);
    return { group, items };
  });

  let enabled = new Set(layerById.keys());
  function apply() {
    const q = fold(filter.value.trim());
    let n = 0;
    for (const row of rows) {
      const show = row.place.layers.some((l) => enabled.has(l)) && (!q || row.text.includes(q));
      row.item.hidden = !show;
      if (show) n++;
    }
    for (const { group, items } of groups) group.hidden = items.every((i) => i.hidden);
    count.textContent = n ? `${n} ${n === 1 ? 'place' : 'places'}` : 'No places match. Clear the filter or turn on more layers.';
  }
  filter.addEventListener('input', apply);

  return {
    node,
    setLayers(next) {
      enabled = next;
      apply();
    },
    setFilter(text) {
      filter.value = text;
      apply();
    },
    say(text) {
      message.textContent = text;
      message.hidden = !text;
    },
    update(instant) {
      if (node.hidden) return;
      for (const row of rows) {
        const best = strongest(row.place, model.hourAt(row.place, instant));
        row.smell.textContent = best.smell.label;
        row.strength.set(best.value);
      }
    },
  };
}
