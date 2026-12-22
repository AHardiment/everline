<p align="center">
  <img src="public/logo.svg" alt="Everline logo" width="132" height="132" />
</p>

<h1 align="center">Everline</h1>

<p align="center">
  <strong>A living family constellation.</strong><br />
  Every life a star. Every recorded link a thread. A 3D constellation, a world atlas, a timeline, a people index and a storybook — for the web and the desktop.
</p>

<p align="center">
  <img alt="Version 0.1.5 Beta" src="https://img.shields.io/badge/version-0.1.5%20beta-e8b56a" />
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-e8b56a" /></a>
  <img alt="React 18" src="https://img.shields.io/badge/React-18-79a7ff" />
  <img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-6fd1bd" />
  <img alt="Electron 45" src="https://img.shields.io/badge/Electron-45-e17c5b" />
  <img alt="No tracking" src="https://img.shields.io/badge/analytics-0%20requests-8e93b8" />
</p>

![Everline home view](docs/screenshots/home.jpg)

## What is Everline?

Everline turns a family tree into something you can wander through. Orbit a 3D field of stars where every star is a life. Follow births and deaths across a world map. Scrub through centuries of history. Search a keyboard-friendly people index. Read short written portraits.

It is also a **multi-tree archive**: upload your own CSV or GEDCOM file to grow a new tree, keep several trees side by side, update a tree by uploading a corrected file, and edit any record in your own trees.

Everything runs **on your device**. There is no server, no account, no analytics and no network request at runtime.

> **Demo data.** The built-in archive is a fictional demo family. All 429 lives, dates, places and 8 stories are invented by `scripts/build-demo-data.mjs` so the app can be shown publicly without any real family records. Upload your own CSV or GEDCOM to see your own tree in the same views.

> **Status: Beta (v0.1.5).** Features may change and bugs are likely. The current version and Beta flag are shown in **Appearance** settings, in the welcome dialog, the footer and the Electron About panel.

## Highlights

- **The Constellation** — every life as a star in 3D. Documented parent links light up; the rest of the sky fades.
- **The Atlas** — a local world map with births, deaths and recorded birth-to-death distance. No map tiles, works offline.
- **The Timeline** — a birth histogram and one thread per dated life, with play and zoom.
- **The People Index** — a fast, accessible list of all lives with search, branch, period, group, status and connection filters.
- **The Stories** — written portraits with related people and branch colours.
- **Your own trees** — upload CSV or GEDCOM, keep several trees, update them in place, or be told a file is already identical.
- **Rich GEDCOM data** — names, sex, birth, death, burial, residences, occupations, notes, sources, spouses and marriages are kept and shown in profiles.
- **Record editor** — correct any field of a person in an uploaded tree, including parents and spouses.
- **Appearance** — dark (default) or warm-paper light theme, four accent colours, reduced-motion mode.
- **Desktop app** — the same build inside a hardened Electron window.
- **No invented relationships** — a parent link is shown only when the record names one. Gaps are shown as gaps.

## Screenshots

| View | Preview |
| --- | --- |
| **First visit** — a short welcome dialog explains the three things to know | ![Welcome dialog](docs/screenshots/welcome.jpg) |
| **The Constellation** — orbit, zoom, filter by family line or period | ![Constellation](docs/screenshots/constellation.jpg) |
| **The Atlas** — births, deaths and journeys on a local map | ![Atlas](docs/screenshots/atlas.jpg) |
| **The Timeline** — every dated life as a thread in the same loom | ![Timeline](docs/screenshots/timeline.jpg) |
| **The People Index** — search and filter every life | ![People index](docs/screenshots/people.jpg) |
| **Profiles** — lifespan, family, places and next steps | ![Profile panel](docs/screenshots/profile.jpg) |
| **The Stories** — eight fictional written portraits | ![Stories](docs/screenshots/stories.jpg) |
| **Family trees** — upload CSV or GEDCOM, switch, download, delete | ![Family trees panel](docs/screenshots/trees.jpg) |
| **Appearance** — theme, accent colour, motion and version | ![Appearance settings](docs/screenshots/appearance.jpg) |

<p align="center">
  <img src="docs/screenshots/light-home.jpg" alt="Light theme home" width="49%" />
  <img src="docs/screenshots/light-people.jpg" alt="Light theme people index" width="49%" />
</p>

## Quick start

Requires **Node.js 20.19 or newer** (Node 22 or 24 recommended) and a modern browser with WebGL (Chrome, Edge, Firefox or Safari).

```bash
git clone https://github.com/AHardiment/everline.git
cd everline
npm install
npm run dev
```

Open **http://127.0.0.1:5173/**.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the web app in development on `127.0.0.1:5173` |
| `npm run typecheck` | Check all TypeScript in `src/` with `tsc --noEmit` |
| `npm run build` | Typecheck, then build the production bundle into `dist/` |
| `npm run preview` | Serve the production build on `127.0.0.1:4173` |
| `npm run lint` | Check all source, Electron files and scripts with ESLint |
| `npm run electron:dev` | Start Vite, then open the desktop window on it |
| `npm run electron:start` | Build, then open the production bundle in Electron |
| `npm run package` | Build a desktop app for this platform into `release/` |
| `npm run data` | Rebuild the fictional demo dataset in `src/data/archive.json` |
| `npm run a11y` | Run the axe-core accessibility audit against a running `npm run preview` |

### Desktop app (Electron)

Electron wraps the same web build in a desktop window. There is no separate code path.

```bash
npm run electron:dev    # live development window
npm run electron:start  # build, then run the production window
```

Add `FA_SMOKE=1` before `npm run electron:start` (or `electron .`) to load the window hidden, check that it rendered, print a one-line result and exit — useful for CI.

The window title shows the version from `package.json` (for example `Everline 0.1.5 · Beta`). On macOS the window has no grey system title bar: the app's own top bar fills the top of the window, the traffic-light buttons sit inset on the left, and the empty part of the top bar drags the window. The app icon follows the macOS icon grid (artwork with a transparent margin inside a 1024 px canvas), built from `public/logo.svg` into `build/icon.png`, `build/icon.icns` and `build/icon.ico`.

The desktop window is locked down:

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, `webviewTag: false`.
- All permission requests are denied. Navigation is locked to the app; only `http(s)` links open in the system browser.
- The production bundle is served from a private `app://` scheme, with paths resolved inside `dist/` only.
- A strict Content-Security-Policy is sent on every response.
- The preload script exposes nothing.

Why Electron and not Rust? The app is already HTML, CSS, React and WebGL. Electron reuses that code with no rewrite. A Rust shell (Tauri) would need a separate Rust toolchain and may render WebGL differently on each platform.

### Packaging and releases

`npm run package` runs `scripts/package.mjs`, which calls the `@electron/packager` Node API and writes `release/Everline-<platform>-<arch>/` (`Everline.app` on macOS, `Everline.exe` on Windows). The version comes from `package.json` in one place: the packaging script, the window title, the top bar badge, the welcome dialog and the Settings About block all read the same value.

The release gives one easy download per system:

- **macOS — `Everline-macos.dmg`**: open the disk image and drag **Everline** into **Applications**. One universal app runs on both Intel and Apple Silicon Macs.
- **Windows — `Everline-Setup.exe`**: open the installer and follow the steps. It installs for the current user without an administrator prompt, adds a Start menu shortcut and an optional desktop shortcut, and opens the app when it finishes.

To build the same files locally:

```bash
# macOS
node scripts/package.mjs --platform=darwin --arch=universal
bash scripts/make-dmg.sh              # artifacts/Everline-macos.dmg

# Windows (needs Inno Setup, which is installed on the windows-latest runner)
node scripts/package.mjs --platform=win32 --arch=x64
pwsh scripts/make-installer.ps1       # artifacts/Everline-Setup.exe
```

The **Release** GitHub Actions workflow (`.github/workflows/release.yml`) runs when a version tag such as `v0.1.5` is pushed:

1. **Build** jobs: one macOS job (universal app, then `scripts/make-dmg.sh`) and one Windows job (x64 app, then `scripts/make-installer.ps1` built from `build/installer.iss`). Each uploads its installer as a workflow artifact and never touches releases. There is only one macOS job per release, because macOS runners are in short supply.
2. **Publish GitHub release** waits for both builds (`needs: build`), downloads the artifacts, creates the release as a pre-release only if it is missing, then uploads `Everline-macos.dmg` and `Everline-Setup.exe` with `--clobber`.

```bash
git tag v0.1.5
git push origin v0.1.5
```

The builds are not code-signed or notarised. On first launch macOS may block the app (right-click **Everline** in Applications, then choose **Open**, or allow it in **System Settings → Privacy & Security**). On Windows, SmartScreen may show a warning (choose **More info → Run anyway**). Removing these warnings needs an Apple Developer certificate for signing and notarisation, and a Windows code-signing certificate.

## What is in the app

| Route | View | What you can do |
| --- | --- | --- |
| `#/` | **Home** | A slowly drifting constellation sits behind the opening line. Enter the constellation, open stories or search. |
| `#/constellation` | **The constellation** | Orbit, zoom and pan a 3D field of every life. Click a star for its card and profile. Search flies the camera to a person. Filter by family line or period. Select a person to fade the rest of the sky and light only documented links. |
| `#/atlas` | **The atlas** | Explore births, deaths and recorded birth-to-death comparisons on a world map. Zoom to a place, choose a place record, filter by branch or period, and switch between Britain and the whole world. |
| `#/timeline` | **The timeline** | Scrub through the recorded span, play time forward, zoom the range, filter by family line, and open any dated life as a thread. |
| `#/people` | **The people** | A conventional, keyboard-friendly index of all lives. Search names, places, years, relations and groups; filter by branch, period, family group, living status and connection. |
| `#/stories` | **The stories** | Written portraits with related people and branch colours. Uploaded trees show an empty state that points to the other views. |

Profiles open from every view. The selected person, family line and period are shared between views: a profile can jump to its birth place on the atlas, its lifespan on the timeline, or its star in the constellation.

### First visit

On the first visit a short **Welcome** dialog explains the three things to know: look around the demo archive, upload your own CSV or GEDCOM, and edit your own records. **Start exploring** closes it. **Upload a CSV or GEDCOM** closes it and opens the Family trees panel. The dialog is shown once per browser or device and closes with `Escape`. To see it again, clear the `everline.welcomed` key from local storage.

## Your own trees: CSV and GEDCOM

Open **Trees** in the top bar (family-tree icon). The **Family trees** panel shows every tree stored in the browser, marks the current one, and provides upload, switch, download and delete controls.

### Uploading a CSV or GEDCOM

Choose a `.csv`, `.ged` or `.gedcom` file or drop it on the upload box. The file is read and compared with every stored tree **in the browser**; nothing is sent to a server. You then see one of four reviews before anything is saved:

| Review | When it appears | What happens |
| --- | --- | --- |
| **Identical** | Every row matches the whole of an existing tree with no additions or changes | A notice names that tree and says nothing was imported again. No new tree is made. |
| **Already held** | Every row already exists in a tree, but the file covers only part of that tree and changes nothing | A notice names that tree. No new tree is made. |
| **Partial match** | Some rows match a tree and the file adds or updates at least one life | For an uploaded tree you can **Update** it in place, or **Save as a new tree**. The best match (most matching lives) is chosen automatically. |
| **New tree** | No row matches an existing tree | A name is suggested from the file name; **Create and open tree** builds and switches to it. |

The **built-in demo archive is read-only**. A partial match against it offers to build a new tree from the demo data plus your changes; the built-in archive is never rewritten.

When updating an uploaded tree, non-empty cells overwrite the matching person's fields, while blank cells leave existing details alone. New rows are appended as new lives. Download any tree as CSV before clearing browser data.

### Starting without a family file

At the top of the upload area, the panel offers two downloads:

- **Download CSV template** — `family-tree-template.csv` with the full header row and nothing else. Add one row for each person, save as `.csv`, then upload it. Only `name` must be filled in; leave any other cell blank if you do not know it. The same file is in the repository at [`examples/family-tree-template.csv`](examples/family-tree-template.csv).
- **Example family** — `examples/example-family.csv`, a made-up 20-person tree that shows every column filled in, including parents, places and a family line.

Both files open in Excel, Numbers, Google Sheets or any text editor. Keep the header row unchanged; the column names below are all accepted.

### CSV columns

Only **`name`** is required. Header names are case-insensitive, and common aliases such as `full name`, `born`, `died`, `father_name`, `birth place` and `branch` are accepted.

| Column | Meaning |
| --- | --- |
| `id` | Optional stable row id. Exported files include it, so re-importing a downloaded tree matches every row directly and stays identical. |
| `name` | Required display name. |
| `birth_surname`, `relation`, `group`, `direct`, `living` | Optional details shown in profiles, search and filters. `direct` and `living` accept `yes`/`no` (or `true`/`false`). |
| `birth_year`, `death_year`, `birth_date`, `death_date` | Years drive matching, the timeline and lifespans. Dates are kept as display text. |
| `birth_place`, `death_place` | Town, county or country labels. Known places from the demo archive are found by name. Add `birth_lat`/`birth_lon` and `death_lat`/`death_lon` to put a new place on the atlas. Unlocated labels stay in profiles and are reported as a note. |
| `father`, `mother` | Parent names. A link is made only when the value matches exactly one other person. |
| `father_id`, `mother_id` | Parent ids from the `id` column, tried before names. |
| `side` or `branch` | Family line. Ashdown, Briarwood, Calder and Dunmore reuse the demo archive's colours; any other name creates a new colour. Blank or “Wider archive” uses the wider-archive colour. |

Street-level text inside place cells is trimmed to a town or county before import, so no street address is stored or shown.

### GEDCOM files

GEDCOM files are read directly into the same tree model. A parent link is made only from a `FAM` record that names a husband or wife and a child; spouses and marriages come only from the same `FAM` records. No link is guessed.

| GEDCOM | What the app keeps and shows |
| --- | --- |
| `INDI` / `NAME` | Display name and birth surname. `GIVN`, `NPFX`, `NSFX`, `NICK` and a married `NAME` are kept as extra name details. |
| `SEX` | Shown in the profile as Male, Female or the recorded value. |
| `BIRT`, `DEAT`, `CHR` | Dates, places and map coordinates (`PLAC`/`MAP`/`LATI`/`LONG` or `ADDR` city, state and country). `CAUS` and `AGE` are kept as facts. |
| `BURI`, `RESI`, `OCCU`, `EDUC`, `RELI`, `CENS`, `PROB`, `WILL`, `EMIG`, `IMMI`, `GRAD`, `RETI`, `EVEN`, `FACT` and other tags | Kept as dated facts with place: label, value, date and place. |
| `NOTE` (inline or shared) | Kept with the person and shown as notes in the profile. |
| `SOUR` (inline or shared) with `PAGE`, `TEXT`, `TITL`, `AUTH`, `PUBL` | Kept with the person and shown as sources in the profile. |
| `FAM` (`HUSB`, `WIFE`, `CHIL`, `MARR`, `DIV`, `ENGA`, `MARB`, `MARC`) | Parent-child edges, and spouse rows with the event date and place. |

These extra details appear in the profile under **From the GEDCOM record** and in **Spouses** inside Documented family. They are also searchable. GEDCOM has no family-line branch field, so imported lives start in the Wider archive; use a CSV for branches. UTF-8, UTF-16 and Windows-1252 files are read; ANSEL files import with a warning about accents. The same limits apply: 20,000 lives and 8 MB per file.

### Editing a record

Open any person in an uploaded tree and choose **Edit record** in the profile footer. The editor can change every field:

- Name, birth surname, relation, family group, family line, living and direct-line flags.
- Birth and death years, date labels, places and optional map coordinates.
- Father and mother (chosen from the people in the tree; self-links and loops are refused).
- Spouses with event type, date and place (kept symmetrical on both people).
- For GEDCOM trees: given name, prefix, suffix, known-as name, married name, sex, facts, notes and sources.

Saving updates the tree in IndexedDB, rebuilds places, parent links, branch counts, search data and the 3D layout, then reloads the app with a notice. **The built-in demo archive stays read-only**: the editor is only offered in uploaded trees, and a profile there says so.

### How matching and saving work

- Rows are matched by **name plus birth year and death year**, then name plus one year, then name alone only when both years are blank. Ties are settled by place, surname and group; an unresolved tie is left unmatched rather than guessed. Each existing person can be matched only once.
- A row exported from a tree carries its old `id`; that id is used as a hint only when the name and any recorded years still agree.
- Parent links come only from explicit values. A missing, ambiguous or self-referencing parent is left unlinked and reported as a note.
- Exact duplicate rows inside one file are skipped with a note, unless they carry different explicit `id` values.
- Limits: **20,000 rows and 8 MB per file**. Larger files are refused with a message.
- Uploaded trees are saved in **IndexedDB** in this browser (`everline-trees`). The active tree id is kept in `localStorage` under `everline.activeTreeId`. IndexedDB data stays on this device and is not synced or uploaded; clearing site data removes uploaded trees.
- Deleting a tree asks for inline confirmation. Deleting the active tree returns you to the built-in archive.
- Uploaded trees have no written stories; the Stories view explains that and links back to the constellation and people index.

## Appearance and display settings

A gear button in the top bar (just left of Search) opens the **Appearance** dialog. Choices are saved in `localStorage` under `everline.settings` and apply to this browser only. The dialog footer shows the app version, the Beta flag and the logo.

| Setting | Options | Effect |
| --- | --- | --- |
| **Theme** | Dark, Light, Auto | Dark is the original midnight sky. Light is a warm-paper theme with deep ink. Auto follows the device's colour scheme and updates live when the system changes. |
| **Accent colour** | Gold, Rose, Violet, Sage | Recolours highlights, links, primary buttons, focus rings, period markers and the constellation threads. Family-line colours never change. |
| **Motion** | Follow device, Full motion, Reduced | Reduced stops drifting stars, fades, transitions and auto-rotation. |

A small inline script in `index.html` applies the saved theme, accent and motion to `<html>` before first paint, so the wrong theme never flashes on load. Every colour in the stylesheets is a CSS custom property, and JS-drawn visuals (the timeline canvas, the 3D constellation) follow the same tokens and settings.

## Accessibility

- A **Skip to content** link is the first focusable element.
- `/` opens search from any view. `Escape` closes search, a profile, the editor, the welcome dialog or the Family trees panel, and focus returns to the trigger. Focus stays inside each dialog while it is open.
- The constellation has a full alternative in **People**; nothing is available only by colour or animation.
- Branch names are always written beside their colour swatches.
- All interactive SVG markers and 3D picking are duplicated by keyboard-accessible buttons, lists and profile links.
- The **Motion** setting (or `prefers-reduced-motion`) removes reveal, pulse, auto-drift and CSS transition animations and shortens camera flights.
- The layout works at 390 px with a touch navigation dock, tap targets and pinch/drag map and constellation support.

## Security and privacy

- **No network at runtime.** Fonts, map geometry and data are bundled. The app makes no analytics, telemetry or third-party requests.
- **Strict Content-Security-Policy** in `index.html` and on every Electron response: scripts and styles only from the app (`'unsafe-inline'` is needed for the inline theme script and Vite's injected styles), images only from the app or data URLs, connections only to the app itself, and no framing, plugins or form posts.
- **Electron hardening** in `electron/main.cjs`: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, `webviewTag: false`, all permission requests denied, `will-navigate` and `setWindowOpenHandler` block non-app URLs, and `app://` files are resolved inside `dist` only (path traversal returns 404). The preload script exposes nothing.
- **Upload limits**: 8 MB and 20,000 lives per file. All upload parsing happens in the browser; nothing is sent anywhere. Street-level place text is trimmed before import.
- **Rendering safety**: React escapes all imported text (names, notes, sources, places); no `innerHTML`, `eval` or dynamic script is used. External story links open with `rel="noopener noreferrer"`, and only `http(s)` links are opened.
- **Local storage**: trees live in IndexedDB, settings and tree choice in `localStorage`. IndexedDB data is not encrypted; it is readable by anyone using this device profile.
- `npm audit` reports **0 known vulnerabilities** with the current dependencies.
- **Private family files are not committed**: every `*.csv`, `*.ged` and `*.gedcom` file is listed in `.gitignore`. The only committed CSV files are `examples/example-family.csv` (a made-up sample family) and `examples/family-tree-template.csv` (an empty header row).
- **No real family data is included**: `src/data/archive.json` is generated from a fictional seed by `scripts/build-demo-data.mjs`. `src/data/land.json` holds world country outlines only.

## Design and architecture

**Stack:** TypeScript 6 (strict), Vite 8, React 18, Electron 45, Three.js 0.170 with `OrbitControls`, `d3-geo`, `d3-selection`, `d3-zoom`, and locally bundled fonts through `@fontsource`. No map tiles, CDN, analytics or network requests are needed at runtime.

All app code in `src/` is TypeScript (`.ts` and `.tsx`). Shared data shapes — people, places, branches, stories, datasets, tree metadata, settings and GEDCOM records — live in `src/lib/types.ts`. `tsconfig.json` uses `strict: true`.

```
index.html                  page shell, title, favicon, CSP
public/logo.svg             app logo and emblem
public/favicon.svg          local mark
build/icon.png              desktop app icon (rendered from logo.svg)
build/icon.icns             macOS app icon (with transparent margin for the macOS icon grid)
build/icon.ico              Windows app icon
build/installer.iss         Inno Setup script for the Windows installer
electron/main.cjs           Electron main process, app:// bundle server, security rules
electron/preload.cjs        empty preload (nothing exposed to the page)
scripts/build-demo-data.mjs deterministic fictional demo dataset builder
scripts/electron-dev.mjs    starts Vite, then opens the desktop window
scripts/package.mjs         packages the desktop app with @electron/packager
scripts/make-dmg.sh         builds the macOS disk image (Everline-macos.dmg)
scripts/make-installer.ps1  builds the Windows installer (Everline-Setup.exe)
scripts/fix-plist-imports.mjs postinstall fix so the packaging tools use the patched plist 6
tsconfig.json               TypeScript config (strict, bundler resolution, no emit)
docs/screenshots/           screenshots used in this README
examples/example-family.csv      made-up sample family offered by the Example family button
examples/family-tree-template.csv CSV header row only, offered by the Download CSV template button
src/
  data/archive.json         generated demo dataset (~1.6 MB, includes map outlines)
  data/land.json            world country outlines (map geography only)
  lib/types.ts              shared data model: Person, Place, Branch, Story, Dataset, TreeMeta, Settings, GedRecord
  lib/archive.ts            active tree hydration, indexes, search, period helpers, relatives
  lib/csv.ts                CSV parsing, matching, merging, record editing, layout, export, template
  lib/gedcom.ts             GEDCOM parsing (names, events, notes, sources, families, spouses)
  lib/treeStore.ts          IndexedDB tree storage, active tree, flash messages, built-in data
  lib/settings.ts           theme, accent and motion settings
  lib/version.ts            reads the app version and Beta flag from package.json
  lib/constellationEngine.ts  Three.js scene, shaders, picking, camera flights, dark/light palettes
  lib/hooks.ts              media query, element size and reduced-motion helpers
  main.tsx                  boot: load the active tree, hydrate the archive, render the app
  App.tsx                   shared state, routing, tree and appearance panels, flash toast
  components/               top bar, search overlay, profile panel, person editor, tree manager,
                            welcome dialog, settings panel, ornaments, icons
  views/                    Home, Constellation, Atlas, Timeline, People, Stories
  styles/                   theme tokens, one stylesheet per view, trees.css, editor.css, settings.css
```

### How it works

- **Dynamic trees.** `src/main.tsx` loads the active tree from IndexedDB (falling back to the built-in archive), calls `hydrateArchive(data)` so every view and index sees the active tree, then renders the app. Switching, creating or updating a tree stores the new active id and reloads the page; a session flash message explains what happened.
- **Deterministic layouts.** New trees get a spring/repulsion layout for connected trees up to about 460 lives and a seeded sampled layout for larger trees. Parent links, place counts, branch counts, eras and year spans are recomputed from the final people list. The constellation frames small trees to their own bounds.
- **The constellation.** One WebGL `THREE.Points` draw call renders all life nodes and 1,100 background stars; parent-child links are one `LineSegments` call. Time runs along the X axis. Documented links light up; the wider archive sits in unconnected spiral arms. If WebGL is unavailable, the view explains that and points to People and Stories instead of failing silently.
- **The atlas.** A local world map is drawn from the country outlines in `src/data/land.json` with `d3-geo` Equal Earth projection. Markers cluster at low zoom and split as you zoom in. The **Journeys** lens draws a line only where both places are recorded and states that it does not prove a journey.
- **The timeline.** A canvas draws a birth histogram and one thread per dated life. A life with a birth year but no death year is drawn to where the record ends and marked separately; no death date is invented.
- **Profiles.** Each profile shows an editorial headline, lifespan bar, mini journey map, a small relationship constellation, documented parents, children and derived siblings, shared stories and next steps. A sibling link appears only when two people share a recorded parent. A life is counted as living only when the record marks it living and has no death year.
- **Branch colours.** Colours follow only the branch field: Ashdown `#E8B56A`, Briarwood `#E17C5B`, Calder `#79A7FF`, Dunmore `#6FD1BD`, Wider archive `#8E93B8`. Colours are the same in every view.

## The demo dataset

`src/data/archive.json` is built by `scripts/build-demo-data.mjs` with a fixed seed. It contains:

- **429 fictional lives** born between 1698 and 2006, in four invented family lines (Ashdown, Briarwood, Calder, Dunmore) plus a wider archive of 254 unlinked lives.
- **175 connected lives** joined by 228 recorded parent links, 25 mapped places, 64 living people and 8 fictional stories.
- A precomputed 3D layout, place totals, branch colours and groups in the same format that uploaded trees use.

Every name, date, place and story is made up. The only real-world content is the country outlines in `src/data/land.json` (public geography, used for the map) and the names of real towns and cities used as places.

```bash
npm run data
```

This regenerates `src/data/archive.json` from `src/data/land.json`. Edit `scripts/build-demo-data.mjs` if you want a different demo family.

## Accessibility

Everline aims at **WCAG 2.2 Level AA**. The public statement is in the app at `#/accessibility` and is linked from the footer. It records the current status as **partially compliant**: automated axe-core checks pass on the tested views and dialogs, but screen reader testing and a full manual keyboard walkthrough are still pending. Known limitations are listed there and in [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md), the developer guide.

```bash
npm run preview   # in one terminal
npm run a11y      # in another: axe-core in headless Chrome across routes, panels, light and dark themes, plus 320px reflow
```

## Versioning

The app version lives in one place: `package.json` (`"version": "0.1.5"`, `"beta": true`). `src/lib/version.ts` reads it and shows it in the Appearance dialog, the welcome dialog, the site footer and the Electron About panel.

## Checks performed

The build and the following checks were run against the app. They are listed so you know what was actually seen.

- `npm run typecheck` (`tsc --noEmit`, TypeScript 6 strict) passes with 0 errors; `npm run build` runs it before Vite and succeeds. The app is a static bundle with no external runtime dependencies.
- `npm run lint` passes with 0 errors and 0 warnings (ESLint 10, JavaScript and TypeScript recommended rules plus the classic React hook rules).
- `npm audit` reports 0 vulnerabilities.
- `FA_SMOKE=1 electron .` loaded the production bundle in a hidden Electron window with the root rendered, the welcome dialog visible, the logo loaded, and no console errors.
- Screenshots in `docs/screenshots/` were captured from the production build in headless Chrome at 1440 × 900 with WebGL software rendering.
- CSV and tree checks: exporting the built-in archive and re-importing reports **identical**; a subset reports already-held; adding a life and changing a place reports a partial match; a unique file reports new. Browser checks uploaded a CSV, re-uploaded it (identical), re-uploaded a subset (already held), updated a tree in place, downloaded it as CSV and re-uploaded it (identical), created a read-only copy of the built-in archive with a new life, and deleted trees.
- GEDCOM: a sample file with a shared note, a shared source, occupations, residences, a burial, a marriage and two same-name children was parsed and merged in Node: names, facts, notes, sources, parent edges and two-way marriage rows were all present, and re-importing the same file reported identical. UTF-16 decoding was checked separately.
- Record editing: Node checks of `updatePersonRecord` changed name, relation, group, parents, places, GEDCOM notes and facts, and spouses; it refused an empty name, a bad year and a parent loop, and kept marriage links symmetrical on both people.

### Limits and not yet checked

- Firefox and Safari were not tested. The page has not been tested with a screen reader; it was checked for keyboard order, labels and text alternatives.
- The renderer controls were not clicked through in a real desktop window; the desktop check was the hidden smoke test only. Installers are built by the release workflow (`.dmg` and `Setup.exe`), and there is no auto-update.
- The record editor and GEDCOM upload were verified in Node and by build, not clicked through in a browser. Check them visually if you use them.
- The built-in dataset and world geometry load as one bundle (about 520 KB gzipped including the app chunk). The first load is a little heavy, but it keeps the map and constellation fully local.
- Uploaded trees live in this browser profile only; they are not encrypted, synced or backed up. Layout for large uploaded trees (over about 460 connected lives) is an approximate sampled force layout. Matching year corrections for the same name require at least one matching year; a row with a different name is always a new life.

## License

[MIT](LICENSE) © Alex Hardiment
