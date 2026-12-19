# LeelKit

LeelKit is a set of 43 browser tools for images, PDFs, data, code, files, audio, video, security and LaTeX. Most tools have several modes, 549 in total, such as the compress and resize modes of the PDF and image tools. Every tool runs inside the browser tab. Files never leave the device, and the app has no accounts, ads or analytics.

LeelKit builds two targets from one codebase in `clean-app/`:

- a static web app with an offline service worker, for GitHub Pages or any static host
- a Chrome Manifest V3 extension that declares no permissions

## Tool categories

| Category | Tools |
|---|---|
| Images | Convert and Compress Images, Edit Image, Combine, Split and Compare, Image Details, GIF Maker, Screenshot Mockups, Icons and Image Makers, Social Posts |
| PDF | Compress PDF, Organize PDF, Edit and Sign PDF, Convert to PDF, Convert from PDF, Protect PDF, View and Check PDF |
| Audio and video | Audio Editor, Video Editor, Recorder, Sound Generator |
| Text and data | Text Tools, Markdown Editor, LaTeX Editor, JSON and YAML, CSV and Tables |
| Everyday and business | Calculator, Unit Converter, Money Calculator, Invoices and Documents, Dates and Time, QR Codes and Barcodes, Everyday Extras |
| Files and security | File Tools, Encrypt and Decrypt, Passwords and Codes |
| Developer | Encode and Decode, Code Tools, Web and Network, Tokens and Hashes, Regex Tester, Command Helpers |
| Design | Colors, CSS Generator, SVG Tools |

The interface is in English and Indonesian.

## How tools and modes are organized

Each slug in a batch file under `clean-app/src/tools/<category>/batch-m*.ts` is a mode. `clean-app/src/tools/groups.ts` joins the 549 modes into 43 tools in 8 categories.

- The sidebar, home page, category pages and search list tools, not modes.
- A tool splits its modes into sections. The tool page shows a tab for each section, and a picker for the modes in the open section.
- 91 modes are presets: another mode already does the same job. The tool page does not list them. `/tools/png-to-jpg/` still opens the image converter with JPG selected, and search still finds it.
- Every mode keeps its URL. The old category pages `/data/`, `/business/`, `/security/` and `/social/` open the category that now holds their tools.
- Favorites and recent tools saved under a mode slug move to the tool that holds the mode.
- To add a mode, register the slug in a batch file, then add it to a section in `groups.ts`, or to `PRESETS` if another mode already does its job.
- Tool names are under `toolGroups` in `en.json` and `id.json`. Section names are under `toolSections`.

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

`check:progress` confirms every slug in `specs/routes.json` is registered, and that `groups.ts` lists every slug exactly once. `check:i18n` confirms the Indonesian locale file has the same keys and placeholders as English. The unit test for the TeX worker needs `npm run build:web` or `npm run stage:tex` first.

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
