# ScentWorld

Explore how the world smells, then compose with it.

**[Open ScentWorld](https://scentworld.vercel.app)**

ScentWorld is one app with three sections:

| Section | What you do there |
|---|---|
| **Explore** | Turn a 3D globe of places and their smells. Filter by five scent layers, move the time of day, compare two places, follow an ingredient from field to bottle, and save scent postcards. |
| **Compose** | Build a perfume as a top, heart and base pyramid. ScentWorld writes the memory it evokes, and the AI can write another or critique the blend. The R&D panel adds performance, safety pointers, pairs, similar perfumes and cost. |
| **Discover** | Read a profile for every note in the library: family, natural or synthetic, botanical source, extraction, character, volatility, origins and sources. There are short lessons on perfumery too. |

Any place or note can go straight into your formula, and a formula can be shared as a link.

## How far to trust it

Every claim says what it rests on, and the interface shows it.

| Label | Meaning |
|---|---|
| Documented | A cited source describes this smell at this place. |
| Inferred | A cited source shows the thing that smells is there, but does not describe the smell. |
| Editorial | Our own reasoning. No source. |
| Measured | A figure from a cited source, or a count of data held in the app. |
| Sourced | A statement taken from a cited source. |
| Estimate | General perfumery knowledge, or a rough model. No source. |

Known limits:

- Most smells are inferred or editorial. Few places have a published description of how they smell.
- Some sources were seen only as search results. Those are marked in the app.
- Pins are approximate.
- IFRA information comes from the titles in the public standards library. The app says whether a Standard exists, never a percentage limit. Allergen lists are partial.
- Smell strength by time of day, longevity, sillage and cost are models, not measurements.
- **This is not a safety or compliance tool.** Use supplier documents and the IFRA Standards for a real product.

[docs/DATA.md](docs/DATA.md) explains how cities were chosen and how to add or correct a record.

## Run it locally

You need Node 22 or newer.

```bash
npm ci
npm run dev
```

There is no build step. The site is static files plus one serverless function, and `npm run dev` serves them with the same security headers as production. The AI buttons need Vercel: use `vercel dev`, or a deployment.

| Command | What it does |
|---|---|
| `npm run lint` | ESLint |
| `npm test` | Unit tests |
| `npm run test:e2e` | Browser and accessibility tests (Playwright, axe) |
| `npm run data` | Validate `data/src` and regenerate `data/*.json` |
| `npm run data:check` | Fail if the generated data is stale |
| `npm run budget` | Check download sizes |
| `npm run check:links` | Check source links (needs network, runs monthly) |

## AI setup

Set `OPENROUTER_API_KEY` in the Vercel project's environment variables. The key stays on the server: `api/openrouter.ts` accepts only the two composer tasks and builds the prompt itself.

There is no rate limit on that function, so set a spending limit on the OpenRouter key. On hosts without the function, such as GitHub Pages, the AI buttons say they are unavailable and everything else works.

Never put the key in a GitHub Actions secret that is written into a page. Earlier versions did this, which made the key public.

## Structure

```
index.html            app shell
assets/js/            composer, R&D panel, AI client, shared modules
assets/js/atlas/      globe, layers, time, comparison, tours, postcards
assets/js/discover/   note index, profiles, lessons
assets/css/           one stylesheet per section
api/openrouter.ts     Vercel function for the AI features
data/src/             hand-edited data; edit here
data/*.json           generated; do not edit
docs/                 spec and data guide
scripts/              data build, local server, budgets, vendoring
tests/                unit and browser tests
```

The app uses plain ES modules. Three.js is bundled down to the parts the globe needs and served from this repository, so the page loads nothing from other hosts.

## Contributing

Corrections to the data are the most useful contribution, especially a source for something marked Editorial or Estimate. Open a pull request: CI runs the linter, data validation, unit tests, size budgets and browser tests.

## Credits

- Music: Janáček's *Sonata 1.X.1905*, performed by Charlie Albright (Free Music Archive)
- Map shapes: Natural Earth, through world-atlas
- Third-party licences: [assets/vendor/LICENSES.txt](assets/vendor/LICENSES.txt)
- Data sources are cited on each place, note and origin

## Licence

MIT. See [LICENSE](LICENSE).
