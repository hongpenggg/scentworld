// Boots the app and routes between the three sections.

import { initComposer, syncUrl } from './composer.js';
import { initPanel } from './rd-panel.js';

const SECTIONS = ['explore', 'compose', 'discover'];
const TITLES = { explore: 'Explore the scent atlas', compose: 'Compose a memory', discover: 'Discover notes' };
const LOADERS = { explore: () => import('./atlas/index.js'), discover: () => import('./discover.js') };

const nodes = Object.fromEntries(SECTIONS.map((s) => [s, document.getElementById(`section-${s}`)]));
const loaded = {}; // section -> promise of its mounted module
let current = null;
let serial = 0;

function parseRoute() {
  const [section, ...parts] = location.hash.replace(/^#\/?/, '').split('/').map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  }).filter(Boolean);
  if (SECTIONS.includes(section)) return { section, parts };
  if (!section && new URLSearchParams(location.search).has('formula')) return { section: 'compose', parts: [] };
  return { section: 'explore', parts: [] };
}

function failure(section, error) {
  console.warn(`Could not load ${section}:`, error);
  const box = document.createElement('div');
  box.className = 'section-message';
  const title = document.createElement('h1');
  title.textContent = section === 'explore' ? 'The atlas did not load' : 'The note library did not load';
  const text = document.createElement('p');
  text.textContent = 'Check your connection and reload the page. You can still compose a fragrance.';
  const link = document.createElement('a');
  link.href = '#compose';
  link.className = 'btn';
  link.textContent = 'Go to Compose';
  box.append(title, text, link);
  nodes[section].replaceChildren(box);
}

function load(section) {
  if (!loaded[section]) {
    loaded[section] = LOADERS[section]().then(async (module) => {
      await module.mount(nodes[section]);
      return module;
    });
  }
  return loaded[section];
}

async function render() {
  const { section, parts } = parseRoute();
  const mine = ++serial;
  const previous = current;
  current = section;
  SECTIONS.forEach((s) => (nodes[s].hidden = s !== section));
  document.querySelectorAll('.site-nav a').forEach((a) => {
    if (a.hash === `#${section}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  document.title = `${TITLES[section]} | ScentWorld`;
  if (previous && previous !== section) {
    window.scrollTo(0, 0);
    if (previous !== 'compose') loaded[previous]?.then((m) => m.unmount()).catch(() => {});
  }
  if (section === 'compose') return initPanel(initComposer(nodes.compose) || nodes.compose.querySelector('.rd-host'));
  try {
    const module = await load(section);
    if (mine === serial) await module.route(parts);
  } catch (error) {
    loaded[section] = null;
    failure(section, error);
  }
}

/* music: off until asked for; the file is not fetched before that */
const audio = document.getElementById('bg-music');
const musicButton = document.getElementById('music-toggle');
musicButton.addEventListener('click', async () => {
  if (!audio.paused) {
    audio.pause();
  } else {
    audio.volume = 0.5;
    try {
      await audio.play();
    } catch {
      /* the pressed state below stays off */
    }
  }
  musicButton.setAttribute('aria-pressed', String(!audio.paused));
});

// "#main" is not a route, so the skip link moves focus itself.
document.querySelector('.skip-link').addEventListener('click', (event) => {
  event.preventDefault();
  document.getElementById('main').focus();
});

// History entries can differ in ?formula= as well as the hash, and then Back fires only popstate.
// An ordinary hash link fires both events, so the second one is skipped.
let renderedHref = null;
function onNavigate() {
  syncUrl(); // an older entry may carry an older formula, or none
  if (location.href === renderedHref) return;
  renderedHref = location.href;
  render();
}
window.addEventListener('popstate', onNavigate);
window.addEventListener('hashchange', onNavigate);
onNavigate();
