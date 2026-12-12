# LeelKit

LeelKit is a set of 118 browser tools for images, PDFs, data, code, files, audio, video, security and LaTeX. Most tools have several modes, 549 in total, such as the PNG to JPG and WebP to PNG modes of the image format converter. Every tool runs inside the browser tab. Files never leave the device, and the app has no accounts, ads or analytics.

LeelKit builds two targets from one codebase in `clean-app/`:

- a static web app with an offline service worker, for GitHub Pages or any static host
- a Chrome Manifest V3 extension that declares no permissions

## Tool categories

| Category | Examples |
|---|---|
| Images | Format conversion, compression, crop, filters, redaction, EXIF removal, device mockups |
| PDF | Merge, split, organize, compress, redact, sign, watermark, password protect, DOCX/HTML/Markdown/PPTX/XLSX to PDF |
| Data | JSON and CSV workbenches, schema validation, diffs, charts, SQL conversion, statistics |
| Developer | Encoders, formatters, regex tester, JWT tools, CIDR calculators, request code generators, sandboxed playgrounds |
| Text | Counters, extractors, diffs, Markdown editor with KaTeX, LaTeX editor using BusyTeX WebAssembly |
| Design | Color converters, WCAG contrast checker, color blindness simulator, CSS and SVG generators, font inspector |
| Files | ZIP browser and creator, hex viewer, file type detection, duplicate finder, batch renamer |
| Utilities | Unit converters, calculators, loan and investment calculators, timers, QR codes, barcodes |
| Media | Web Audio pitch, tempo, trim, normalize, spectrogram, synths, and Canvas/MediaRecorder video tools |
| Business | Invoices, quotes, receipts, purchase orders, expense reports, margin and ROI calculators |
| Security | AES-256-GCM encryption with PBKDF2-SHA256, RSA/ECDSA/Ed25519/SSH key generators, TOTP, password generator |
| Social | Platform-sized graphic makers, caption formatters, thread splitter |

The interface has 22 languages. Arabic and Urdu switch the layout to right to left.

## How tools and modes are organized

Each slug in a batch file under `clean-app/src/tools/<category>/batch-m*.ts` is a mode. `clean-app/src/tools/groups.ts` joins modes that work on the same input into one tool. For example, the JSON Studio tool holds JSON formatting, validation, minifying, diffing and conversion, which used to be split across the Data and Developer categories.

- The sidebar, home page, category pages and search list tools, not modes.
- A tool page shows a tab for each mode. Each mode renders its own component.
- Every mode keeps its URL, so `/tools/png-to-jpg/` opens the image format converter with the PNG to JPG tab selected.
- Search matches mode names and keywords, and opens the matching tab.
- Favorites and recent tools saved under a mode slug move to the tool that holds the mode.
- To add a mode to a tool, register the slug in a batch file and add it to the tool's `modes` list in `groups.ts`. A slug in no group is a tool on its own.
- A group can set an English `name` and `shortDesc`. Other languages show the translated name of the group's parent mode.

## Build and run

Run every command from `clean-app/` with Node.js 22.

```bash
cd clean-app
```

```bash
npm ci
```

Start the dev server:

```bash
npm run dev
```

Build the web app into `clean-app/dist-web/`. Set `SITE_ORIGIN` to the public URL so canonical links and preview images point at your site. When the site is served from a subpath, set `BASE_PATH` to that path:

```bash
BASE_PATH=/leelkit/ SITE_ORIGIN=https://example.github.io/leelkit npm run build:web
```

Build and package the Chrome extension into `clean-app/leelkit-ext.zip`:

```bash
npm run package:ext
```

The build downloads PDF.js files from npm and TeX Live bundles from `packages.siglum.org`. The TeX download checks each file against a SHA-256 hash from that host's `runtime.json`.

## Checks and tests

```bash
npm run check:progress
```

```bash
npm run check:i18n
```

```bash
npm run test:unit
```

```bash
npm run test:e2e
```

`check:progress` confirms every slug in `specs/routes.json` is registered, every mode in `groups.ts` exists, and no mode is in two groups. `check:i18n` confirms all 22 locale files have the same keys and placeholders. The unit test for the TeX worker needs `npm run build:web` or `npm run stage:tex` first.

## Deploy to GitHub Pages

`.github/workflows/deploy-pages.yml` builds, tests and deploys on every push to `main`. In the repository settings, set Pages to deploy from GitHub Actions.

Any repository name works. The workflow reads the base path from the Pages configuration, so a repository named `leelkit` is served at `<user>.github.io/leelkit/` and a repository named `<user>.github.io` at the domain root.

## Offline use

The service worker caches the app shell on the first visit, about 0.6 MB. Each tool is cached the first time it is opened. Settings has a "Download all tools" button that caches every tool, about 12.5 MB. A new deploy uses a new cache name and deletes the old cache.

## Privacy and security

- The tools make no network requests, except the API request tester, which sends a request only when the user presses Send.
- A Content-Security-Policy in `index.html` allows scripts only from the site itself and blocks `eval`.
- User HTML, Markdown and SVG pass through DOMPurify before display.
- The HTML/CSS/JS playground runs in a sandboxed iframe without same-origin access.
- The app keeps preferences in `localStorage` under `tb_*` keys and optional LaTeX project data in the `leelkit-local-db` IndexedDB database. Settings has a button that deletes both.

## Project layout

```text
clean-app/
├── ext/        Chrome extension manifest and background worker
├── public/     Icons, web app manifest, sandboxed playground page; the build stages pdfjs/ and tex/ here
├── scripts/    Asset staging, prerender and service worker generation, catalog and i18n checks, extension packaging
├── specs/      Route list, locale codes, tool catalog
├── src/        React app: components, engines, i18n, state, tools, utils
└── tests/      Vitest unit tests and Playwright browser tests
```

## License

MIT. See [LICENSE](./LICENSE).
