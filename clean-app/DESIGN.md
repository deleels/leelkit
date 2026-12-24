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
- **Loading screen.** Only the home page has it. A crocheted sun turns on a dawn sky, and moves to where the valley's own sun will be while the rest loads. The valley then starts with that same sky and sun, so nothing jumps when the loading screen goes. The hills and fields appear stitch by stitch around the turning sun, the plants grow, the buffalo comes up and the egret flies in. Any press, key or scroll skips it. After 12 seconds it goes away, and the valley fades in over the still picture when it is ready. It does not show with reduced motion.
- **Reduced motion.** Every picture is still.

Each picture has a small `-regions` image that says what is sky, sun, field and still land. `scenes.json` holds the centre of the sun and of the crater. A new picture must match both.

## Crochet valley

The code is in `src/valley`. It uses three.js, with WebGPU where the browser has it and WebGL elsewhere.

- **Two valleys.** `wide.bin` is for wide screens and `tall.bin` is for upright phones. A visitor downloads only the one that fits.
- **Still picture first.** `wide.webp` and `tall.webp` show at once. The 3D scene loads after the page is ready and fades in over them. The picture stays with reduced motion, data saver, under 4 GB of memory, no graphics card, or fewer than 18 frames per second.
- **Touch.** Only the sky is out of reach, and dragging it looks around. Every tree, bush, flower, plant, cloud, hill and hut, the volcano, the smoke, the sun, the buffalo and the egret are things of their own. A press dents only what is under the pointer. A pull bends that thing from its foot, turns it and changes its light. The buffalo's head, legs and tail also turn in their joints. A hill is stretched cloth, so a pull lifts only the place that is held. A press on the ground sends a shake outwards, and each thing swings when it arrives. Whatever stands on the ground moves with it, so nothing floats. The rim of the fields is sewn down, so a hard pull shows nothing behind.
- **Tilt.** Turning a phone moves the view like a box behind glass. How the phone is held at the start is the middle, and 20 degrees reaches the side. This needs a secure address. An iPhone asks for permission after the first tap on the picture.
- **Light and haze.** The sun is low and behind the hills, so shadows are long and fall towards the viewer. The middle is lit and the sides fall into violet shade. The haze is gold beside the sun, coral around it and violet at the sides. It is thickest where the hills meet the fields.
- **Fuzz.** Each picture gets a short halo of fine hairs once, dense at the edge and lit where the sun shines through. It costs nothing after that.
- **Dawn dab.** Pressing Dawn again crochets the valley from the start, stitch by stitch.
- **Full screen.** "Play with the valley" opens the picture from its place on the page to the whole window, with only a way back and a hint on it. Escape or the button closes it. The button shows only while the 3D valley runs. Its parts move with CSS transitions, so closing halfway turns around from there.
- **Grazing.** The buffalo puts its nose in a tuft of grass and takes three bites. Each bite removes blades. The blades then grow back out of the ground over 5 seconds.
- **Volcano.** Lava is wherever the volcano's own yarn is orange. It glows slowly from dark red to yellow, stitch by stitch, and lights the yarn beside it. Small wool embers jump out of the crater.
- **Sun.** It is one picture that turns 3 degrees a second. The loading screen uses the same picture at the same angle, so there is never a second sun.
- **Clouds.** Each one hangs from a string that runs out of the top of the picture. They keep clear of the smoke.
- **Depth.** The viewer stands in the fields and the land runs off every side. Behind the fields come a line of bushes, green foothills, two purple ranges, the volcano and the sun. Stitches get smaller on screen with distance, mist makes far hills paler, and near things slide past far ones when the pointer moves.
- **Seams.** Field banks are stuffed cords, whip stitched to the flat water. Grass mounds end in a chain stitch edging. Trees, bushes, flowers, stones and the hut have a ring of whip stitches where they meet the ground.
- **Speed.** Everything, the animals included, is worked out stitch by stitch once and kept as pictures at their own distances. Round things lie on a net with their own depth. One frame is 6 draws with no shadows to work out, and a press only moves corners of the nets. The real stitches never come back on the page, so nothing switches. A late frame lowers the sharpness of the canvas, not of the pictures.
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
