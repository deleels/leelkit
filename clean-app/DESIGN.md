---
name: LeelKit
description: Private file tools on a sheet of paper that lies on a painting.
colors:
  ground: "#fbefe2"
  ground-pdf: "#f6d8cb"
  ground-images: "#d3e4e3"
  sheet: "#fdf6ea"
  surface: "#fffdf9"
  ink: "#301f2d"
  ink-muted: "#604e5b"
  accent: "#301f2d"
  accent-soft: "#fbd075"
  sun: "#fbb829"
  moss: "#1f5245"
  danger-text: "#a52a17"
typography:
  hero:
    fontFamily: "Schibsted Grotesk Variable"
    fontSize: "clamp(3.1rem, 8.6vw, 7.75rem)"
    fontWeight: 800
  title:
    fontSize: "clamp(2.25rem, 4.8vw, 4rem)"
    fontWeight: 800
  heading:
    fontSize: "1.375rem"
    fontWeight: 750
  body:
    fontSize: "0.9375rem"
    fontWeight: 400
rounded:
  sheet: "4px"
  sm: "8px"
  lg: "10px"
  control: "999px"
---

# Design

A painting fills the top of every page. One sheet of paper lies over its lower part and holds the work. All values are in `src/styles/tokens.css`.

## Layout

- **Header.** A full-width strip of paper with a torn lower edge. It stays at the top of the window. The painting ends in the same kind of torn edge. Below 900 px the links move into a menu.
- **Home.** The headline is centred on the sun. The sheet below it takes a dropped file. After it, each file type has its painting with its tools listed under it. PDF takes the wide column because it has the most tools.
- **Tool.** The title is centred on the sun. Tabs, options and results are all inside the sheet. Links to the other tools for the same file type come after it.

## Art

`node scripts/paint-scenes.mjs` paints every image in `src/assets/art`. The horizon in the PDF and image scenes is low, so the title and its description sit on light sky. Keep dark shapes out of the middle of a scene.

`node scripts/paint-logo.mjs` paints the logo, a sheet of paper in long grass at night with a crescent moon, in every size. Its indigo sky keeps it apart from the dawn painting. Add `autumn`, `winter` or `spring` to the command to repaint it in those colours. It also makes the link preview image.

## Charts

A chart uses painted strokes. `SizeChart` shows file size before and after compression. Stroke length is in proportion to the real size, both strokes start at the same line, and each has its number beside it. Purple is the original and orange is the result.

## Colour

Plum is for text and the main action. Yellow marks the current choice: a highlighter under the open page or tab, and a filled button for a selected option. Red is for removing things and for errors. The page behind the sheet is pink for PDF and blue for images.

## Type

Schibsted Grotesk is the interface face. JetBrains Mono is for code and raw metadata only. Labels are sentence case.

## Components

- `Scene` draws the painting and the page title.
- `jk-content` is the sheet of paper.
- `FileDrop` starts every tool that needs a file. While it shows, the options after it are hidden.
- `jk-surface` is a panel with a 1 px line and no shadow. Do not put one inside another.
- `jk-btn-ink` is the main button and `jk-btn-glass` is the secondary one. Inside tool screens, `jk-tactile-sm` does both jobs with a background class.
- `ToolCard` is one line in a list of tools.
