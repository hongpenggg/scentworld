// Ingredient origins: an index of notes and a stepped tour for each.
import { getNoteFamily, familyColors, noteId } from '../library.js';
import { basisBadge, sourceList } from '../evidence.js';
import { el, addButton } from './ui.js';

const ROLES = {
  grown: 'Grown here', gathered: 'Gathered here', extracted: 'Extracted here',
  traded: 'Traded here', invented: 'Invented here', made: 'Made here',
};

export function originIndex(origins) {
  const node = el('article', {},
    el('h2', { tabindex: '-1', text: 'Ingredient origins' }),
    el('p', { text: 'Follow a note back to where it is grown, gathered or made. These are the notes that appear most often in our fragrance catalogue.' }),
    el('ol', { class: 'at-origin-list' }, [...origins].sort((a, b) => a.rank - b.rank).map((o) => {
      const dot = el('i', { 'aria-hidden': 'true' });
      dot.style.background = familyColors[getNoteFamily(o.note)];
      return el('li', {}, el('a', { href: `#explore/origin/${noteId(o.note)}` }, dot,
        el('span', { class: 'at-origin-name', text: o.note }),
        el('span', { class: 'at-small', text: `in ${o.catalogueCount} fragrances` })));
    })));
  return { node, title: 'Ingredient origins', update() {} };
}

export function originTour(ctx, origin, step) {
  const stops = origin.stops;
  const progress = el('p', { class: 'at-step', role: 'status' });
  const stop = el('div', { class: 'at-stop' });
  const previous = el('button', { type: 'button', class: 'btn', text: 'Previous', onclick: () => go(step - 1) });
  const next = el('button', { type: 'button', class: 'btn-primary', text: 'Next stop', onclick: () => go(step + 1) });
  const node = el('article', {},
    el('p', {}, el('a', { href: '#explore/origin', text: 'All ingredient origins' })),
    el('h2', { tabindex: '-1', text: origin.note }),
    el('p', { class: 'at-story', text: origin.intro }),
    el('div', { class: 'at-actions' }, addButton(origin.note),
      el('a', { class: 'btn', href: `#discover/note/${noteId(origin.note)}`, text: 'Read the note profile' })),
    el('div', { class: 'at-tour' }, el('div', { class: 'at-tour-bar' }, previous, progress, next), stop));

  function go(to) {
    step = Math.max(0, Math.min(stops.length - 1, to));
    const s = stops[step];
    progress.textContent = `Stop ${step + 1} of ${stops.length}`;
    previous.disabled = step === 0;
    next.disabled = step === stops.length - 1;
    stop.replaceChildren(
      el('h3', { text: `${s.place}, ${s.country}` }),
      el('p', { class: 'at-role', text: ROLES[s.role] || s.role }),
      el('p', { text: s.text }),
      el('p', {}, basisBadge(s.src?.length ? 'sourced' : s.basis)),
      sourceList(s.src, ctx.sources));
    ctx.showStop(stops, step);
  }

  return { node, title: `Where ${origin.note} comes from`, update() {}, start: () => go(step) };
}
