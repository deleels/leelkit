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

THESIS: The tool page is a Glass Garden. Work areas are clear glass panes resting on a pale spring sky that fades to meadow haze. It refuses the grey SaaS panel, the ad-site converter, the old neo-brutalist ink boxes and the rejected Aero gel pass.

OWN-WORLD: Fixed ground gradient from pale sky (#bfe1f6) to meadow haze (#dff0cf). Panels are clear white glass with a white rim; large panes carry a 1px thin-film rim (cyan, mint, butter, peach, pink, no violet). Ink is #0d2b3e. One ink pill per screen; glass pills beside it. Plus Jakarta Sans only. Full-colour glass icons for categories and crystal sculptures on category cards. Light theme only.

STORY: The visitor opens a tool from the home page, reads its name and one line, picks a mode from the underline tabs, drops a file, sets options and downloads. The film status pill says the file stayed on the device.

FIRST VIEWPORT: Glass sidebar (256px) with the glass app icon, LeelKit in Plus Jakarta Sans 800, a pill search, Home, Recent, Favorites and twelve categories with glass icons. Glass top bar with the category icon and name, the tool name, favourite, Related, language, Local and settings. Main area: the tool name at title size with one line under it, underline mode tabs, then the tool's own glass panes. At 400px the sidebar folds into the menu button, tabs scroll sideways, panes stack and a floating film bottom bar appears.

FORM: seed: none (pinned) "how about more like second or the third image. the font too" "No combo, just use plus jakarta sans" plus the user's glass renders and icons. Signature move: the thin-film rim on large glass panes, and the underline tab that draws in from the left.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
