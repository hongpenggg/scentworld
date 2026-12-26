# ScentWorld Atlas: specification

One app, three sections, no build step on the host. This file is the contract between data, UI and tests.

| Section | Route | Purpose |
|---|---|---|
| Explore | `#explore`, `#explore/place/<id>`, `#explore/compare/<a>/<b>`, `#explore/origin/<noteId>`, `#explore/postcards/<id>` | The Atlas |
| Compose | `#compose` | The fragrance composer, with the former ScentWorld AI tools built in |
| Discover | `#discover`, `#discover/note/<id>` | Note encyclopaedia and perfumery education |

Routing rules
- `?formula=...` with no hash opens Compose and restores the formula. Shared links from before Atlas must keep working, including links to `/gemini.html?formula=` and `/scentworldai/?formula=`, which redirect and keep the query string.
- No query and no hash opens Explore.
- Switching section never loses the formula.

## Principles

1. **Never present a guess as a fact.** Every claim carries a basis, and the interface shows it.
2. **Missing beats invented.** An unknown field says "Not yet sourced". A coverage meter says how much was checked. "No warning" is never shown as "safe".
3. **Respectful places.** Describe trades, food, plants, weather and materials. No stereotype, poverty or hygiene tropes.

## Data

Authoring files live in `data/src/**`. `npm run data` validates and merges them to `data/*.json`, which the browser fetches. Never edit the merged files by hand.

### Sources: `data/src/sources/*.json`, an object keyed by source id
```ts
interface Source {
  title: string; publisher: string; url: string;      // https only
  kind: 'official'|'scholarly'|'reference'|'journalism'|'travel'|'trade'|'brand'|'dataset';
  year?: number;
  verified: 'page' | 'search';  // 'page': the page itself was read. 'search': only a search result was seen.
}
```
Ids: `<publisher>-<topic>`, lowercase kebab. Never cite a URL that was not seen in a tool result.

### Places: `data/src/places/*.json`, an array
```ts
type Layer = 'nature'|'food'|'ingredients'|'culture'|'urban';
interface Place {
  id: string;                 // kebab, e.g. "istanbul-spice-bazaar"
  name: string; city: string; region?: string; country: string; iso2: string;
  lat: number; lng: number; tz: string;
  tier: 1|2|3;                // 1: six per largest 40 cities. 2: two or three per next 100. 3: one each elsewhere
  layers: Layer[];            // 1 to 3
  smells: Smell[];            // 3 to 6
  story: string;              // 1 to 3 sentences, under 320 characters
  storyBasis: Basis;
  sources: string[];          // source ids. Empty only when storyBasis is 'editorial'
  season?: string;
}
interface Smell {
  label: string;              // "Roasted chestnuts"
  note: string | null;        // exact note name from the library, or null when nothing fits
  basis: Basis; sources: string[];
  day: [number,number,number,number]; // strength 0 to 3 at dawn, midday, dusk, night
}
type Basis = 'documented'|'inferred'|'editorial';
```
- `documented`: a cited source explicitly describes this smell at this place.
- `inferred`: a cited source shows the thing that smells is there (a fish market, a lavender field), not the smell.
- `editorial`: our own reasoning; no source.
- `day` is always a modelled estimate and is labelled so in the UI.

### Notes: `data/src/notes/*.json`, an array covering every library note
```ts
interface Note {
  id: string; name: string; family: string; aliases?: string[];
  material: 'natural'|'synthetic'|'both'|'accord';
  summary: string;                         // under 200 characters
  fields: {
    botanical?: Field; extraction?: Field; character: Field;
    volatility: Field & { layer: 'top'|'heart'|'base' };
    molecules?: Field; origins?: Field; sustainability?: Field;
  };
  safety: {
    ifra: { status: 'prohibited'|'restricted'|'constituent'|'listed'|'specification'|'none-found'|'not-checked'; detail: string; src: string[] };
    allergens: { status: 'checked'|'not-checked'; names: string[]; src: string[] }; // EU-declarable allergens the material can contain
  };
}
interface Field { value: string | string[]; basis: 'measured'|'sourced'|'estimate'; src: string[] }
```
- `measured`: a number or composition with a cited source. `sourced`: a cited statement. `estimate`: general perfumery knowledge, uncited, `src: []`.
- `none-found` means a named source was searched and nothing was found. It needs a `src`.

Famous uses come from the fragrance catalogue at runtime and are labelled "listed in our catalogue; pyramids are marketing descriptions, not formulas".

### Origins: `data/src/origins.json`, 30 notes ranked by frequency in the catalogue
```ts
interface Origin { note: string; rank: number; catalogueCount: number; intro: string;
  stops: { place: string; country: string; lat: number; lng: number;
    role: 'grown'|'gathered'|'extracted'|'traded'|'invented'|'made'; text: string; basis: Basis; src: string[] }[] } // 2 to 5
```

### Postcards: `data/src/postcards.json`, 15 cities
```ts
interface Postcard { id: string; city: string; country: string; placeId: string; title: string; text: string; notes: string[]; basis: Basis; src: string[] }
```

## Time of day
The slider runs 0 to 24 in the place's **local** time. Strength is interpolated between the four `day` anchors (dawn 6, midday 12, dusk 18, night 24, wrapping). The globe's sun moves to match that instant, so the lit side of the Earth is true for the chosen place and hour.

## Comparison
Two places at the same local hour: shared notes, notes only in each, family balance. Plain set logic on `note`, or `label` when `note` is null. No AI.

## R&D panel
- Each readout says Measured, Sourced or Estimate.
- IFRA and allergens show coverage: "Checked for 7 of 9 notes", and list the unchecked ones.
- Suggestions carry a confidence level and the reason for it.
- Cost, longevity, sillage, fixation and wearer profile are estimates and say so. No gender prediction dressed as data: state it as a marketing convention.

## Design
The subject is raw perfume materials, whose colours are real: azulene blue in chamomile, orange-red rose absolute, green oakmoss.

| Token | Hex | Use |
|---|---|---|
| `--night` | `#10233A` | Atlas space, a blue taken from chamomile's azulene |
| `--ink` | `#16283C` | Text on light |
| `--blotter` | `#F2F5F4` | Light ground, cool like blotter paper |
| `--card` | `#FFFFFF` | Raised surfaces |
| `--amber` | `#A9560F` | The one action colour on light: amber apothecary glass. On dark `#F0A24B` |
| `--mist` | `#A9BCCB` | Secondary text on dark |

Layer colours on the dark globe, distinguishable without hue through a glyph as well: nature `#8FCB8A`, food `#F0A24B`, ingredients `#F07C62`, culture `#C9A6F2`, urban `#8CC4EA`.

Type: **Young Serif** for names of places, notes and scenes; **Hanken Grotesk** for everything else. Self-hosted. Sentence case everywhere, no letterspaced capitals, no middle-dot metadata strings, no decorative arrows.

Signature: smells are **plumes**, not pins. Each place gives off a soft rising wisp whose height is its strength at the chosen hour. Move the slider and the city breathes. Everything around it stays quiet.

Motion: one opening move (the Earth turns to face the visitor's time zone). Everything else answers an action. `prefers-reduced-motion` stops spin, flight and plume movement.

Accessibility: WCAG AA contrast; every place reachable from a searchable list, which is also the fallback without WebGL; visible focus; no zoom lock.

## Constraints
- Static files served from the repo root on Vercel (use relative URLs, so copies on other hosts work too). No npm script called `build` and no folder called `public`: Vercel would change how it serves the site.
- CSP: scripts from `'self'` only. No inline scripts or inline handlers, no CDN.
- The first view of Compose must not download three.js, and music never downloads until asked for.
- All data-derived text goes in with `textContent`.

## Module contract
Plain ES modules, no framework.

| File | Owner | Exports |
|---|---|---|
| `assets/js/app.js` | shell | boots, routes, lazy-imports sections |
| `assets/js/store.js` | shell | `loadPlaces() loadNotes() loadOrigins() loadPostcards() loadSources()` (cached promises), `navigate(hash)`, `toast(msg)` |
| `assets/js/library.js` | shell | `families`, `familyColors` (hex), `CATALOG`, `getNoteFamily(name)`, `noteId(name)` |
| `assets/js/composer.js` | shell | `initComposer(root)`, `addNote(layer, name)`, `getMix()`, `setMix()`, `suggestLayer(name)`, `onChange(fn)` |
| `assets/js/rd-panel.js` | shell | `initPanel(root)` |
| `assets/js/ai.js` | shell | `dream(mix) critique(mix)` |
| `assets/js/evidence.js` | shell | `basisBadge(basis) sourceList(ids, sources)`, shared by every section |
| `assets/js/atlas/index.js` | atlas | `mount(root)`, `route(parts)`, `unmount()` |
| `assets/js/atlas/time.js`, `compare.js` | atlas | pure functions, unit tested |
| `assets/js/discover.js` | discover | `mount(root)`, `route(parts)`, `unmount()` |
| `assets/css/base.css` | shell | tokens, type, header, buttons, evidence styles |
| `assets/css/{compose,atlas,discover}.css` | each section | |
