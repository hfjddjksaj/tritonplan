# Developer Guide — TritonPlan

Documentation for people working on the codebase. User-facing docs live in the
[README](../README.md).

## Repository layout

```
plan/
├── shared/         Shared TypeScript: the normalized data model + conflict/time logic
│   └── src/types.ts     The contract between extension and website
├── server/         The API server (Hono on Node 24, node:sqlite): accounts, plans, the calendar feed
│   ├── src/gallery/     The syllabus gallery's API: uploads, review, the owner's actions
│   ├── src/convert/     Its file converter, a process of its own
│   └── deploy/          Provisioning, deploy and the runbook
├── web/            The website (React + Vite)
│   ├── src/             The planner: calendar UI, planner state, calendar export, TSS deep links
│   ├── src/components/gallery/   The syllabus gallery's pages (logic in src/lib/gallery/)
│   └── src/lib/skins/   The seasonal skins and their pixel art
├── extension/      The Chrome/Edge MV3 extension
│   └── src/             Passive interceptor, TSS parser, background worker, popup
└── docs/           TSS reverse-engineering notes + README screenshots
```

npm workspaces monorepo (`shared`, `server`, `web`, `extension`). Both `web` and `extension` consume
`@triton/shared` directly from its TS source via bundler aliases.

## Prerequisites

Node.js ≥ 20.19 and npm (the server workspace needs Node 24 for `node:sqlite`).

Build and test tools: Vite 7, Vitest 4, esbuild 0.28. The root `package.json` has an
`overrides` entry that keeps the whole tree on one Vite: without it Vitest brings in the
newest major for itself, and the planner's tests would run on a different bundler than its
build. Moving to a newer Vite major means changing `web/package.json` and that entry together.

## Commands

```sh
npm install                          # once, at the repo root

npm run dev -w @triton/web           # planner dev server → http://localhost:5173
npm run build -w @triton/web         # static build → web/dist (vite base './', subpath-safe)

npm run build -w @triton/extension   # PRODUCTION extension build → extension/dist
npm run build:dev -w @triton/extension  # DEV build targeting http://localhost:5173
npm run watch -w @triton/extension   # watch mode (implies --dev)

npm run dev -w @triton/server        # API server (tsx watch, reads server/.env.local)
npm test -w @triton/server           # server tests
npm run build -w @triton/server      # esbuild → server/dist/main.mjs and convert.mjs

npm test                             # vitest across all workspaces, then the web suite again at the next two archive boundaries
npm run test:clock -w @triton/web    # just that future-clock run (scripts/test-future-clocks.mjs; TP_TEST_DAYS=2026-12-21,2027-03-23 to pick days)
npm run typecheck                    # tsc --noEmit across all workspaces
```

### Extension dev vs production builds

The source `manifest.json` and the default build are **production-only** (planner =
`https://tritonplan.cn/`). A `--dev` build targets the local Vite server
instead: `build.mjs` `define`s the planner URL constants into the bundles
(`extension/src/config.ts`) and injects the `http://localhost:5173/*` matches into the
**dist** manifest only — so the store zip never contains localhost permissions or URLs.

Local dev loop: run the planner dev server, `npm run watch -w @triton/extension`, then
load `extension/dist` unpacked (`chrome://extensions` → Developer mode → Load unpacked).

## Architecture / data flow

The extension is a **pure passive observer** of TSS ("NO-BAN red line", restated in every
runtime file): it only clones OData responses the TSS page itself fetched, and never
issues, replays, retries, prefetches, or automates anything.

1. **Capture** (`extension/src/content/interceptor.ts`, MAIN world on `tss.ucsd.edu`):
   hooks the page's own `fetch`/`XHR`, `response.clone()`s OData responses, and posts
   `{url, status, body}` to the isolated-world relay (`tss-relay.ts`), which forwards it
   to the background service worker (`tp:ingest`).
2. **Store & normalize** (`background/service-worker.ts` + `lib/capture-to-courses.ts`):
   a persisted `CaptureStore` classifies each body by row shape (module rows vs section
   rows, plain JSON or multipart `$batch`), groups the denormalized Event × EventPackage
   rows into bookable `SectionOption`s, and parses SAP's `Sched` string into weekly
   meetings + an optional final (`parser/`). Paged continuations (`$skip>0`) merge into
   the held rows; a fresh browse replaces them.
3. **Inject** (`content/tss-inject.ts`): adds the "+ TritonPlan" ghost button to each
   booking-package card (UCSD's `soc*` DOM classes, verified live 2026-07-21). A click
   resolves the card to a captured `SectionOption` and queues a `tp:plan-add`.
4. **Bridge** (`content/planner-bridge.ts`, runs on the planner origin): pushes the
   captured pool (`courses`) and queued adds (`plan-add`) into the planner page via
   `window.postMessage`, targeted at the page's own origin. The page-side contract and
   validation live in `web/src/lib/bridge.ts` (same-window + same-origin checked).
   The bridge is two-way: the page can post `open-tss` / `open-booking` requests
   (source `triton-planner-page`). `open-tss` focuses the tab already showing that
   exact module (ModuleID match), else opens a new tab — other TSS tabs are never
   repurposed. `open-booking` reuses the one `#ZUSModule-display` booking tab
   (reloading it when already on the same section), else opens one. Without the
   extension the page falls back to a plain `window.open`.
5. **Plan** (`web/`): `usePlan` merges incoming courses, computes conflicts
   (`shared/src/conflicts.ts`), renders the calendar/finals views, and saves to
   the signed-in account on the server. The appearance settings are saved with the account
   too; the browser keeps a copy of them and the seed the seasonal scene is drawn from.
   Only the other UI preferences live in `localStorage` alone.

The normalized model shared by both halves is `shared/src/types.ts`
(`CourseOffering → SectionOption → Component → Meeting/FinalExam`, plus `PlanState`).

### Campus map (MapLibre GL)

`web/src/components/CampusMap.tsx` is a lazy route (`lazy(() => import('./components/CampusMap'))`
in `App.tsx`) and must stay one — it pulls in MapLibre GL plus the campus GeoJSON, together
roughly 980 kB / gzip 260 kB, which nobody who never opens the map should have to download.

**No tile server.** The map is MapLibre GL rendering bundled GeoJSON, with the only raster in it
(the elevation DEM) shipped as files under `web/public/map/terrain/` — there is no tile service and
no API key. Every URL the style references (glyphs, DEM tiles, and the worker below) is built from
`assetBase()` in `map-style.ts`, which resolves relative to the page's own origin (`import.meta.env.BASE_URL`
against `document.baseURI`), so the map stays same-origin and keeps working under the GitHub
Pages subpath without knowing what that subpath is. This is the hardest constraint in the whole
feature — nothing here may ever point off-origin, and it's worth re-checking after any change to
the style or its data URLs.

**The three data scripts.** All hit the network and are run **by hand**; their output is
committed, and the app itself never fetches anything at runtime:

- `npm run fetch:campus-map -w @triton/web` — UCSD's ground surfaces (grass, paths, parking,
  sports fields, …), trees, the campus boundary and OSM park/wood/beach land use, into
  `web/src/data/ucsd-campus-map.json`; and building footprints with heights joined from UCSD's
  3D building layer, named districts, and roads/named walkways/coastline from OpenStreetMap
  (Overpass API; ODbL — the map draws the "© OpenStreetMap contributors" credit), into
  `web/src/data/ucsd-campus-geo.json`.
- `npm run fetch:buildings -w @triton/web` — building centre points, into
  `web/src/data/ucsd-buildings.json` (feeds the non-map building popover; hand overrides for
  TSS-only names live in `web/src/lib/building-aliases.ts` — extend it when an unmatched name
  shows up there).

- `npm run fetch:terrain -w @triton/web` — 58 terrarium-encoded elevation tiles (Mapzen /
  AWS Open Data, USGS-derived) at z13–14 over ~12 × 11 km around campus, into
  `web/public/map/terrain/{z}/{x}/{y}.png` (4.0 MB). They are what the hillshade layer shades
  from in 2D and what `setTerrain` lifts the ground with in 3D. z14 is the deepest level on
  purpose: a DEM is sampled, not drawn, and MapLibre overzooms its deepest level, so z15 would
  quadruple the payload for shading nobody can see. `map-terrain.test.ts` walks the box the
  style declares and fails on the first tile the script did not fetch — a gap there is a 404
  storm and a hole in the shading, not a graceful degradation. Provenance and licence:
  `web/public/map/terrain/README.md`.

The first two share Ramer–Douglas–Peucker simplification and integer/delta wire encoding
(`web/scripts/geo-encode.mjs`). Rerun the relevant script and commit when campus geometry,
ground surfaces, trees, building heights or land use change.

**Fonts — two separate pipelines, don't confuse them.**

- `web/public/map/fonts/` holds the SDF glyph PBFs MapLibre's text layers read (`Inter-Regular`
  and `Inter-SemiBold`, ranges `0-255` and `256-511`), generated by
  `npm run build:map-glyphs -w @triton/web` (`web/scripts/build-map-glyphs.mjs`) — a from-scratch
  rasterizer, since the usual native toolchain (`node-fontnik`, needs cmake/ninja) wasn't
  available in this environment. Provenance, the exact algorithm and the licence (OFL, with the
  required licence text alongside) are in `web/public/map/fonts/README.md`.
- `web/src/assets/fonts/inter-latin.woff2` is the app UI's own copy of Inter — a *different*
  build from a *different* source (Google Fonts' hosted build vs. the GitHub release TTFs),
  fetched by `npm run fetch:ui-font -w @triton/web`. Regenerating one does not regenerate or
  re-license the other; see `web/src/assets/fonts/README.md` for its own provenance note.

**The worker.** `maplibre-gl` resolves its own web worker from `import.meta.url` at runtime by
default, which Vite does not emit — this shipped a map that silently never started for the whole
of Phase 1's implementation (no console error, no MapLibre `error` event; found in browser QA,
not by the type checker or the 451 unit tests passing at the time). `web/src/lib/map-worker.ts`
instead imports the worker with Vite's `?worker&url`,
so Vite gives it its own Rollup build (bundling in its sibling `maplibre-gl-shared.mjs` rather
than leaving a dangling import) and hands back a same-origin URL; `useMapLibre` calls the
exported `configureMapWorker()` immediately before constructing the `Map`, because MapLibre reads
the worker URL inside its own constructor. `web/scripts/verify-build.mjs`, wired into
`npm run build`, checks the worker asset is actually emitted, self-contained, and referenced by
something in the built output.

That build check guards **emission, not wiring** — worth stating plainly since the map failing
here is silent. A mutation that moves the `configureMapWorker()` call to *after* `new Map(...)`
still emits and references the file, so `verify-build.mjs` and the build stay green while the map
hangs forever. What actually guards the call site is a unit test in `useMapLibre.test.tsx` that
asserts `configureMapWorker()` ran, and ran *before* the first map was constructed. Keep both
checks, and don't let the build check stand in for the unit test again.

**How the pieces fit.** `web/src/lib/campus-geo.ts` decodes the bundled, delta-encoded data;
`map-data.ts` turns it into MapLibre GeoJSON sources (`buildSources`); `map-names.ts` holds the
naming rules (district → college labels, which roads get labels, landmark list, building-name
abbreviation); `map-style.ts` is the full style plus `applyHosts` (course-colour fills on booked
buildings) and `applyMode` (the 2D ⇄ 3D swap the `3D` button drives: flat fills give way to
extrusions at real heights, flat tree circles to the billboard sprite from `tree-sprite.ts`, and
the DEM becomes real terrain). `useMapLibre` owns the `Map` instance and the camera — home fit,
zoom/pan/reset helpers, and an rAF-throttled `tick` counter.

**Two framing boxes, and they are not the same box.** `coreBounds` is what the camera opens on
(the academic core's districts, minus North Campus — its polygon is mostly canyon and playing
fields, and because a wide canvas fits that box by its HEIGHT the empty band both pushed the
camera north and forced the view wider). `mappedBounds` is every district the basemap draws, and
that is what decides whether a class counts as being *on the map* at all. Keep them separate: they
were the same box once, and every class the opening frame happened to miss was then reported to
the student as "outside the mapped area" — false about a building the map draws and a drag away,
and on a phone false about most of campus.

**`MapMarkers` is a DOM overlay, not part of the GL canvas**, and how it is positioned is
load-bearing. Each marker's dot transform is written **synchronously inside MapLibre's own
`move` event** — the same mechanism MapLibre's built-in `Marker` uses — so the overlay lands in
the frame the GL canvas paints. Driving it from the rAF-throttled `tick` instead (a React state
bump, so a re-render a frame later) is what made every pin visibly swim behind the basemap during
a drag. `tick` still drives the things that may settle a frame late without anyone seeing:
which markers exist, and which side of its dot each chip sits on. The chip is a child of its
marker and the open marker's card rides in `.campusmap__cardlayer` pinned by the same writer, so
one transform carries all three. Because the layout can be a frame behind what is drawn,
`hitMarker` takes a live projection function — a marker you can see has to be a marker you can
click.

### Reordering course cards

The cards under "Added Courses" can be dragged into a new order (or moved with `Alt` + `↑` / `↓`
from a focused button inside one). The engine is `web/src/lib/card-reorder.ts`: plain DOM, no
React, every motion a spring from `lib/spring.ts`, slot maths in `lib/reorder-geometry.ts`, the
insertion line's drawings in `lib/insertion-line.ts`. `hooks/useCardReorder.ts` attaches it to
`.rail__cards` in `CoursePanel.tsx`, only for the student's own editable plan
(`!ctl.readOnly && !ctl.guest && entries.length > 1`) and only while the pane is shown: on a phone
the course pane stays mounted behind another tab, and there it has no engine. Its resting styles
are the "reorder cards" block in `web/src/styles/app.css`.

- The order changes only through `ctl.reorderCourse` (`moveEntry` in `lib/plan.ts`, which writes
  down each course's hue first, so a course saved without a colour keeps it). The engine never
  edits the order itself: it calls `onReorder` and animates from wherever the DOM then puts the
  cards.
- No CSS transition or animation on anything the engine moves, and the engine marks state with
  `data-*` attributes and inline styles only (React rewrites `className`). `GAP` in
  `reorder-geometry.ts` must equal `.course-card { margin-bottom }`.
- `INSERTION_LINE` in `web/src/lib/insertion-line.ts` switches the line between `scroll`
  (scrollwork, the default) and `drop`; changing that constant is the whole switch.
- Scroll anchoring on `.rail__scroll` is switched off by the engine, as an inline
  `overflow-anchor: none`, only while it moves something, and back on once its frame loop goes
  idle. Do not switch it off in CSS: with it off, adding a browsed course shifts the rows under
  the pointer.
- `.rail__scroll` draws no scrollbar (`scrollbar-width: none`). One that takes room comes and
  goes as the list crosses the height of the rail, and the cards change width with it; lifting a
  card is enough, because the slot it leaves folds shut. If it ever comes back, give it
  `scrollbar-gutter: stable`.
- At lift the engine reads two things off `.rail__scroll`: its `padding-bottom` (autoscroll stops
  once the end of the cards reaches it) and its `scroll-padding-bottom` (what covers its bottom;
  the autoscroll band starts above it). The mobile layout sets both to the tab bar's height.

jsdom has no layout, so the reorder tests (`card-reorder.test.ts`, `CoursePanel.reorder.test.tsx`,
`usePlan.reorder.test.tsx`) cover wiring only: what lifts, what gets written, what is cleaned up.
**Check motion in a real browser** after any change here. The dev server alone will do: in
Playwright, route `/api/me` to a user (`TEST_ME` in `web/src/test/boot.ts`), `/api/state` to a
snapshot with a plan of six or more courses (`snapshotOf` there builds one; for the Browsed list,
give it a `pool` and list those ids in the plan's `browsed`), `GET /api/calendar` to
`{terms: {}, missing: []}` (or the console fills with 404s), and answer `POST /api/sync` with
`{ok: true, versions}` while recording its bodies. Drive the mouse one frame at a time; touch
goes through CDP `Input.dispatchTouchEvent` with touch emulation on, at 390×844.
That recipe runs Chrome's own touch and gesture handling but does not stand in for a real phone:
the long-press callout, iOS `touch-action` handling and momentum scrolling go unchecked by it.
After every drop nothing may be left behind: no `.reorder-ghost`, no `data-reorder`, no inline
`height` / `margin-bottom` / `transform` on a card, no `data-dragging` or `data-reordering`, and,
once the motion has stopped, no inline `overflow-anchor` on `.rail__scroll`.

### Seasonal skins

A pixel-art scene behind the calendars and the sign-in page, course blocks as frosted glass over it,
and a small creature on the course cards. Somewhere on the ground of every scene is Clawd, the crab of
Claude Code. It is decoration only: whatever fails in it disappears, and the planner and its saving go
on. Everything is drawn in the browser, on canvases, from code; there are no image files.

- `web/src/lib/skins/` is the logic without React: which day gets which skin (`calendar.ts`), every
  number of the look (`look.ts`), the preferences store (`store.ts`) and the browser's copy
  (`local.ts`), the particles (`field.ts`), the creature's steps (`critter.ts`), and the drawings in
  `art/`, one lazily loaded chunk per skin.
- `web/src/components/skins/` puts it on the page. `SkinProvider` says which skin is on; without one
  (the old site's move page) nothing is drawn, and nothing inside `NoSkin`, which is around every page
  of a shared plan: a skin goes with one's own account, never with a link. `SkinLayer` is the scene,
  `glass.ts` the course blocks, `SkinCritter` the creature, `AppearanceDialog` the settings. `App`
  shows that dialog, and two things ask for it (`openAppearance`): the account menu's row and a press
  on the scene's landmark, where no course block covers it.
- The syllabus gallery has the same scenes behind its pages, quite still (`still`), and on a course's page
  Automatic shows the quarter's season instead of today's skin (`season`). Which page has which is
  `web/src/lib/gallery/scenery.ts`; `components/gallery/Scene.tsx` puts it there and fades from one to the
  next. `art/quarter-pic.ts` makes the small picture of a quarter from pieces of the four seasons. It is
  drawn from the quarter's code alone, so it is the same for everybody; load it with `import()`, and never
  from the planner.
- `components/News.tsx` announces what is new once to each account, a page for each piece of news (the skins, then
  the gallery where the server has one), until the end of January 2027. `App` shows it when no other dialog is
  waiting, and `web/src/lib/news.ts` lists the news in order and says whether any is due and which page comes
  first. Closing it keeps the last one it held with the account as `news`, one more key of the preferences, and
  that stands for those before it too.
- `web/src/styles/skins.css` places the scene in each host, moves its pieces and draws the glass.
- `server/src/prefs/` stores the choice. `PUT /api/prefs` merges the keys it is sent into one small
  document per account, and `GET /api/state` returns it with the rest. It is separate from
  `/api/sync` on purpose, on the server and in the page: a setting that cannot be saved never holds
  up a plan. The server checks shapes only; skin names and the sliders' ranges are the web app's.

Every date is a parameter (`resolveSkin(pref, day, available)`), so no test depends on today's.

A scene has its full size in a window at least 900 px high. In a lower one all of it is shown smaller,
in proportion, so that it takes no larger a share of the calendar (`SCENE` and `sceneFit` in
`look.ts`). The particles and the creature keep their size.

**Adding a skin:**

1. Its module in `web/src/lib/skins/art/` exports `art: SkinArt` (`types.ts`), whose `strip` and
   `backdrop` are functions of (width, seed) alone. The art is drawn with a generator kept outside
   this repository and ported from there. Register the module in `art/index.ts`; until then the skin
   is not offered, and Automatic falls back to the season.
2. Clawd has a place in it, once (`art/clawd.ts`), planned with the scene and drawn to the scale of the
   people and animals there. A season has it out for a walk: one call of `clawd()`, with something of
   that time of year in its hand (`ITEMS`). On a holiday it has taken over the job of somebody in the
   scene, written down beat by beat with `script()`: it sets off the fireworks at New Year, cuts a small
   dragon's hair at Longtaitou, and hangs a bauble on the tree at Christmas. `clawd.test.ts` fails for a
   skin that is offered without it. The people around it come from `art/folk.ts`: one build for all, with
   heads, clothes and arms to choose from.
3. Its line in the table of `calendar.ts`: name, day, and how many days before and after it the skin is
   up. All 21 planned holidays are there, the unfinished ones without art. `major` ones have all of
   their days and show with Automatic as an account starts out; the others show with "All Holidays"
   only, take what the major ones leave them with two days of season in between, and sit a year out
   when the holiday itself is taken. Lunar dates are looked up in the Hong Kong Observatory's tables,
   never computed in the browser, because browsers disagree by a day in some years. The tests check
   every anchor against its date and every year's schedule up to 2035, where the dates end.
4. The generator's hashes in `art/golden.json`, and the skin in the lists of `golden.test.ts` and
   `index.test.ts`: every drawing is pinned pixel for pixel. A sway of another width or a loop of
   another length needs its rule in `skins.css`; a new way to move also its name in `types.ts` and its
   case in `SkinLayer`. Something with more to do than a loop is an `act`: its beats are in the art, and
   `SkinLayer` plays them in step with the stylesheet's loops.
5. Measure the words of the course blocks over it, in the browser, in a window 900 px high and in a low
   one: with Opacity at 30% and Blur at its lowest, over a white, a weekend and today's column, the
   course code keeps a contrast of at least 4.50, the time 3.59, the place 2.65, the instructor 1.99
   and the type tag 2.04. If one does not, that skin's ground strip is to be drawn fainter
   (`LAYER_OPACITY` in `look.ts` is one value for every skin so far) and the glass formula left alone.

### Syllabus gallery: the web part

The gallery at `/gallery…` is a second app beside the planner, on the same site and account. `web/src/Root.tsx`
decides by the address and loads `components/gallery/GalleryApp.tsx` with `lazy()`. It is a chunk of its own, its
stylesheet included, because the planner is what nearly everybody opens and its first load may not grow for pages
they are not on; the owner's review page (`components/gallery/review/`, `styles/review.css`) is in further chunks
that only one person ever downloads. So nothing the planner imports may import from the gallery:
`web/scripts/verify-build.mjs` fails the build when a mark of the gallery turns up in the entry.

- `lib/gallery/` is the logic without pages: the addresses (`routes.ts`), moving between them without a load
  (`nav.tsx`), the one cache of the server's answers (`answers.ts`), the upload queue and one's own uploads, the
  loader of page images, the quarters, and the words on screen that are said in more than one place (`copy.ts`).
- `components/gallery/` is one file to a page or a piece of one. `session.tsx` says who is here and what they may
  do; it only mirrors what the server says in `/api/gallery/access`.
- The pages are built from the planner's shared parts (`Dialog`, `MenuSelect`, the `btn` family), and
  `styles/gallery.css` holds only what is the gallery's.
- A course that the extension brings while a gallery page is open is parked for the planner
  (`deferPlanAdds` in `lib/bridge.ts`, `WaitingAdds.tsx`): the extension cannot tell the two apart.

## Server

`server/` (`@triton/server`) is a Hono app on Node 24 using `node:sqlite`. It handles
accounts (email + password, Google sign-in), sessions, and plan storage. It never contacts
tss.ucsd.edu. Deploy and ops live in `server/deploy/README.md`.

Local loop: run the server and the planner dev server side by side.

```sh
npm run dev -w @triton/server   # reads server/.env.local, listens on 127.0.0.1:8787
npm run dev -w @triton/web      # Vite proxies /api to http://127.0.0.1:8787
```

Configure the server through `server/.env.local`. It is gitignored; secrets never go in the repo.

| Variable | Default | Meaning |
|---|---|---|
| `TP_PORT` | `8787` | Port to listen on. |
| `TP_HOST` | `127.0.0.1` | Address to bind. |
| `TP_ORIGIN` | required | Public origin of the site; `http://localhost:5173` locally. |
| `TP_DB_PATH` | required | SQLite file path, e.g. `.data/dev.db`. |
| `TP_COOKIE_SECURE` | `true` | Only the literal `false` disables the `Secure` cookie flag — local dev only. |
| `GOOGLE_CLIENT_ID` | — | Google OAuth client ID. |
| `GOOGLE_CLIENT_SECRET` | — | Google OAuth client secret. |
| `TP_MAIL_TRANSPORT` | `resend` | `resend`, `console`, or `memory`. Use `console` locally to print verification links to the server log. |
| `RESEND_API_KEY` | — | Required when the transport is `resend`. |
| `TP_MAIL_FROM` | `TritonPlan <noreply@tritonplan.cn>` | From address for outgoing mail. |
| `TP_RMP_REFRESH` | `on` | Monthly RateMyProfessors roster download. Only the literal `off` disables it. Set `off` in `server/.env.local` so a dev server never calls RMP. |
| `TP_GALLERY` | off | The syllabus gallery. Only the literal `on` enables it; otherwise `/api/gallery/*` answers 404. |
| `TP_GALLERY_DIR` | — | Where gallery files are kept, e.g. `.data/gallery`. If it or the next one is missing or cannot be used, the server logs that once and runs with the gallery off. |
| `TP_GALLERY_QUEUE` | — | Directory through which files go to the converter and back, e.g. `.data/convert`. The converter reads it too. |
| `TP_GALLERY_ADMIN_EMAIL` | — | The verified account with this email is the gallery's owner: reports, held files. |
| `ANTHROPIC_API_KEY` | — | Claude API key that reviews uploads. Without it every upload waits for the owner. |

### The gallery's converter

A second process (`server/src/convert/`, bundled as `dist/convert.mjs`) turns uploads into page
images with LibreOffice, poppler, ImageMagick and `zip`/`unzip`. It runs on Linux only; without it
an upload stays queued. Run it beside the server with the same queue, given as an absolute path:

```sh
TP_GALLERY_QUEUE="$PWD/server/.data/convert" npx tsx server/src/convert/main.ts
```

The tests that use the real tools (`src/convert/real-tools.test.ts`) are skipped where
`soffice` and `pdftocairo` are not installed; where they are, some fail without the other packages
that `server/deploy/provision.sh` installs for the converter. On the server it runs in a unit of its own without
network; see "Gallery" in `server/deploy/README.md`.

### Driving the gallery end to end

`server/e2e/gallery.mjs` walks through the gallery of a running server over HTTP: uploads, near-copies, the
question about a wrong quarter, reports, everything the owner can do, and who may see nothing. The bundles, the
converter's tools, about 9 GB of free disk and the five fixtures in `server/src/convert/fixtures` are all it needs.
On Linux, from the repo root:

```sh
npm run build -w @triton/server
T="$PWD/server/.data/e2e"; rm -rf "$T"; mkdir -p "$T"
export TP_PORT=8787 TP_ORIGIN=http://localhost:8787 TP_DB_PATH="$T/test.db" TP_MAIL_TRANSPORT=console TP_RMP_REFRESH=off
export TP_GALLERY=on TP_GALLERY_DIR="$T/files" TP_GALLERY_QUEUE="$T/queue" TP_GALLERY_ADMIN_EMAIL=owner.e2e@example.com
node server/dist/main.mjs & node server/dist/convert.mjs & sleep 2
eval "$(node server/e2e/accounts.mjs "$TP_DB_PATH")"     # four accounts with sessions, as TP_E2E_*
node server/e2e/gallery.mjs http://localhost:8787        # a folder after the URL: its documents go through too
kill %1 %2
```

It prints a line for each check and ends with 1 at the first that fails, also when a file is not converted within 15
minutes. Without `ANTHROPIC_API_KEY` every upload is
held and the script approves it as the owner; with one, the documents go to Claude. It removes what it uploaded, so it
can run again, but only five times an hour: the server takes no more reports from one address. With `--off` instead of
a folder it checks that a server with the gallery off answers 404 to everything under `/api/gallery`. It talks only to
an address of this machine or its own network.

### A gallery to look at

`server/e2e/seed.ts` fills a scratch gallery with invented files: the courses, quarters, instructors and titles of
the design drawings, an upload of the first UCSD account in each status and for each reason it can fail or be refused,
and everything the owner's page shows (a held file for each reason, reports, hidden, taken down and refused files).
It writes into the database and the gallery directory, so the server may be running.

Set the variables of the section above, start the server once on an empty database, then:

```sh
eval "$(node server/e2e/accounts.mjs "$TP_DB_PATH")"                    # the four accounts, as TP_E2E_*
npx tsx server/e2e/seed.ts <folder of page images> [--big]
```

The folder holds any JPEGs named `syllabus-*.jpg` and `slides-*.jpg`; page n of a file is the nth image of its kind,
round and round, hard-linked. `--big` adds 1,000 courses in 60 subjects, a course with 61 quarters, an instructor with
60 decks in one quarter, a deck of 400 pages, a name of 100 letters and titles of 80 characters. Run again, the script
replaces what it made. It refuses a database that does not hold exactly the four accounts.

Two of the uploads never finish: they stay at "We're getting it ready", as there is nothing to convert. And a running
server deletes failed, refused and held files 30 days after they last changed, as it does any others. The oldest of these
start 22 days back, so the first of them are gone after about eight days; run the script again to have them all.

To look at it, give a browser the cookie `tp_session` with the value of `TP_E2E_UCSD` or `TP_E2E_OWNER` (they last a
day; `accounts.mjs` makes new ones).

### A local entry

`server/src/start.ts` holds the startup (`start()`); `src/main.ts` only calls it. A checkout may keep an
entry of its own at `server/src/local/main.ts` (the directory is gitignored): it calls `start(extra)`, and
the routes `extra` returns are mounted ahead of the same-origin guard (`createApp(deps, ahead)`), which is
where a webhook from another service has to sit. `build.mjs` builds that entry when it exists and prints
which one it used; `npm run dev` always runs `src/main.ts`. The bundle carries the entry's name on its
first line, and `deploy.sh` refuses to put a plain build over a release that was built from a local entry
(`server/deploy/entry.mjs`; `TP_REPLACE_LOCAL_ENTRY=1` overrides).

### Routes for shares, calendar and ratings

All under `/api`. Everything needs a signed-in session except the routes marked public.
A shared plan is a server-side copy of one plan that lives exactly 7 days from creation
(`shared_plans`, deleted with its owner); the public routes never expose the owner. The old
`shares` snapshots and `#p=` links no longer exist.

| Route | Access | Purpose |
|---|---|---|
| `POST /shared`, `GET /shared` | signed in | Copy one plan into a shared plan; list your live ones. |
| `GET /s/:code` | **public** | Read a shared plan (name, plan, version, expiry; no owner). Rate-limited per IP. |
| `GET /s/:code/version` | **public** | Cheap version number the open viewers poll (every 4 s) to pick up changes. Own, larger rate limit. |
| `POST /s/:code/select` | **public** | Switch one course to another option it already has; the only edit a shared plan allows. |
| `GET /calendar`, `PUT /calendar` | signed in | Read / save which plan is picked per term. |
| `POST /calendar/link` | signed in | Create the feed link, or return the existing one. |
| `POST /calendar/reset` | signed in | Issue a new secret; the old URL stops working. |
| `GET /cal/:file` | **public** | Every picked term in one `.ics` feed at `/api/cal/<secret>.ics` (named `TritonPlan`; links handed out before per-term feeds); the secret is the credential. Rate-limited per IP. |
| `GET /cal/:secret/:file` | **public** | One term's feed at `/api/cal/<secret>/<year>-<period>.ics`, named e.g. `Winter 26 Schedule`; what the planner's Apple/Google buttons subscribe to. A term with no pick is an empty calendar. Same rate limit. |
| `GET /rmp?name=…` | signed in | Look up RMP ratings for up to 20 instructor names. |

One account stores at most 16 MB through `/api/sync` (`SYNC_LIMITS.maxAccountBytes`: its terms, plans,
pool and appointment windows, each row charged its stored JSON, its keys and 200 bytes, so a flood of
tiny rows counts too). A batch that would leave it over that, and larger than it
was, is refused whole with `413 account_full` (`applyOps` in `server/src/data/store.ts`); deleting,
shrinking and editing in place always work.

Every signed-in route also counts against one budget per account, 3000 requests per 15 minutes
(`requireUser` in `server/src/http/guard.ts`); past it the answer is `429 rate_limited`, which the
sync engine treats like being offline and retries. Every answer under `/api` carries
`Cache-Control: no-store` unless the route sets its own (the calendar feed) and a
`Content-Security-Policy` that loads nothing (`apiHeaders`, same file).

### Checking the shared-plan UI locally

Run `npm run dev -w @triton/server` (needs `server/.env.local`: `TP_ORIGIN=http://localhost:5173`,
`TP_DB_PATH=./.data/dev.db`, `TP_MAIL_TRANSPORT=console`, `TP_COOKIE_SECURE=false`, `TP_RMP_REFRESH=off`)
plus `npm run dev -w @triton/web`. Sign-up prints the verify link in the server log. To seed courses
without the extension, post the bridge envelope from the page
(`window.postMessage({source:'triton-planner-extension', type:'plan-add', version:1, payload:{course, selectedOptionId}}, location.origin)`).
To look at a shared page without a server, stub the API in Playwright with
`page.route('**/api/s/<code>', r => r.fulfill({json: {...}}))` (and `/api/s/<code>/version`); two
browser contexts (owner, signed-out viewer) cover the share, switch, save and expiry flow, and
setting `expires_at` in `shared_plans` to the past exercises the expired screen on the next poll, e.g.
`sqlite3 "$TP_DB_PATH" "UPDATE shared_plans SET expires_at = '2000-01-01T00:00:00.000Z';"`.

## Reference material

- [`docs/tss-recon/tss-api-notes.md`](./tss-recon/tss-api-notes.md) — TSS/SAP OData
  reverse-engineering notes (endpoints, the `Sched` grammar, DOM selectors), with real
  captured fixtures in [`docs/tss-recon/fixtures/`](./tss-recon/fixtures/) that drive the
  parser tests.
- Privacy policy: [`PRIVACY.md`](../PRIVACY.md), mirrored as the standalone page
  `web/public/privacy.html` (served at `/privacy.html`); `web/src/privacy.test.ts` fails when their words or dates differ.
- The Pages workflow ([`deploy-pages.yml`](../.github/workflows/deploy-pages.yml)) runs on
  every push to `main` and publishes only the old site's move page (`web/dist-migrate`) at
  `https://hfjddjksaj.github.io/tritonplan/`. The planner itself is deployed to tritonplan.cn
  with `server/deploy/deploy.sh` (see `server/deploy/README.md`).
