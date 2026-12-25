# LeelKit

LeelKit is a set of 10 browser tools for PDFs and images. Every tool runs inside the browser tab. Files never leave the device, and the app has no accounts, ads or analytics.

LeelKit builds two targets from one codebase in `clean-app/`:

- a static web app with an offline service worker, for GitHub Pages or any static host
- a Chrome Manifest V3 extension that declares no permissions

## Tool categories

| Category | Tools |
|---|---|
| PDF | Compress PDF, Organize PDF, Edit and Sign PDF, Images to PDF, Convert from PDF, Protect PDF |
| Images | Convert and Compress Images, Edit Image, Combine Images, Image Metadata |

A tool belongs here only if it handles a private file and does the job at least as well as the free app people already have. Calculators, developer utilities, audio and video editing, and Office conversion were removed for that reason.

The interface is in English and Indonesian.

## How tools and modes are organized

Each slug in a batch file under `clean-app/src/tools/<category>/batch-*.ts` is a mode. `clean-app/src/tools/groups.ts` joins the 71 modes into 10 tools in 2 categories.

- The sidebar, home page, category pages and search list tools, not modes.
- A tool splits its modes into sections. The tool page shows a tab for each section, and a picker for the modes in the open section.
- 23 modes are presets: another mode already does the same job. The tool page does not list them. `/tools/png-to-jpg/` still opens the image converter with JPG selected, and search still finds it.
- Every mode keeps its URL.
- Favorites and recent tools saved under a mode slug move to the tool that holds the mode.
- To add a mode, register the slug in a batch file, then add it to a section in `groups.ts`, or to `PRESETS` if another mode already does its job.
- Tool names are under `toolGroups` in `en.json` and `id.json`. Section names are under `toolSections`.
- Text inside a tool screen goes through `tx('English text')`. Its Indonesian translation is in `src/i18n/ui/id.json`, with the English text as the key. A unit test fails when a translation is missing.
- A tool offers its result to other tools with `useOfferResult`. `ContinueBar.tsx` lists the tools a result can go to.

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

The build downloads PDF.js files from npm.

## Checks and tests

Run every check, both builds and all tests with one command. It takes about two minutes:

```bash
npm run check
```

| Part | What it confirms |
|---|---|
| `check:types` | The code has no type errors |
| `check:rules` | Folders import only what they may, nothing connects to another server, comments are approved, and text has no banned words or dashes |
| `check:lint` | No common React and JavaScript mistakes |
| `check:catalog` | Every page in `specs/routes.json` is registered, and `groups.ts` lists it exactly once |
| `check:i18n` | The Indonesian texts have the same keys and placeholders as the English |
| `test:unit` | The engines work, also with hundreds of random inputs |
| `test:e2e` | Every tool mode works in a real browser, and its saved file has the right content |

`test:e2e` needs both builds first. The unit test for the PDF.js worker needs `npm run stage:pdfjs`.

Use one or more tools in a browser and save pictures of them:

```bash
npm run show pdf-merge image-convert
```

## Deploy to GitHub Pages

`.github/workflows/deploy-pages.yml` builds, tests and deploys on every push to `main`. In the repository settings, set Pages to deploy from GitHub Actions.

Any repository name works. The workflow reads the base path from the Pages configuration, so a repository named `leelkit` is served at `<user>.github.io/leelkit/` and a repository named `<user>.github.io` at the domain root.

## Offline use

The service worker caches the app shell on the first visit, about 0.4 MB. Each tool is cached the first time it is opened. Settings has a "Download all tools" button that caches every tool, about 7 MB. A new deploy uses a new cache name and deletes the old cache.

## Privacy and security

- The tools make no network requests.
- A Content-Security-Policy in `index.html` allows scripts only from the site itself and blocks `eval`.
- HTML taken from user files passes through DOMPurify before display.
- The app keeps preferences in `localStorage` under `tb_*` keys. Settings has a button that deletes them.

## Project layout

```text
clean-app/
├── ext/        Chrome extension manifest and background worker
├── public/     Icons, web app manifest; the build stages pdfjs/ here
├── scripts/    Asset staging, prerender and service worker generation, catalog and i18n checks, extension packaging
├── specs/      Route list, locale codes, tool catalog
├── src/        React app: components, engines, i18n, state, tools, utils
└── tests/      Vitest unit tests and Playwright browser tests
```

## License

MIT. See [LICENSE](./LICENSE).
