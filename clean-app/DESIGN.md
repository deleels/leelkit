---
name: LeelKit
description: Private browser tools for files, set in a Neo Frutiger Aero sky.
colors:
  sky-top: "#0b6fd8"
  sky-mid: "#4fb0f5"
  sky-low: "#c9ecff"
  meadow-far: "#8fd95a"
  meadow-near: "#3c9f32"
  cloud-blush: "#ffd6ea"
  cloud-lilac: "#e2dcff"
  ocean-ink: "#0b2545"
  harbor-muted: "#3a5675"
  glass: "rgb(255 255 255 / 0.84)"
  glass-raised: "rgb(255 255 255 / 0.95)"
  glass-well: "rgb(226 243 255 / 0.82)"
  glass-shell: "rgb(255 255 255 / 0.62)"
  line: "rgb(28 98 170 / 0.24)"
  line-strong: "rgb(20 82 150 / 0.42)"
  aqua-gel: "#7fd0ff"
  leaf-gel: "#9be47a"
  coral-gel: "#ffa3a3"
  mist-gel: "#c2eaff"
  lavender-gel: "#d3c7ff"
  citrus-gel: "#ffc36e"
  lime-gel: "#d4f27e"
  blossom-gel: "#ffbcdc"
  focus-blue: "#1673d9"
  star-gold: "#ffc531"
  danger-text: "#b42318"
  night-sky-top: "#03152b"
  night-ink: "#eaf6ff"
typography:
  wordmark:
    fontFamily: "Nunito Variable, Noto Sans Variable, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Nunito Variable, Noto Sans Variable, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 900
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  section:
    fontFamily: "Nunito Variable, Noto Sans Variable, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 900
    lineHeight: 1.4
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Nunito Variable, Noto Sans Variable, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.5
  label:
    fontFamily: "Nunito Variable, Noto Sans Variable, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "0.04em"
  data:
    fontFamily: "JetBrains Mono Variable, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.5
rounded:
  sm: "10px"
  md: "16px"
  lg: "22px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "20px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.aqua-gel}"
    textColor: "{colors.ocean-ink}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  button-success:
    backgroundColor: "{colors.leaf-gel}"
    textColor: "{colors.ocean-ink}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  button-danger:
    backgroundColor: "{colors.coral-gel}"
    textColor: "{colors.ocean-ink}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  button-glass:
    backgroundColor: "{colors.glass-raised}"
    textColor: "{colors.ocean-ink}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  mode-tab:
    backgroundColor: "{colors.glass-raised}"
    textColor: "{colors.ocean-ink}"
    rounded: "{rounded.pill}"
    padding: "6px 14px"
  mode-tab-active:
    backgroundColor: "{colors.aqua-gel}"
    textColor: "{colors.ocean-ink}"
    rounded: "{rounded.pill}"
    padding: "6px 14px"
  panel:
    backgroundColor: "{colors.glass}"
    textColor: "{colors.ocean-ink}"
    rounded: "{rounded.md}"
    padding: "16px"
  input:
    backgroundColor: "{colors.glass-raised}"
    textColor: "{colors.ocean-ink}"
    rounded: "{rounded.sm}"
    padding: "9px 12px"
  nav-row-active:
    backgroundColor: "{colors.glass-raised}"
    textColor: "{colors.ocean-ink}"
    rounded: "{rounded.sm}"
    padding: "6px 8px"
---

# Design System: LeelKit

## Overview

**Creative North Star: "Neo Frutiger Aero"**

LeelKit sits under a clear Y2K sky. A deep aqua sky fades to pale blue over a green meadow, with soft clouds tinted blush and lilac. Every work area is a pane of frosted glass floating over that sky, and every control is a pill of glossy gel. The look borrows the glossy, rounded, optimistic interfaces of the mid-2000s and the bubble-and-glass posters of the Neo Frutiger Aero revival. The main reference is a poster with water-balloon lettering, soap bubbles and a meadow under a bright sky.

The tool page is a working screen first. Navigation, tabs, inputs and buttons stay standard web controls, and the world reaches them only through palette, type, gloss and the drifting bubbles. People open LeelKit to finish one document task. The sky has to make that task pleasant, never slower.

The overhaul replaced a neo-brutalist look: black 2px borders, hard offset shadows, flat bright fills and uppercase monospace labels. None of that returns. The system also refuses a grey SaaS dashboard, an ad-heavy converter site and a dense developer-tool look.

**Key Characteristics:**
- A fixed sky backdrop with a drawn meadow and drifting soap bubbles behind the whole app.
- Frosted glass panes with a white highlight edge, a soft top gloss and a blue-tinted drop shadow.
- Gel controls in light colors, with a hard gloss line at half height.
- Nunito, a rounded sans, in deep ocean navy.
- A night theme in deep ocean blue with dark glass.

## Colors

A sky palette: saturated aqua and meadow green as the ground, white glass for work areas, and light gel colors that carry jobs.

### Primary
- **Aqua Gel** (#7fd0ff): the primary action, the active mode tab, the active mode card and text selection.
- **Focus Blue** (#1673d9): focus rings, input focus borders, the caret and text links such as "All 16".

### Secondary
- **Leaf Gel** (#9be47a): success and local-processing states, the "Local" pill and the ready dot glow.
- **Coral Gel** (#ffa3a3): error banners and destructive actions.
- **Mist, Lavender, Citrus, Lime and Blossom Gels** (#c2eaff, #d3c7ff, #ffc36e, #d4f27e, #ffbcdc): secondary actions inside tools.
- **Category gels**: one light gel per category, used only for that category's icon bubble (Images #8fd3ff, PDF #ffa3a3, Data #9be47a, Developer #cbbdff, Text #ffc36e, Design #ffb3d6, Files #7fe3d4, Utilities #ffe27a, Media #a9b9ff, Business #b8edb1, Security #9fe0ff, Social #ffcba4).
- **Star Gold** (#ffc531): a favorited tool's star.

### Neutral
- **Sky** (#0b6fd8 to #4fb0f5 to #c9ecff): the backdrop gradient, top to bottom.
- **Meadow** (#8fd95a to #3c9f32): the drawn hill at the bottom of the viewport.
- **Ocean Ink** (#0b2545): all primary text, and the text on every gel.
- **Harbor Muted** (#3a5675): secondary text inside glass panes.
- **Glass** (white at 84%), **Glass Raised** (white at 95%), **Glass Well** (pale aqua at 82%), **Glass Shell** (white at 62%, with blur): panels, inputs and raised controls, inner wells, and the sidebar and top bar.
- **Line** (blue at 24%) and **Line Strong** (blue at 42%): borders and dividers.

### Named Rules
**The Light Gel Rule.** Every gel fill is light enough for Ocean Ink or #111111 text at more than 7:1. Never put white text on a gel.

**The Glass Text Rule.** Harbor Muted is for text inside glass. Text that sits straight on the sky uses `--ink-on-sky` (Ocean Ink in light, #cfe4f5 at night).

**The Category Bubble Rule.** A category color appears only in that category's icon bubble, never as a panel fill.

## Typography

**Interface font:** Nunito Variable, falling back to Noto Sans Variable and the system sans. Its rounded terminals carry the friendly Frutiger-era tone and cover English and Indonesian.
**Data font:** JetBrains Mono Variable, for code, file sizes, hashes, paths and measurements only.

### Hierarchy
- **Wordmark** (900, 1.5rem, line-height 1): the LeelKit name in the sidebar, in gel text.
- **Title** (900, 1.125rem, tracking -0.025em): the tool name in the top bar. It wraps to two lines below 640px instead of truncating.
- **Section** (900, 1.25rem): "About" and "Related tools" headings, in sentence case.
- **Body** (500, 0.875rem, line-height 1.5): descriptions and help text.
- **Label** (800, 0.75rem, tracking 0.04em): field and group labels. An element that still carries `font-mono-jk uppercase` renders in this style.
- **Data** (JetBrains Mono, 0.75rem): code and measured values.

### Named Rules
**The Mono Means Data Rule.** Monospace is for code, data and measurements. Labels, headings and navigation use Nunito.

**The Gel Text Rule.** Gradient gel lettering is for the LeelKit wordmark only. Headings and labels use solid Ocean Ink.

## Layout

- The app shell is a 248px glass sidebar (72px collapsed) and a main column with a 56px sticky glass top bar.
- Below 1024px the sidebar hides, a menu button opens it as a drawer, and a bottom navigation bar appears.
- The tool workspace pads 12px on phones and 20px from 640px up. Mode tabs wrap from 640px up and scroll sideways in one row below it, centered on the active tab.
- The status bar is a pill-shaped glass strip under the workspace, inset to the same 12px and 20px margins.
- About and Related sections sit in a column up to 72rem wide, with 32px between sections.
- The layout must work at Chrome extension popup width, about 400px.

## Elevation & Depth

The app is layered: sky, then glass, then gel. Shadows are soft and blue-tinted, always with an offset and blur. Glass panes add an inset 1px line plus a white highlight edge.

**Shadow Vocabulary:**
- **Small** (`0 1px 2px rgb(8 60 130 / 0.14), 0 2px 6px rgb(8 60 130 / 0.1)`): gel buttons at rest, selects and nav rows.
- **Medium** (`0 4px 14px rgb(8 60 130 / 0.16), 0 1px 3px rgb(8 60 130 / 0.12)`): glass panels and hovered buttons.
- **Large** (`0 14px 36px rgb(8 60 130 / 0.22), 0 2px 6px rgb(8 60 130 / 0.12)`): dialogs and large glass panels.
- **Pressed**: the outer shadow drops and an inset shadow (`inset 0 2px 4px rgb(0 40 100 / 0.22)`) replaces it.

### Named Rules
**The No Offset Rule.** Hard offset shadows (`4px 4px 0`) belong to the old look and are never used.

**The Blur Budget Rule.** Backdrop blur is on the sidebar, top bar, dialogs, large panels and the drop overlay only. Ordinary panels use a translucent fill without blur, because hundreds of them can be on screen.

## Shapes

- Rounded throughout: 10px for buttons, inputs and nav rows; 16px for panels and mode cards; 22px for dialogs, large panels and drop areas; full pill for mode tabs, the search field, the status bar, chips and icon bubbles.
- Borders are 1px. Glass uses a white highlight edge plus an inset Line; gels use a 1px blue border at 38%.
- Drop areas use a 2px dashed Focus Blue rim at 55%.

## Components

### Gel buttons
Glossy pills of light color that lift on hover.
- **Shape:** 10px radius, 1px blue border, a gloss gradient with a hard step at 50%.
- **Colors:** Aqua for primary, Leaf for confirm and choose-file, Coral for destructive, Glass Raised for neutral.
- **States:** hover lifts 1px and brightens 4%; active presses 1px down with an inset shadow; disabled desaturates and shows a not-allowed cursor; focus shows a 3px Focus Blue ring.

### Mode tabs
- Pill gel tabs, one per mode, each a link with its own URL.
- The active tab is Aqua Gel with extra-bold text; the others are Glass Raised.

### Glass panels
- White glass at 84% with a white highlight edge, an inset Line, a soft top gloss and the Medium shadow. Radius 16px.

### Inputs and selects
- **Inputs:** Glass Raised, a 1px Line Strong border, an inset shadow and a 10px radius. On focus the border turns Focus Blue with a 3px aqua glow.
- **Selects:** the same shape, with the gloss and the Small shadow.

### Navigation
- **Sidebar rows:** quiet by default and lightly tinted on hover. The active row becomes a raised glass pill with the Small shadow and extra-bold text.
- **Category rows:** lead with a 28px gel icon bubble in the category's color.
- **Top bar:** the tool's category bubble (36px), the tool name, a favorite star in Star Gold, then language, the Local pill (hidden below 640px), theme and settings.

### Drop area
- A pool of clear water: a pale aqua fill, a white highlight at the top, a blue glow at the bottom and a dashed Focus Blue rim.
- On drag-over it scales to 101% and gains a 4px aqua halo.

### Signature: sky backdrop and bubbles
- `SkyBackdrop` draws the sky gradient, three blurred clouds (white, blush, lilac), a two-layer SVG meadow with a white sheen, and seven soap bubbles.
- The bubbles rise for 26 to 54 seconds each, swaying sideways. With reduced motion they stay still at fixed heights.
- The backdrop is `aria-hidden` and takes no pointer events.

### Signature: gel icon bubbles and wordmark
- Icons sit in round gel bubbles with a white highlight at the top and an inner shadow at the bottom.
- The LeelKit wordmark is gel text: a blue gradient with a dark band below the midline and a white edge highlight.

## Do's and Don'ts

### Do:
- **Do** put work areas on glass (`.jk-surface`) and actions on gel (`.jk-tactile-sm` with a `--accent-*` background).
- **Do** use Ocean Ink (#0b2545) or #111111 for text on every gel.
- **Do** use the `--cat-*` color only in that category's icon bubble.
- **Do** keep controls standard: buttons, tabs, selects and inputs that look and behave like web controls.
- **Do** check every screen at 400px wide for the extension popup.
- **Do** hold the bubbles still under reduced motion.

### Don't:
- **Don't** use black 2px borders, hard offset shadows or flat bright fills from the old look.
- **Don't** use white text on a gel.
- **Don't** set labels or headings in uppercase monospace.
- **Don't** add backdrop blur to ordinary panels.
- **Don't** use gradient text anywhere except the wordmark.
- **Don't** add eyebrow labels above headings.
