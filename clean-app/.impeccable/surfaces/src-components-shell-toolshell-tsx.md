---
version: 1
slug: "src-components-shell-toolshell-tsx"
primary_target: "src/components/shell/ToolShell.tsx"
related_targets: ["src/styles/tokens.css","src/components/layout/AppLayout.tsx"]
---

# Tool page

Scope: the tool page shell (sidebar, top bar, mode tabs, tool workspace, status bar, about and related sections) plus the shared tokens and jk-* component classes every mode uses.
Mode: Operate.
Audience: students and office workers finishing one document task on a laptop in daylight. They mostly arrive by browsing the home page.
Job: pick the mode, drop a file, set options, download. Nothing uploads.
Must not feel like: a corporate SaaS dashboard, an ad-heavy converter site, or a dense developer tool.
Constraints: works at Chrome extension popup width (about 400px); English and Indonesian strings; self-hosted fonts only.

## Direction contract

THESIS: The tool page is a clear Y2K sky. Every work area is a pane of glossy water-glass floating over sky and meadow. It refuses the grey SaaS panel, the ad-site converter and the old neo-brutalist ink boxes.

OWN-WORLD: Fixed sky ground from deep aqua at the top to pale sky, a drawn meadow hill at the bottom, and white clouds tinted pink and lavender. Panels are frosted white glass with a white highlight edge, a top gloss and a soft blue drop shadow. Controls are pill-shaped gel buttons in light aqua, leaf green, citrus orange, coral pink and lavender, each with a white gloss on the top half. Type is Nunito, a rounded humanist sans, in deep-ocean navy. Night theme: deep ocean blue with dark glass.

STORY: The visitor opens a tool from the home page, sees the mode tabs and the drop area at once, drops a file, sets options and downloads. The status bar says in plain words that the file stayed on the device.

FIRST VIEWPORT: Frosted glass sidebar (248px) on the left with the gel LeelKit wordmark, search, Home, Recent, Favorites and twelve categories with gel icon bubbles. Frosted glass top bar with the category bubble, tool name, favorite, language and theme. Main area: gel pill mode tabs (active tab is aqua gel), then the tool's own glass panels with the aqua gel primary action. At 400px the sidebar folds into the menu button, tabs scroll sideways and panels stack.

FORM: seed: none (pinned) "Neo Frutiger Aero. Core Elements: Aqua blues, semi-transparent bubbles, gloss overlays, friendly icons, rounded UI." "i like all of the But I really like the leftmost of the image" "it doesnt have to be the lefmost, its just have the most weight". Signature move: glossy water-balloon gel on the wordmark and category icons, with soap bubbles drifting slowly up the sky behind the panels; reduced motion holds them still.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
