// Discover: the note encyclopaedia and short lessons in perfumery.
import { loadNotes, loadOrigins, loadPlaces, loadSources } from './store.js';
import { h } from './discover/dom.js';
import { buildIndex } from './discover/model.js';
import { createIndexView } from './discover/index-view.js';
import { renderProfile } from './discover/profile.js';
import { renderLessonList, renderLesson } from './discover/learn.js';

let root;
let body;
let tabs;
let ready;
let indexView;
let cleanup = null;
let current = null;       // the view on screen, e.g. "index" or "note/rose"
let indexScroll = 0;
let lastNote = null;
let token = 0;

function loadStyles() {
  const href = new URL('../css/discover.css', import.meta.url).href;
  if ([...document.styleSheets].some((s) => s.href === href)) return Promise.resolve();
  return new Promise((resolve) => {
    document.head.append(h('link', { rel: 'stylesheet', href, on: { load: resolve, error: resolve } }));
  });
}

export async function mount(el) {
  if (root === el) return;
  root = el;
  // Remember the place in the index. The router jumps to the top when leaving the section, so ignore that.
  window.addEventListener('scroll', () => {
    if (current === 'index' && !root.hidden && /^#discover\/?$/.test(location.hash)) indexScroll = window.scrollY;
  }, { passive: true });
  current = null;
  indexView = null;
  ready = null;
  tabs = {
    notes: h('a', { href: '#discover' }, 'Notes'),
    learn: h('a', { href: '#discover/learn' }, 'Lessons')
  };
  body = h('div', { class: 'disc-body' });
  root.replaceChildren(h('div', { class: 'disc' },
    h('nav', { class: 'disc-tabs', 'aria-label': 'Discover' }, tabs.notes, tabs.learn),
    body));
  await loadStyles();
}

function data() {
  if (!ready) {
    // Profiles are required. The other files only add links, so a failure there is not fatal.
    ready = Promise.all([
      loadNotes(),
      loadOrigins().catch(() => []),
      loadPlaces().catch(() => []),
      loadSources().catch(() => ({}))
    ]).then(([notes, origins, places, sources]) => ({ model: buildIndex(notes), origins, places, sources }));
    ready.catch(() => { ready = null; });
  }
  return ready;
}

function notFound(title, text, href, label) {
  return h('div', { class: 'empty' },
    h('h1', { tabindex: '-1' }, title),
    h('p', {}, text),
    h('a', { class: 'btn', href }, label));
}

function show(view, key, { focus, title }) {
  cleanup?.();
  cleanup = view.cleanup || null;
  body.replaceChildren(view.el || view);
  current = key;
  document.title = title ? `${title} | ScentWorld` : 'Discover notes | ScentWorld';
  const lessons = key.startsWith('learn');
  tabs.notes.removeAttribute('aria-current');
  tabs.learn.removeAttribute('aria-current');
  (lessons ? tabs.learn : tabs.notes).setAttribute('aria-current', 'page');
  if (focus) body.querySelector('h1')?.focus({ preventScroll: true });
}

export async function route(parts = []) {
  const mine = ++token;
  const [kind, id] = parts;
  if (!current) body.replaceChildren(h('p', { class: 'loading', role: 'status' }, 'Opening the note index'));

  let loaded;
  try {
    loaded = await data();
  } catch {
    if (mine !== token) return;
    current = null;
    body.replaceChildren(h('div', { class: 'empty' },
      h('h1', {}, 'The note index did not load'),
      h('p', {}, 'Check your connection, then try again. Your formula is not affected.'),
      h('button', { type: 'button', class: 'btn', on: { click: () => route(parts) } }, 'Try again')));
    return;
  }
  if (mine !== token) return;

  const { model } = loaded;
  const previous = current;
  const focus = previous !== null; // do not take focus on first arrival
  const top = () => window.scrollTo(0, 0);

  if (kind === 'note') {
    const note = model.byId.get(id);
    if (!note) {
      show(notFound('No note by that name', 'This link does not match any note in the index. It may have been renamed.', '#discover', 'Search all notes'), 'note/missing', { focus, title: 'Note not found' });
      return;
    }
    lastNote = note.id;
    show(renderProfile(model, note, loaded), `note/${note.id}`, { focus, title: note.name });
    top();
  } else if (kind === 'learn') {
    const view = id ? renderLesson(id, model) : renderLessonList();
    if (!view) {
      show(notFound('No lesson by that name', 'Pick one from the list of lessons.', '#discover/learn', 'See all lessons'), 'learn/missing', { focus, title: 'Lesson not found' });
      return;
    }
    show(view, `learn/${id || ''}`, { focus, title: view.title });
    top();
  } else {
    indexView ||= createIndexView(model);
    const family = kind === 'family' && indexView.showFamily(id);
    const heading = h('header', { class: 'index-head' },
      h('h1', { tabindex: '-1' }, 'Notes'),
      h('p', {}, 'What each material is, where it comes from and how much of that we can back up.'));
    const returning = !kind && previous?.startsWith('note/');
    show(h('div', {}, heading, indexView.el), 'index', { focus: focus && !returning });
    if (returning) {
      window.scrollTo(0, indexScroll);
      indexView.rowFor(lastNote)?.focus({ preventScroll: true });
    } else if (family || kind === 'family') top();
    else window.scrollTo(0, indexScroll);
  }
}

export function unmount() {
  token += 1;
  cleanup?.();
  cleanup = null;
}
