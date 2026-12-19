# Compress PDF: next steps

Phase 1 (the engine) is done and deployed. Results are in `scripts/bench/RESULTS.md`.
This note lists what is left, in order, with what the code already provides.

## Before starting phase 2

- Image, JPEG and zlib work runs in `native/kernel.wasm`. See `native/README.md` before
  changing it. `scripts/bench/browser/run.mjs` measures the tool in Chrome, and its
  `--against` option alternates with an older build so both meet the same clock speed.
- The tool description in `src/i18n/tools/m9_3.json` and `src/i18n/locales/id.json`
  still says "150 or 96 DPI". Recommended now keeps images up to 300 DPI and picks
  each image's quality; Strong caps at 100 DPI. Update both locales, then run
  `npm run check:i18n`.
- iLovePDF quality scores are known only for 07 CMYK (43 dB). With iLovePDF's
  PSNR per file, the levels in `src/engines/pdf-compress/levels.ts` can be tuned
  for equal quality instead of size alone.

## Phase 2: target size, MRC, grayscale, cleanup

- Target size: binary search on `targetPsnr` (and the DPI cap) over one decoded
  copy of the document, with a quality floor. `compressDocument` in
  `src/engines/pdf-compress/engine.ts` already takes `targetPsnr`, `dpi` and
  `quality` overrides; cache the decoded images between runs.
- Files 02, 03, 08, 18, 22 and 23 come out well under iLovePDF's size. Target
  size is the way to spend that margin on quality.
- MRC for color scans: a JBIG2 or G4 text mask (`jbig2.ts`, `ccitt.ts`) over a
  low-resolution JPEG background.
- Grayscale: `ImageOptions.grayscale` exists in `images.ts`; add the UI option.
- Cleanup checkboxes: `src/engines/pdf-compress/cleanup.ts` has thumbnails and
  PieceInfo (on) and XMP metadata (off). Add the rest (JavaScript, embedded
  files, form fields, links, bookmarks), all off by default, and report bytes
  saved per item.
- Unit test for the target-size search.

## Phase 3: unlimited batch

- Queue with drag and drop, file picker and folder picker.
- Worker pool sized by `min(hardwareConcurrency - 1, memory cap)`. The worker
  protocol in `protocol.ts` already tags every message with a job id.
- Streaming ZIP to OPFS with fflate, so a 2 GB batch does not hold everything in memory.
- Folder in and folder out with the File System Access API.
- Per-file status, pause, resume, cancel, retry, "apply to all".
- Measure: 500 files and one 300 MB file, peak memory under 1.5 GB.
- Unit test for the batch queue.

## Phase 4: audit, preview, auto, PWA

- Space audit: bytes per category (images, fonts, content, structure) before and after.
- Before and after split preview with zoom to 400%.
- Auto mode as the default preset.
- Offline: precache the WASM files (`kernel`, `harfbuzz-subset`) and the `compress.worker` chunk in the service worker that
  `scripts/prerender-shells.mjs` generates, and show an "Available offline" badge.

## Known limits to keep in mind

- CFF and Type 1 fonts are not subset (TrueType only).
- Separation, DeviceN, Lab and JPEG 2000 images are re-rendered through pdf.js as RGB.
- The benchmark scorer (poppler at 100 DPI) penalizes images whose size is not an
  exact multiple of the render size. This is why Recommended keeps scans at native resolution.
