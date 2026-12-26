// Small DOM helpers shared by the Atlas views. All data goes in as text, never as markup.
import { addNote, suggestLayer, getMix, onChange } from '../composer.js';
import { toast } from '../store.js';
import { strengthAt } from './time.js';

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export function svg(tag, attrs = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

export const clock = (hour) => {
  const minutes = Math.round(hour * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

export const strengthWord = (s) => (s >= 2.25 ? 'Strong' : s >= 1.25 ? 'Clear' : s >= 0.4 ? 'Faint' : 'Not now');

/** Three segments plus a word, so strength never depends on colour. */
export function meter() {
  const word = el('span', { class: 'at-meter-word' });
  const bars = [0, 1, 2].map(() => el('i', {}, el('b')));
  const node = el('span', { class: 'at-meter' }, el('span', { class: 'at-meter-bars', 'aria-hidden': 'true' }, bars), word);
  node.set = (s) => {
    bars.forEach((bar, i) => { bar.firstChild.style.width = `${Math.max(0, Math.min(1, s - i)) * 100}%`; });
    word.textContent = strengthWord(s);
  };
  return node;
}

/** The day's curve from midnight to midnight, with a marker at the chosen hour. */
export function curve(day) {
  const x = (h) => (h / 24) * 120;
  const y = (s) => 26 - (s / 3) * 23;
  const points = Array.from({ length: 49 }, (_, i) => `${x(i / 2).toFixed(1)},${y(strengthAt(day, i / 2)).toFixed(1)}`);
  const node = svg('svg', { viewBox: '0 0 120 28', class: 'at-curve', 'aria-hidden': 'true', preserveAspectRatio: 'none' });
  const line = svg('line', { y1: 0, y2: 28, class: 'at-curve-now' });
  node.append(
    svg('path', { d: `M0,28 L${points.join(' L')} L120,28 Z`, class: 'at-curve-area' }),
    svg('polyline', { points: points.join(' '), class: 'at-curve-line' }),
    line,
  );
  node.set = (hour) => {
    line.setAttribute('x1', x(hour));
    line.setAttribute('x2', x(hour));
  };
  return node;
}

const inFormula = (name) => Object.values(getMix()).some((list) => list.includes(name));
const buttons = new Set();
let watching = false;
function refreshButtons() {
  for (const button of buttons) {
    if (!button.isConnected) {
      buttons.delete(button);
      continue;
    }
    const has = inFormula(button.dataset.note);
    button.disabled = has;
    button.textContent = has ? 'In your formula' : 'Add to formula';
  }
}

export function addToFormula(name) {
  const layer = suggestLayer(name);
  if (inFormula(name) || !addNote(layer, name)) return false;
  toast(`Added ${name} to the ${layer} notes.`);
  return true;
}

export function addButton(name) {
  if (!watching) {
    watching = true;
    onChange(refreshButtons);
  }
  const has = inFormula(name);
  const button = el('button', {
    type: 'button', class: 'btn at-add', 'data-note': name, disabled: has,
    'aria-describedby': undefined, text: has ? 'In your formula' : 'Add to formula',
    onclick: () => {
      addToFormula(name);
      refreshButtons();
    },
  });
  // Buttons are created before they are in the page, so only register them here.
  buttons.add(button);
  return button;
}

/**
 * A search box with a keyboard-operable result list.
 * search(query) returns [{title, detail, value}]; choose(value) is called on Enter or click.
 */
let comboSerial = 0;
export function combobox({ label, placeholder, search, choose, initial = '' }) {
  const id = `at-combo-${++comboSerial}`;
  const input = el('input', {
    type: 'search', id, role: 'combobox', autocomplete: 'off', spellcheck: 'false', placeholder,
    'aria-expanded': 'false', 'aria-controls': `${id}-list`, 'aria-autocomplete': 'list', value: initial,
  });
  const list = el('ul', { id: `${id}-list`, role: 'listbox', 'aria-label': label, class: 'at-results', hidden: true });
  const status = el('p', { class: 'visually-hidden', role: 'status' });
  let results = [];
  let active = -1;
  const close = () => {
    list.hidden = true;
    active = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  };
  const highlight = (i) => {
    active = i;
    [...list.children].forEach((item, n) => item.setAttribute('aria-selected', String(n === i)));
    if (i >= 0) {
      input.setAttribute('aria-activedescendant', `${id}-${i}`);
      list.children[i]?.scrollIntoView({ block: 'nearest' });
    }
  };
  const take = (result) => {
    close();
    input.value = result.keep === false ? '' : result.title;
    choose(result.value);
  };
  const open = () => {
    const query = input.value.trim();
    if (!query) return close();
    results = search(query);
    list.replaceChildren(...results.map((result, i) => el('li', {
      role: 'option', id: `${id}-${i}`, 'aria-selected': 'false',
      // pointerdown keeps focus in the input until the choice is made
      onpointerdown: (e) => e.preventDefault(),
      onclick: () => take(result),
    }, el('span', { class: 'at-result-title', text: result.title }), el('span', { class: 'at-result-detail', text: result.detail }))));
    if (!results.length) list.append(el('li', { class: 'at-result-none', text: 'Nothing matches. Try a city, a country or a smell.' }));
    status.textContent = results.length === 1 ? '1 result' : `${results.length} results`;
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    highlight(results.length ? 0 : -1);
  };
  input.addEventListener('input', open);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) return open();
      if (results.length) highlight((active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
    } else if (e.key === 'Enter' && !list.hidden && results[active]) {
      e.preventDefault();
      take(results[active]);
    } else if (e.key === 'Escape' && !list.hidden) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  });
  return el('div', { class: 'at-combo' }, el('label', { for: id, class: 'visually-hidden', text: label }), input, list, status);
}

export const fold = (text) => String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
