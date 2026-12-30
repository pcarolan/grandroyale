# Grand Royale Pizza

Website for Grand Royale Pizza (Todd Webb + Pat Carolan). Static site served by GitHub Pages at https://grandroyalepizza.com.

Project notes live in the bees wiki: `wiki/concepts/grand-royale-pizza.md` (epic bees-vo70).

## The wall

The landing page is a bathroom wall of photos and scraps (see `DESIGN.md`). Nothing is laid out by hand:
`index.html` scatters every photo and scrap from `photos/manifest.json` with a seeded random function, so the
wall is the same on every load and changes when photos are added. The sign-up card is the one fixed thing and
nothing is allowed to overlap it.

| Path | What |
|---|---|
| `index.html` | The page, its CSS and the scatter script. |
| `photos/*.jpg` | The photos, already photocopied. |
| `photos/manifest.json` | One entry per photo: file, alt, source_url, author, license, treatment, weight (1-10; 7+ also shows on phones), size, optional marker caption. |
| `photos/ATTRIBUTION.md` | Credits and licenses for every photo. |
| `lettering/` | Lettering as images: crowned wordmark, stamps, label-maker tape, marker scrawls, sticker. |
| `assets/` | The homepage card, which takes a number as an event request (the Sheet's `parties` tab): `config.js` (endpoint), `signup.js`, `phone.js`. |
| `cook/index.html`, `assets/lead.js` | The page for bar owners: a free pop up at their bar, and a sign-up that writes to the Sheet's `leads` tab (`backend/README.md`). Written by `node build.mjs` from `tools/pages.mjs` (`cookHTML`). |
| `survey/index.html`, `assets/survey.js` | Three questions for blog readers; answers go to the Sheet's `survey` tab. Reword or swap a question in `tools/survey.mjs` and run `node build.mjs`. `/survey/?src=blog` records where the link was. |
| `party/index.html`, `assets/party.js` | Ask us about a pizza party or event; inquiries go to the Sheet's `parties` tab. Yes or Maybe to the survey's party question goes straight there, and the MENU scrap on the wall links there too. Written from `tools/party.mjs`. |
| `credits.html`, `404.html` | Thank-you note with every photo's credit, and the not-found page; written by `node build.mjs` from `tools/pages.mjs`. |
| `scraps/` | The slice tip cut from Cecilia's sketch for 404.html by `node tools/scraps.mjs` (the wall itself shows each photo once); a stand-in until the scans in `TODO-scans.md` arrive. |

## The blog

The blog lives on the homepage (Pat, 2026-11-16: everything is one page): taped-up posts, newest first,
photo posts as photosets (rows of 1-3, at most 10 photos), text posts in big type, running down under the
sign-up card with the wall's photos behind them. `node build.mjs` writes the feed into `index.html`
(`<!-- feed -->`), each post's own page to `blog/<slug>.html`, and `blog/index.html` as a redirect to `/#blog`.

```
node tools/post-photo.mjs <image> <name>   # blog/photos/<name>.jpg: upright, max 1280px, metadata (GPS) stripped
# add a post at the top of blog/posts.json: slug, date, title, body [paragraphs], photos [{file, alt}], rows [per-row counts], tags
node build.mjs                             # writes blog/index.html and blog/<slug>.html
```

Text posts use `big` (the headline) and an optional red `stamp`. Any post can end on a red button: `"link": {"text": "three questions", "href": "/survey/?src=blog"}`. Don't name people in alt text unless they say so.

## Changing photos

```bash
node tools/photos.mjs     # fetch from Wikimedia Commons + license metadata, photocopy them, write manifest + ATTRIBUTION
node tools/lettering.mjs  # redraw lettering (marker captions come from the manifest's "caption")
node build.mjs            # inline photos/manifest.json into index.html, write credits.html + 404.html
npm test
```

Edit the `PHOTOS` list in `tools/photos.mjs` (Commons file title, treatment `xerox`/`red`/`color`, weight,
optional caption) and the alt text in `tools/alts.json`. Only public domain, CC0, CC BY and CC BY-SA images.
Originals are cached in `photos/src/` (gitignored). Needs ImageMagick 7 and `rsvg-convert`.
Ten 80s/90s Petoskey-area archive crops are ordinary wall photos too: `node tools/archive.mjs && node build.mjs` cuts the crops listed in `archive/pick.json` (crop ids from `archive/crops-*.jsonl`, with a weight 5-7) out of `~/Desktop/petoskey-80s-90s` into `photos/`, and replaces its own entries in `photos/manifest.json` + `ATTRIBUTION.md` (license `Archive scan: <original credit>`); unpicked crops are removed from `photos/`. All 123 crops are also cut into `~/Desktop/petoskey-80s-90s/crops/` (own manifest + credits), held for later: edit `pick.json` to swap. `tools/photos.mjs` keeps only `Own` entries when it rewrites the manifest, so rerun `tools/archive.mjs` after it. Env overrides: `ARCHIVE_SRC`/`ARCHIVE_CROPS`/`ARCHIVE_OUT`/`ARCHIVE_HELD`.

`build.mjs` exists because the page reads its manifest from an inline
`<script type="application/json" id="manifest">`, so it renders from `file://` (headless screenshots) as well as
over HTTP. `fetch('photos/manifest.json')` is only the fallback. `npm test` fails if the inline copy is stale.

## Adding your own photos

```
node tools/own.mjs <image> <slug> color|xerox|red <weight 3-9> "<alt text>" "<title>"
node build.mjs
```

The entry goes to the top of `photos/manifest.json` with license `Own photo`; `tools/photos.mjs` keeps own entries when it regenerates the Wikimedia set.
