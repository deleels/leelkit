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
- **Seasons.** The four dabs on the home page change the landscape to dawn, night, autumn or winter. Each dab has an icon. The browser keeps the choice. Night uses cream text.
- **Meadow.** Crocheted flowers and grass stand above the footer. They sway and lean away from the pointer. `src/paint/Grass.tsx` draws them from `flowers.webp`, and shades their feet with the colour of the footer.
- **Loading screen.** Only the home page has it. A crocheted sun rises on a dawn sky with a soft glow, turns there, and then goes in a curve to the height of the valley's own sun while the rest loads. It stays in the middle of the page all the time. In the tall valley the sun is a little to the right, so there the view starts beside its place and a little closer, and moves softly to its place once the loading screen is gone. The valley then starts with that same sky and sun, so nothing jumps when the loading screen goes. The hills and fields appear stitch by stitch around the turning sun, the plants grow, the buffalo comes up, and the egret flies in from the left. It glides down in a curve, stands up on its wings and lands on the back of the buffalo, which dips under it. The title, the sheet and the buttons fade in after the sky. Crocheted flowers and grass come up along the lower edge from both sides, first a few and then more, for 11 seconds. They are plain CSS animations of `transform` and `rotate` in `index.html`, so they run before any script and stay smooth while the page works. When loading ends, they bow and sink into the ground. Any press, key or scroll skips it. After 12 seconds it goes away, and the valley fades in over the still picture when it is ready. It does not show with reduced motion.
- **Reduced motion.** Every picture is still.

Each picture has a small `-regions` image that says what is sky, sun, field and still land. `scenes.json` holds the centre of the sun and of the crater. A new picture must match both.

## Crochet valley

The code is in `src/valley`. It uses three.js, with WebGPU where the browser has it and WebGL elsewhere.

- **Two valleys.** The files that start with `wide.` are for wide screens and those with `tall.` are for upright phones. A visitor downloads only the ones that fit.
- **Studio.** The scenery is worked out stitch by stitch on a developer's computer, in `studio/valley`, and photographed there. `node scripts/bake-valley.mjs` takes the pictures and writes them to `src/assets/valley`. They reach every edge that any page can show, so a page that changes size only looks at another part of them. The studio closes every hole in the measured shape of the fields. One hole would pull the stitches around it out into long streaks.
- **Still picture first.** `wide.webp` and `tall.webp` show at once. The 3D scene loads after the page is ready and fades in over them. The picture stays with reduced motion, data saver, under 4 GB of memory, no graphics card, or fewer than 18 frames per second.
- **Touch.** Only the sky is out of reach, and dragging it looks around. Every tree, bush, flower, plant, cloud, hill and hut, the volcano, the smoke, the sun, the buffalo and the egret are things of their own. A press dents only what is under the pointer. A pull bends that thing from its foot, turns it and changes its light. The buffalo's head, legs and tail also turn in their joints. A hill is stretched cloth, so a pull lifts only the place that is held. The mountain is a round cone that turns under the hand: its cloth runs over the front, its hidden side comes into view, and the light stays with the sun. The studio pictures both hidden sides and lays them beside the picture at rest, stitch on stitch, so the page never changes from one picture to another. The side takes over little by little, at the pace of the turn. A bush rolls like a ball, so its leaves keep their shape. A press on the ground sends a shake outwards, and each thing swings when it arrives. Whatever stands on the ground moves with it, so nothing floats. The rim of the fields is sewn down, so a hard pull shows nothing behind.
- **Tilt.** Turning a phone moves the view like a box behind glass. How the phone is held at the start is the middle, and 20 degrees reaches the side. Near things move clearly more than far ones. The view goes no further than the pictures reach in this window, so no gap shows. This needs a secure address. Some browsers, such as Safari on an iPhone, ask for permission first. The question comes at the first tap, also on a button, but not on a tap that opens the file window or another page. After a no it does not come again in that visit. A phone that is held still stays tilted.
- **Light and haze.** The sun is low and behind the hills, so shadows are long and fall towards the viewer. The middle is lit and the sides fall into violet shade. The haze is gold beside the sun, coral around it and violet at the sides. It is thickest where the hills meet the fields.
- **Sky.** The sky is crocheted in rounds from the sun outwards, and it is drawn live. Two waves of light, 11 and 17 seconds apart, go out from the sun and change the yarn stitch by stitch from lilac and pink towards gold. Ribs of paler stitches follow the sun when it is spun, about 1.6 seconds behind it, and the waves run faster for a few seconds. Above the sun the yarn stays pale, so the title can be read. All colours and times of the dawn are in `src/valley/dawn.js`. The sky has no stars.
- **Fuzz.** Each picture has a short halo of fine hairs, dense at the edge and lit where the sun shines through.
- **Dawn dab.** Pressing Dawn again crochets the valley from the start, stitch by stitch.
- **Full screen.** "Play with the valley" opens the picture from its place on the page to the whole window, with only a cross to go back. Escape or the button closes it. So does the back button. It fills the browser window and no more, because the browser covers a real full screen with a message of its own. The button shows only while the 3D valley runs. The canvas fills the window at once, and the picture in it starts where it was on the screen. It then moves to its new place in about 1.3 seconds, with a soft start and a soft stop. A window that changes its size on the way only gives it a new goal, so closing halfway turns around from there. The header slides out, the text fades over the valley, and the torn edge of the page goes along.
- **Grazing.** The buffalo puts its nose in a tuft of grass and takes three bites. Each bite removes blades. The blades then grow back out of the ground over 5 seconds.
- **Neck.** The buffalo is one shape. Its neck is a tube of the body's own cloth, with the same stitches and fuzz. Its first row is the row of the body behind the front legs, and it gets narrower from there up to the head. The front of the body is cut away, because the neck lies in the same place. A short neck is as wide as the back of the head where the two meet, so there is no step or gap. A long neck is clearly slimmer than the head, and widens in a short curve where it goes in. The shadow of the body on the back of the head fades as the neck grows, so no dark edge shows where they meet. It is the same neck at rest, while it grazes and when it is pulled. A light pull turns the head in its joint. It holds on until it is pulled 85 mm. A pull that hard, or nine quick taps, pops the head loose, and it can then be pulled far away. New rows come out as the neck grows. Only a hard pull stretches them. The head looks where it is pulled: forwards, at the viewer, or back. The neck bends like an iron rod, never tighter than a round loop. A head that is pulled back rises over the body and passes in front of the egret. A head that is pulled down stays in front of the chest and the legs. When it is let go, the head takes about a second to come home. It does not graze while its neck is out.
- **Feet.** The buffalo leans, turns and stretches as a whole, and its feet stay where they are. Its legs reach for them.
- **Lick.** Three pops by tapping within a minute of each other bring the buffalo to the window. It turns to the viewer, blinks, and comes closer in four steps, with its head on one side and its eyelids low. The valley opens over the whole window. The buffalo drools, sticks out its tongue, and licks the glass: up and down slowly, along both diagonals, sideways and back, and in one round sweep. It gets faster and its eyes get wider. It looks like a toy, cute and a little silly, never frightening: large pupils, eyelids that are lower at the outside, and a tongue that comes out under the nose. It has no mouth, lips, teeth or cheeks, and no angry brows. Every string of spit is simulated on its own: strings span, fork, hang in bundles or hang free, lumps slide down them and drip, and they tear at their weakest place. No two may look alike. The tongue is crocheted, and the spit is not: it is clear, thick gel with foam in it that bends the picture behind it. It creeps down, hangs in drops and in strings, and sticks to the pointer. A finger clears a streak that closes again, pulls strings that snap back, and flings drops. The drool from the nose is drawn in the same gel, never as yarn with fuzz, because the fuzz makes thin strings flicker. Then the buffalo closes its eyes, and its head goes home. It takes 21 seconds. Escape ends it. The saliva lies on the window. It keeps its size and place when the valley goes back into the page. It stays on the valley for 80 seconds after the last lick, behind the text and the buttons.
- **Meal.** Every 19 seconds the buffalo stretches its neck to the tuft, sniffs, and tears off three mouthfuls, each with a pull of its head. Then it lifts its head, turns a little to the viewer, and chews with blades hanging out of its mouth. The neck is the same one that a hard pull stretches.
- **Egret.** It turns to a new side every few seconds with a small hop. The egret and the buffalo are photographed together from their real stitches each time a part of them has moved by 0.3 pixels. So they are solid from every side, and no part of them is ever swapped for another picture. Quick presses do not start the flight over.
- **Rooted plants.** Every blade of grass is set into the ground and has a ring of whip stitches at its foot. The line where a bush comes out of the ground is sewn down along its whole width, so it does not move however hard the bush is pulled. Every flower has its own root and stands clear of every other flower, of grass and of stones. The studio measures every pair and stops if two touch, or if two that stand close together hide each other.
- **Stuffed plants.** The valley has the eight flowers of the loading screen, in thicker yarn. A flower is made of a stem, leaves, a ring of petals and a middle, and a tree of its trunk and the balls of its crown. Each piece has a picture of its own, taken with nothing in front of it, and turns about the place where it is sewn on. So a flower shows its side, and near balls of a crown slide past far ones. A ball keeps its round outline while its stitches run over the front. `studio/valley/blooms.js` has the shapes, and `src/valley/stuffed.js` turns them.
- **Ground behind plants.** The fields are complete behind every flower and tree. The shadow of a flower is a soft card that moves with it. The shadow of a tree is part of the fields and stays.
- **Volcano.** At rest it only smokes, in a thin column of dark yarn balls. Lava glows where its yarn is orange. It takes about 20 taps, or 30 quick turns from side to side, to set it off. First the smoke gets thicker, then lava spills over the rim, then drops fly, and then it erupts. It calms down when it is left alone. The mountain is a round cone: a pull to the side leans it, and its cloth runs round the front while the light stays where it is.
- **Lava.** On the mountain it runs in the mountain's own stitches. A drop that hits it sinks into its own splat, from the head to the tip of the tail. The splat sinks down the slope and becomes the stream. Two or three small drops jump off the larger ones. Every stream follows the slope outwards and down, gathers in a round front, and cools to red and then to a dark crust. On the fields it runs in the fields' own stitches. A drop sinks into its splash there too, and never disappears whole. A splash always fades out: when many lie there, the oldest one starts to fade early. Every splash has its own outline, runs the way the ground falls, gathers in low places, stops at a bank, and is hidden by whatever stands in front. The flooded fields are water: lava that lands there turns to dark stone at once, and steam goes up in clouds of brushed wool that swell and fade.
- **Hut fire.** Once in about 20 eruptions a drop is aimed at the hut, and a stray one can hit it too. The fire eats the roof first, then the walls, for 9 seconds. A black heap lies there for 14 seconds, and then the hut is crocheted again.
- **Sun.** It is one picture that turns 3 degrees a second. It is heavy: one drag makes it a little faster, and it takes several drags to get it going. The most is 110 degrees a second. It slows down over about 15 seconds and then goes on turning the way it was turned last. On a new page that is to the right, like the sun of the loading screen. The loading screen uses the same picture at the same angle, so there is never a second sun.
- **Clouds.** Each one hangs from a string that runs out of the top of the picture. They drift to and fro by themselves, and keep clear of the smoke.
- **Depth.** The viewer stands in the fields and the land runs off every side. Behind the fields come a line of bushes, green foothills, two purple ranges, the volcano and the sun. Stitches get smaller on screen with distance, mist makes far hills paler, and near things slide past far ones when the pointer moves.
- **Seams.** Field banks are stuffed cords, whip stitched to the flat water. Grass mounds end in a chain stitch edging. Trees, bushes, flowers, stones and the hut have a ring of whip stitches where they meet the ground.
- **Speed.** Only the animals are worked out on the visitor's device. Everything else is a finished picture that lies on a net with its own depth. The scenery is 6 draws with no shadows to work out, and a press only moves corners of the nets. The pieces of the animals share a few meshes, and the colour of each stitch and hair is painted once, when the page loads. The photograph of the animals is the most work in every picture, so phones, tablets and slow devices get a lighter one: as sharp as the page and not up to twice that, with half the hairs, and at rest only after a move of 1.2 pixels. Phones and tablets also draw simpler raised stitches. At their size it looks the same. The canvas only grows, and on a phone it has room for the whole screen from the start, because making it anew stops the picture. If frames are still late, the canvas loses sharpness step by step, and gets it back if that does not make it a tenth faster.
- **Scale.** Everything looks like it was made with the same thick yarn. Small things are a few stuffed shapes, never fine detail.

## Crocheted flowers

`src/assets/valley/flowers.webp` holds eight flowers and four kinds of grass and leaves. The loading screen and the footer share it. `studio/flowers` makes it from the valley's own stitches and is not in the build. `garden.js` has the shape of each plant, `yarns.js` the colours and `plant.mjs` the places on the loading screen. After a change, start the dev server, run `node studio/flowers/bake.mjs http://127.0.0.1:5173`, and then `node studio/flowers/plant.mjs`. The sheet has to stay under 90 KB.

## Charts

A chart uses painted strokes. `SizeChart` shows file size before and after compression. Stroke length is in proportion to the real size, both strokes start at the same line, and each has its number beside it. Purple is the original and orange is the result.

## Colour

Plum is for text and the main action. Yellow marks the current choice: a highlighter under the open page or tab, and a filled button for a selected option. Red is for removing things and for errors. The page behind the sheet is pink for PDF and blue for images.

## Type

Schibsted Grotesk is the interface face. JetBrains Mono is for code and raw metadata only. Labels are sentence case.

## Words and icons

A button that an icon explains has only the icon: close, open, search, download, copy, rotate, undo, delete. Its name is in `aria-label` and in `title`. Words stay on the main step of a tool, on tool names, on anything that deletes data for good, on form labels, on errors and on what is said about privacy.

## Components

- `Scene` draws the painting and the page title.
- `jk-content` is the sheet of paper.
- `FileDrop` starts every tool that needs a file. While it shows, the options after it are hidden.
- `jk-file-row` is one file in a list that is worked through: its first page, its name, its state and its buttons. Compress PDF uses it.
- `jk-option` is a choice with a plain explanation under its name.
- `jk-surface` is a panel with a 1 px line and no shadow. Do not put one inside another.
- `jk-btn-ink` is the main button and `jk-btn-glass` is the secondary one. Inside tool screens, `jk-tactile-sm` does both jobs with a background class.
- **Organizer.** Pages are chosen by a tap or by typed numbers such as `1, 3-40`. The buttons above the grid then turn, delete or copy all chosen pages at once. The result shows above the grid, so a long file needs no scrolling.
- `ToolCard` is one line in a list of tools. With `brief` it leaves out the description.
