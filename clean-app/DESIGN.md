---
name: LeelKit
description: Private browser tools for files, set in a Glass Garden of clear glass on a spring meadow.
colors:
  sky-high: "#8ec9ee"
  sky-mid: "#bfe1f6"
  sky-haze: "#eef7fc"
  meadow-haze: "#f4faf2"
  meadow-light: "#dff0cf"
  grass: "#8fcf5a"
  grass-deep: "#2f7d34"
  daisy: "#f6d24a"
  ink: "#0d2b3e"
  ink-muted: "#3d5a6c"
  ink-accent: "#1f6d8f"
  ok-text: "#1f5a22"
  danger-text: "#b42318"
  glass: "rgb(255 255 255 / 0.72)"
  glass-raised: "rgb(255 255 255 / 0.9)"
  glass-shell: "rgb(255 255 255 / 0.42)"
  line: "rgb(13 43 62 / 0.1)"
  line-strong: "rgb(13 43 62 / 0.2)"
  film-cyan: "#9fe6ff"
  film-mint: "#c8f7dc"
  film-butter: "#fff1b8"
  film-peach: "#ffd2b8"
  film-pink: "#ffc2d8"
  accent-primary: "#a9e4fb"
  accent-success: "#c8f2c4"
  accent-danger: "#ffc9c2"
  accent-info: "#d6f1fd"
  accent-peach: "#ffd9c2"
  accent-orange: "#ffd79a"
  accent-lime: "#def5a8"
  accent-pink: "#ffcfe0"
  star-gold: "#f6c431"
typography:
  display:
    fontFamily: "Plus Jakarta Sans Variable, Noto Sans Variable, system-ui, sans-serif"
    fontSize: "clamp(2.4rem, 6.4vw, 5.6rem)"
    fontWeight: 800
    lineHeight: 0.98
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Plus Jakarta Sans Variable, Noto Sans Variable, system-ui, sans-serif"
    fontSize: "clamp(1.85rem, 4.4vw, 3.5rem)"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.035em"
  section:
    fontFamily: "Plus Jakarta Sans Variable, Noto Sans Variable, system-ui, sans-serif"
    fontSize: "clamp(1.6rem, 3vw, 2.3rem)"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.035em"
  card-title:
    fontFamily: "Plus Jakarta Sans Variable, Noto Sans Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "Plus Jakarta Sans Variable, Noto Sans Variable, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Plus Jakarta Sans Variable, Noto Sans Variable, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.08em"
  data:
    fontFamily: "JetBrains Mono Variable, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.5
rounded:
  sm: "12px"
  md: "18px"
  lg: "24px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "20px"
  xl: "32px"
  edge: "clamp(16px, 4vw, 56px)"
components:
  button-ink:
    backgroundColor: "{colors.ink}"
    textColor: "#ffffff"
    rounded: "{rounded.pill}"
    padding: "13px 22px"
  button-glass:
    backgroundColor: "rgb(255 255 255 / 0.6)"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "13px 22px"
  button-tool:
    backgroundColor: "{colors.accent-primary}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  mode-tab:
    backgroundColor: "transparent"
    textColor: "{colors.ink-muted}"
    rounded: "0"
    padding: "4px 0 13px"
  panel:
    backgroundColor: "{colors.glass}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "16px"
  panel-film:
    backgroundColor: "rgb(255 255 255 / 0.4)"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "24px"
  input:
    backgroundColor: "rgb(255 255 255 / 0.78)"
    textColor: "{colors.ink}"
    rounded: "14px"
    padding: "10px 14px"
  nav-row-active:
    backgroundColor: "rgb(255 255 255 / 0.85)"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "6px 8px"
---

# Design System: LeelKit

## Overview

**Creative North Star: "Glass Garden"**

LeelKit is a pale spring sky over a meadow. Work areas are clear glass panes. Large panes carry a thin-film rim, the soft rainbow a soap film shows at its edge. Photographs and renders of clear glass objects resting on grass carry the pictures: spheres, droplets, and one crystal sculpture per category. Ink is a deep teal-navy, and the only interface face is Plus Jakarta Sans.

The tool page is a working screen first. Tabs, inputs and buttons stay standard web controls. The world reaches them through palette, type, the glass panes and the film rim.

The overhaul replaced a neo-brutalist look (black 2px borders, hard offset shadows, uppercase monospace labels) and then a rejected Neo Frutiger Aero pass (saturated sky, glossy gel buttons, drifting bubbles). Neither returns. The system also refuses a grey SaaS dashboard, an ad-heavy converter site and a dense developer-tool look.

**Key Characteristics:**
- A fixed ground gradient: pale sky at the top, meadow haze at the bottom.
- Clear glass panes with a white rim; large panes add the thin-film rim.
- One ink pill for the main action on a screen; glass pills beside it.
- Underline mode tabs whose line draws in from the left.
- Full-colour glass icons for categories and the app, and clear crystal sculptures on category cards and headers.
- Light theme only.

## Colors

### Primary
- **Ink** (#0d2b3e): all primary text, the ink pill button, the active tab underline and the focus ring's base.
- **Ink Accent** (#1f6d8f): the coloured word in the home headline, text links and focus rings.

### Thin film
- **Film** (#9fe6ff, #c8f7dc, #fff1b8, #ffd2b8, #ffc2d8): a conic gradient on the 1px rim of large panes, the status bar and the phone bottom bar. It drops the violet band a real soap film has.

### Accent fills
- **Primary, Success, Danger, Info, Peach, Orange, Lime, Pink** (#a9e4fb, #c8f2c4, #ffc9c2, #d6f1fd, #ffd9c2, #ffd79a, #def5a8, #ffcfe0): buttons and chips inside tools. All are light enough for Ink text at more than 7:1.
- **Category tints** (`--cat-*`): one light tint per category, matched to its glass icon. Used only as the soft glow behind that category's crystal.
- **Star Gold** (#f6c431, stroke #9a6b00): a favourited tool's star.

### Neutral
- **Sky** (#bfe1f6 to #eef7fc) and **Meadow haze** (#f4faf2 to #dff0cf): the ground gradient.
- **Ink Muted** (#3d5a6c): secondary text.
- **Glass** (white at 72% over a white diagonal fill), **Glass Raised** (white at 90%), **Glass Shell** (white at 42% with blur): panels, raised controls, the sidebar and top bar.
- **Line** (ink at 10%) and **Line Strong** (ink at 20%).

### Named Rules
**The No Violet Rule.** The page's own design uses no violet or lavender: no accent, ground, gradient, effect or tint. Colour presets that users pick for their own output (gradients, chart palettes, document accents) are content and keep their options.

**The Light Fill Rule.** Every accent fill takes Ink text. White text sits only on the ink pill.

## Typography

**Interface font:** Plus Jakarta Sans Variable (200 to 800), falling back to Noto Sans Variable and the system sans. It covers English and Indonesian.
**Data font:** JetBrains Mono Variable, for code, file sizes, hashes, paths and measurements only.
**Tool font:** Space Grotesk Variable stays loaded because the image and social tools offer it as a choice for user output. The interface never uses it.

### Hierarchy
- **Display** (800, clamp 2.4rem to 5.6rem, tracking -0.035em): the home headline.
- **Title** (800, clamp 1.85rem to 3.5rem): the tool name at the top of the tool page, and page titles.
- **Section** (800, clamp 1.6rem to 2.3rem): home and tool-page section headings, in sentence case.
- **Card title** (600, 1rem): tool and category names on cards.
- **Body** (400, 0.875rem to 1rem, line-height 1.6): descriptions and help text.
- **Label** (600, 0.75rem, tracking 0.08em, uppercase allowed): sidebar group label and small field labels. An element that still carries `font-mono-jk uppercase` renders in the sans.
- **Data** (JetBrains Mono, 0.75rem): code and measured values.

### Named Rules
**The Mono Means Data Rule.** Monospace is for code, data and measurements. Labels, headings and navigation use Plus Jakarta Sans.

**The Sentence Case Rule.** Headings, buttons and navigation are in sentence case. No eyebrow labels above headings.

## Layout

- The app shell is a 256px glass sidebar (76px collapsed) and a main column with a 60px sticky glass top bar.
- Every page uses the same horizontal edge, `--edge` (clamp 16px to 56px), on both sides. Content edges match left and right.
- Below 1024px the sidebar hides, a menu button opens it as a drawer, and a floating glass bottom bar appears.
- The home hero fills the first screen (100svh minus the top bar). Sections below it are one screen tall or less at 1440x900.
- Tool page: title and description, underline mode tabs (wrap from 640px, scroll sideways below it), the tool's panes, the film status pill, then About and Related.
- The layout must work at Chrome extension popup width, about 400px.

## Elevation & Depth

Ground, then glass. Shadows are soft and tinted toward the sky (rgb 30 80 110), with a white inset line on top.

- **Small** (`0 1px 2px rgb(30 80 110 / 0.08), 0 4px 12px rgb(30 80 110 / 0.06)`): panels, buttons at rest.
- **Medium** (`inset 0 1px 0 white 90%, 0 10px 28px rgb(30 80 110 / 0.1)`): raised panes.
- **Large** (`inset 0 1px 0 white 90%, 0 18px 40px rgb(30 80 110 / 0.12)`): film panes and dialogs.
- **Card hover** (`0 18px 36px rgb(30 80 110 / 0.14)`): linked cards lifted 2px.

### Named Rules
**The No Offset Rule.** Hard offset shadows belong to the old look and are never used.

**The Blur Budget Rule.** Backdrop blur is on the sidebar, top bar, film panes, dialogs, glass pills and the drop overlay only. Ordinary panels use a translucent fill without blur, because hundreds can be on screen.

## Shapes

- 12px for tool buttons and nav rows; 14px for inputs and selects; 18px for panels; 24px for film panes, dialogs, the drop area and photo frames; full pill for the ink and glass buttons, chips, the search field, the status bar and the bottom bar.
- Glass uses a white rim plus an inset Line. Film panes swap the rim for the 1px conic film.
- The drop area uses a 1.5px dashed rim in Ink Accent at 35%, 60% on hover.

## Components

### Buttons
- **Ink pill** (`.jk-btn-ink`): the one strong action on a screen. Ink fill, white text, 600 weight.
- **Glass pill** (`.jk-btn-glass`): the secondary action beside it. White at 60% with a white inset rim and blur.
- **Tool buttons** (`.jk-tactile-sm`): actions inside tools. The main action is Ink with white text, other actions are white at 75%, and a destructive action keeps the Danger fill.
- **Toggle groups**: the selected option is Ink with white text. The others sit on the surface fill.
- **States:** hover steps up 2px; press moves 1px down and scales to 98%; disabled drops to 55% opacity; focus shows a 3px Ink Accent ring.

### Mode tabs
- Underline tabs (`.jk-tabs`, `.jk-tab`), one link per mode with its own URL.
- The underline draws from the left: 35% on hover, full width on the current mode, which also turns Ink and bold.

### Glass panes
- `.jk-surface`: the everyday pane. Glass fill, white rim, inset Line, Small shadow, 18px.
- `.jk-surface-lg` and `.jk-film`: the large pane with the thin-film rim, blur and the Large shadow, 24px.

### Inputs and selects
- White at 78%, an inset Line Strong ring, 14px. On focus the fill turns white with a 1.5px Ink Accent ring and a 4px cyan glow.

### Navigation
- **Sidebar rows:** quiet by default, white at 50% on hover. The current row is white at 85% with a soft shadow and 600 weight.
- **Category rows:** lead with the category's 28px glass icon.
- **Top bar:** on tool pages, the category's glass icon and name (a link) then the tool name, the favourite star and Related; then language, the Local pill (hidden below 768px) and settings.

### Cards
- `.jk-card-link`: lifts 2px on hover with a deeper shadow. A `.jk-zoom` picture inside scales to 1.03 within its frame.
- **Category cards (home):** name, tool count, description, and the category's crystal sculpture in the bottom right over a soft glow in the category tint.

### Labels
- Field and panel labels are sentence case, 12px, 600 weight, in Plus Jakarta Sans. Mono is for code, values and keyboard keys only.

### Flow diagram
- `FlowDiagram` draws one input, the processor and three parallel lanes in SVG. It sits on a white pane over the drop section photo, and below the drop area under 1024px.
- A pulse runs along each line on a 3s loop. The loop repeats and restarts when the pointer enters the diagram. Reduced motion hides the pulses.

### Imagery
- Assets live in `public/assets/glass/`. All are WebP or PNG, resized from the user's renders.
- **Glass icons** (`icons/`): one full-colour icon per category plus the app icon. `CategoryIcon` renders them.
- **Crystal sculptures** (`crystal/`): one per category for home cards and category headers. `CategoryCrystal` renders them. The swatch fan's two lilac panes were recoloured to pink.
- **Photographs**: the home hero uses glass spheres on a meadow (`hero-spheres`), and phones get a meadow without the rainbow (`meadow-tall`, cropped below the arc). The drop section pairs with an overhead view of glass objects on grass.
- **App icon**: the glass blocks tile. `public/icons/`, `logo.png`, `favicon.ico` and `icon.svg` come from it, and `og.png` sets it on the hero photo.
- **Objects**: a daisy bubble in the drop area and the favourites empty state, a droplet for the recent empty state, spheres and a bowl on the 404 page.
- No caption or description sits under any image.

### Motion
- Each hero enters once on load (`data-enter`, 1s, staggered 110ms): blur 8px and 16px rise to rest.
- Hover: cards lift 2px, card pictures zoom to 1.03, buttons step, tab and link underlines draw.
- Reduced motion turns off the entrance animation and the diagram pulses.

## Do's and Don'ts

### Do:
- **Do** use one ink pill per screen for the main action.
- **Do** put large containers on `.jk-surface-lg` so they carry the film rim.
- **Do** use real glass assets for icons and pictures, never a drawn stand-in.
- **Do** keep the same `--edge` on both sides of every page.
- **Do** check every screen at 400px wide for the extension popup.

### Don't:
- **Don't** use violet or lavender in the page's own design.
- **Don't** use black 2px borders, hard offset shadows, gloss gel or uppercase monospace labels.
- **Don't** fade in cards or sections on scroll, use parallax on text, or add carousels or timed tabs.
- **Don't** put captions under images.
- **Don't** add a dark theme; the design is light only.
