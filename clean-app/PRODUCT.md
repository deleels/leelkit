# Product

## Platform

web

## Users

Students and office workers. They open LeelKit to finish one document task: merge, compress or sign a PDF, or convert or shrink an image. They often work on laptops and on shared school or office machines, where installing desktop software or uploading files to a third-party site is not allowed or not trusted.

## Product Purpose

LeelKit is a set of 10 browser tools with 71 modes, for PDFs and images. Every tool runs inside the browser tab. Success means a user finds the right tool, finishes the task, and downloads the result without creating an account or sending a file anywhere.

## Positioning

Files never leave the device. The app has no accounts, ads or analytics, and works offline through a service worker. Upload-based converter sites cannot make that claim.

## Operating Context

- A static web app for GitHub Pages or any static host.
- Tools are grouped in 2 categories: PDF and Images.
- A tool page shows one tab per section, and a picker for the modes in a section. Every mode keeps its own URL, such as `/tools/png-to-jpg/`. Modes that repeat another mode are not listed.
- Navigation: header, home page, footer, category pages and search. Favorites and recent tools share one page, Your tools, and are stored locally.

## Capabilities and Constraints

- The interface is in English and Indonesian. Layouts must fit Indonesian strings, which run longer than English.
- Heavy work runs in WebAssembly and workers: pdf.js, the compression kernel and Canvas.
- The security policy in `index.html` allows only self-hosted scripts and fonts. No remote fonts or CDNs.
- Undecided: whether light and dark themes both stay, whether the LeelKit name and logo stay, and the formal accessibility target. The user did not mark these as binding.

## Brand Commitments

- Name in use: LeelKit. Logo files: `public/logo.png`, `public/icons`.
- The overhaul replaces the current neo-brutalist look. The old look is evidence of what to move away from, not a base to polish.

## Evidence on Hand

- Real tool catalog and copy: `src/tools/`, `src/tools/groups.ts`, locale files `en.json` and `id.json`.
- No testimonials, user counts, press or benchmarks exist. Do not invent them.

## Product Principles

1. The task comes first. A user who arrives with a file reaches the right tool and the drop zone in as few steps as possible.
2. Privacy is shown by the mechanism, not claimed with badges: no upload step, no account prompt, local processing.
3. One tool, many modes. Grouped modes share one input and one page instead of splitting into near-duplicate tools.
4. Both languages are first-class. No layout assumes English string length.
5. It works where users are: offline, on shared machines and on phones.
