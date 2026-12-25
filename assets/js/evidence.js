// How the app shows where a claim comes from. Used by every section.

const BASES = {
  documented: ['Documented', 'A cited source describes this.'],
  inferred: ['Inferred', 'A cited source shows the thing that smells is there. It does not describe the smell.'],
  editorial: ['Editorial', 'Our own reasoning. No source.'],
  measured: ['Measured', 'A number or composition from a cited source, or a count of data held in this app.'],
  sourced: ['Sourced', 'A statement taken from a cited source.'],
  estimate: ['Estimate', 'General perfumery knowledge or a rough model. No source.']
};

let serial = 0;
let scrollWatched = false;

// The explanation is fixed to the screen, so close it when the page moves under it.
function watchScroll() {
  if (scrollWatched) return;
  scrollWatched = true;
  window.addEventListener('scroll', () => document.querySelectorAll('.basis.is-open').forEach((b) => b.classList.remove('is-open')), { passive: true, capture: true });
}

function place(badge, tip) {
  // Fixed positioning keeps the explanation inside the screen on narrow phones.
  const r = badge.getBoundingClientRect();
  const width = Math.min(256, window.innerWidth - 16);
  tip.style.width = `${width}px`;
  tip.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - width - 8))}px`;
  const below = r.bottom + 6;
  tip.style.top = `${below}px`;
  if (below + tip.offsetHeight > window.innerHeight - 8) {
    tip.style.top = `${Math.max(8, r.top - tip.offsetHeight - 6)}px`;
  }
}

/** A small focusable label. The explanation shows on hover, focus or tap, and is read by screen readers. */
export function basisBadge(basis) {
  const known = Object.hasOwn(BASES, basis);
  const [label, explanation] = known ? BASES[basis] : ['Basis not stated', 'We have not recorded where this comes from.'];
  const badge = document.createElement('span');
  badge.className = `basis basis-${known ? basis : 'unknown'}`;
  badge.tabIndex = 0;
  const text = document.createElement('span');
  text.textContent = label;
  const tip = document.createElement('span');
  tip.className = 'basis-tip';
  tip.id = `basis-tip-${++serial}`;
  tip.setAttribute('role', 'tooltip');
  tip.textContent = explanation;
  badge.setAttribute('aria-describedby', tip.id);
  badge.append(text, tip);
  const show = () => {
    watchScroll();
    badge.classList.add('is-open');
    place(badge, tip);
  };
  const hide = () => badge.classList.remove('is-open');
  badge.addEventListener('mouseenter', show);
  badge.addEventListener('focus', show);
  badge.addEventListener('mouseleave', hide);
  badge.addEventListener('blur', hide);
  badge.addEventListener('click', (event) => {
    event.stopPropagation();
    badge.focus();
    show();
  });
  badge.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hide();
  });
  return badge;
}

/**
 * A list of source links for the given ids. `sources` is the object from loadSources().
 * Returns a <ul>, or a <p> when there is nothing to list.
 */
export function sourceList(ids, sources) {
  if (!ids || !ids.length) {
    const none = document.createElement('p');
    none.className = 'sources-none';
    none.textContent = 'No source cited.';
    return none;
  }
  const list = document.createElement('ul');
  list.className = 'sources';
  for (const id of ids) {
    const item = document.createElement('li');
    const source = sources && sources[id];
    if (!source) {
      item.textContent = `Source "${id}" is not in our source list.`;
      list.append(item);
      continue;
    }
    const title = source.title || id;
    if (typeof source.url === 'string' && source.url.startsWith('https://')) {
      const link = document.createElement('a');
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = title;
      item.append(link);
    } else {
      item.append(title);
    }
    const detail = [source.publisher, source.year].filter(Boolean).join(', ');
    if (detail) item.append(` (${detail})`);
    if (source.verified === 'search') {
      const caveat = document.createElement('span');
      caveat.className = 'sources-caveat';
      caveat.textContent = ' Seen only as a search result; we have not read the page.';
      item.append('.', caveat);
    }
    list.append(item);
  }
  return list;
}
