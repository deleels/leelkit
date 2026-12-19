# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Students and office workers. They open LeelKit to finish one document task: merge or compress a PDF, convert an image, fill an invoice, clean a spreadsheet, or compile LaTeX. They often work on laptops and on shared school or office machines, where installing desktop software or uploading files to a third-party site is not allowed or not trusted.

## Product Purpose

LeelKit is a set of 43 browser tools with 549 modes, for images, PDFs, data, code, files, audio, video, security and LaTeX. Every tool runs inside the browser tab. Success means a user finds the right tool, finishes the task, and downloads the result without creating an account or sending a file anywhere.

## Positioning

Files never leave the device. The app has no accounts, ads or analytics, works offline through a service worker, and ships as a Chrome extension that declares no permissions. Upload-based converter sites cannot make that claim.

## Operating Context

- Two build targets from one codebase in this folder: a static web app for GitHub Pages or any static host, and a Chrome Manifest V3 extension.
- The extension icon opens the full app in a new tab (`ext/background.js`). There is no popup today.
- Tools are grouped in 8 categories: Images, PDF, Audio and video, Text and data, Everyday and business, Files and security, Developer, Design.
- A tool page shows one tab per section, and a picker for the modes in a section. Every mode keeps its own URL, such as `/tools/png-to-jpg/`. Modes that repeat another mode are not listed.
- Navigation: sidebar, home page, category pages and search. Favorites and recent tools share one page, Your tools, and are stored locally.

## Capabilities and Constraints

- The interface is in English and Indonesian. Layouts must fit Indonesian strings, which run longer than English.
- Heavy work runs in WebAssembly and workers: pdf.js, BusyTeX for LaTeX, Web Audio, Canvas and MediaRecorder.
- The extension CSP allows only self-hosted scripts and fonts. No remote fonts or CDNs.
- Binding constraint from the overhaul brief: the UI must work at Chrome extension popup size.
- Open decision: whether the extension gains a popup (for example a launcher with search and recent tools) or keeps opening a full tab. The popup-size constraint applies either way.
- Undecided: whether light and dark themes both stay, whether the LeelKit name and logo stay, and the formal accessibility target. The user did not mark these as binding.

## Brand Commitments

- Name in use: LeelKit. The extension is listed as "LeelKit Offline". Logo files: `public/logo.png`, `public/icon.svg`.
- The overhaul replaces the current neo-brutalist look. The old look is evidence of what to move away from, not a base to polish.

## Evidence on Hand

- Real tool catalog and copy: `src/tools/`, `src/tools/groups.ts`, locale files `en.json` and `id.json`.
- No testimonials, user counts, press or benchmarks exist. Do not invent them.

## Product Principles

1. The task comes first. A user who arrives with a file reaches the right tool and the drop zone in as few steps as possible.
2. Privacy is shown by the mechanism, not claimed with badges: no upload step, no account prompt, local processing.
3. One tool, many modes. Grouped modes share one input and one page instead of splitting into near-duplicate tools.
4. Both languages are first-class. No layout assumes English string length.
5. It works where users are: offline, on shared machines, and in the narrow extension viewport.
