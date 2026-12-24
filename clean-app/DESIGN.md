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
- **Home.** The headline is in the sky and the drop sheet is at the foot, so nothing covers the landscape between them. After it, each file type has its painting with its tools listed under it. PDF takes the wide column because it has the most tools.
- **Tool.** The title is centred on the sun. Tabs, options and results are all inside the sheet. Links to the other tools for the same file type come after it.

## Art

The home page at dawn is a crocheted 3D valley. It is described under Crochet valley. Gemini painted the other scenes. `node scripts/import-paintings.mjs <folder>` puts new ones in the app and makes their region maps. The four seasons show the same place, so the sun, volcano and horizon stay where they are. The title sits on calm sky. At dawn the top of the sun comes up behind it, as in the painting.

`node scripts/paint-paper.mjs` makes the paper texture, the torn edges and the chart strokes. Keep dark shapes out of the middle of a scene.

`node scripts/paint-logo.mjs` paints the logo, a sheet of paper in long grass at night with a crescent moon, in every size. Its indigo sky keeps it apart from the dawn painting. Add `autumn`, `winter` or `spring` to the command to repaint it in those colours. It also makes the link preview image.

## Motion

The code is in `src/paint`.

- **Painting.** `Painting` shows a pencil drawing on paper, then lays about 5000 strokes over it. The home page takes 4 seconds and other pages take 1.5. Each picture does this once per visit, and a season does it again when the visitor picks it. The page works during the painting.
- **Moving paint.** On the home and list pages the sky turns around the sun, the fields ripple, and the pointer pushes the paint aside. A shader does this, and it needs a graphics card. Without one, the picture stays still.
- **Tool pages.** The picture paints itself once and stops, so nothing moves while someone works on a file.
- **Seasons.** The four dabs on the home page change the landscape to dawn, night, autumn or winter. The browser keeps the choice. Night uses cream text.
- **Grass.** The grass above the footer sways and bends away from the pointer.
- **Reduced motion.** Every picture is still.

Each picture has a small `-regions` image that says what is sky, sun, field and still land. `scenes.json` holds the centre of the sun and of the crater. A new picture must match both.

## Crochet valley

The code is in `src/valley`. It uses three.js, with WebGPU where the browser has it and WebGL elsewhere.

- **Two valleys.** `wide.bin` is for wide screens and `tall.bin` is for upright phones. A visitor downloads only the one that fits.
- **Still picture first.** `wide.webp` and `tall.webp` show at once. The 3D scene loads after the page is ready and fades in over them. The picture stays with reduced motion, data saver, under 4 GB of memory, no graphics card, or fewer than 18 frames per second.
- **Touch.** A press dents the yarn and it springs back. Trees rock, grass bends away from the pointer, the buffalo grazes and the egret flaps.
- **Dawn dab.** Pressing Dawn again crochets the valley from the start.
- **Clouds.** They hang at the sides, clear of the headline.
- **Depth.** The viewer stands in the fields and the land runs off every side. Behind the fields come a line of bushes, green foothills, two purple ranges, the volcano and the sun. Stitches get smaller on screen with distance, mist makes far hills paler, and near things slide past far ones when the pointer moves.
- **Seams.** Field banks are stuffed cords, whip stitched to the flat water. Grass mounds end in a chain stitch edging. Trees, bushes, flowers, stones and the hut have a ring of whip stitches where they meet the ground.
- **Speed.** Everything that keeps still is worked out stitch by stitch once, then shown as pictures at their own distances. Only the buffalo and the egret are drawn stitch by stitch in every frame. Real stitches come back while a still thing is pressed and while Dawn is crocheted again. A change to the scene must look the same both ways.
- **Scale.** Everything looks like it was made with the same thick yarn. Small things are a few stuffed shapes, never fine detail.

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
