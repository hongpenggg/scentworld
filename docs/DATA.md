# Adding or correcting data

Record shapes and the meaning of each basis are in [ATLAS_SPEC.md](ATLAS_SPEC.md). This page is the how-to.

## The loop

1. Edit files under `data/src/`. Never edit `data/*.json`: it is generated.
2. `npm run data` validates everything and rewrites `data/*.json` and `data/coverage.json`. Every problem is listed with its file and id, and nothing is written until all errors are fixed.
3. Commit `data/src/` and `data/` together. CI runs `npm run data:check`, which fails when they disagree.

First time only: `npm ci`. To try the validator on another folder: `node scripts/build-data.mjs --src <dir> --out <dir>`.

## Where things live

| What | File | Shape |
|---|---|---|
| Sources | `data/src/sources/*.json` | object keyed by source id |
| Places | `data/src/places/*.json` | array |
| Note profiles | `data/src/notes/*.json` | array, one per library note |
| Origin routes | `data/src/origins.json` | array |
| Postcards | `data/src/postcards.json` | array |

File names inside the folders are free; all of them are merged.

## Sources first

Add the source before the claim that cites it. The id is `<publisher>-<topic>` in lowercase kebab.

```json
"example-spice-market": {
  "title": "The title as the page shows it",
  "publisher": "Who published it",
  "url": "https://...",
  "kind": "travel",
  "year": 2024,
  "verified": "page"
}
```

Use `"verified": "page"` only if you read the page. Use `"search"` if you only saw a search result. Never write a URL from memory. `year` is optional.

## Choosing a basis

| Claim | Basis | Sources |
|---|---|---|
| A source describes this smell at this place | `documented` | at least one |
| A source shows the thing that smells is there | `inferred` | at least one |
| Our own reasoning about a place | `editorial` | none |
| A number or composition in a note profile | `measured` | at least one |
| A cited statement in a note profile | `sourced` | at least one |
| General perfumery knowledge | `estimate` | none |

If you cannot source it and it is not reasonable to estimate it, leave the field out. The app says "Not yet sourced".

## Safety fields

- `ifra.status` `not-checked` is the honest default. `none-found` means you searched a named source and found nothing, and that source goes in `src`. It does not mean safe.
- `prohibited`, `restricted` and `specification` are for a Standard that names the material itself. Use `constituent` when the Standard covers a substance inside it (geraniol in geranium oil), and `listed` when a Standard exists but the IFRA index leaves its type blank (oakmoss).
- `allergens.status` `checked` needs a source. A `not-checked` entry lists no names.

## Places

- `tz` is an IANA zone. It must match the coordinates (the check compares January and July offsets). A real exception goes in `TZ_EXCEPTIONS` in `scripts/build-data.mjs`, with the reason.
- `iso2` must be the country the point falls in. Coasts get 60 km of slack and borders 20 km. Territories without their own shape are reported as not verified.
- `day` is four strengths from 0 to 3: dawn, midday, dusk, night.
- Give 3 to 6 smells and a story under 320 characters that no other place uses.
- Describe trades, food, plants, weather and materials. Words such as "exotic", "primitive", "slum" or "stench" are rejected so that the sentence gets another look.

## Origin routes

`catalogueCount` is the number of fragrances in `assets/js/library.js` that list the note. Ranks follow that count, and no more frequent note may be left out. Adding a fragrance to the catalogue can therefore make this check fail: update the counts and ranks.

## Reading the warnings

Warnings do not block: unused sources, places very close together, stories that are nearly the same, countries that could not be verified, and place counts that fall short of the plan for each tier.

## Checking links

`npm run check:links` requests every source URL and lists the ones that fail. GitHub runs it monthly and writes the result to the job summary. Many sites refuse automated requests, so open the link before changing anything.
