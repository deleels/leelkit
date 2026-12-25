# LeelKit

Private PDF and image tools that run in the browser. React, Vite, TypeScript, plain CSS in `src/styles/tokens.css`. The look is described in `DESIGN.md`, the product in `PRODUCT.md`.

## Commands (run here, in `clean-app`)

- `npm run check`: before every handover. It takes about two minutes and must end with "Everything passed". Claude Code does not let you finish while the app has changes that it has not passed. GitHub does not merge without it.
- When a part fails, fix the cause and repeat that part with the name after FAIL, such as `npm run check:rules`. `npm run test:e2e` needs `npm run build:web` first.
- `npm run show pdf-merge image-convert`: builds the app, uses the named tools in a browser and saves pictures. Show the owner the pictures of the tools you changed.
- `npm run test:valley`: the 3D home page, on a real graphics card. It pulls every object and fails on a slow frame. Claude Code does not let you finish while files of the 3D home page have changes that these tests have not passed. `scripts/valley-files.mjs` decides which files those are. Tests with `@alone` in their name measure real time and need a quiet computer. The others do not. You may run the halves apart: `npm run test:valley -- --grep-invert "@alone"` and `npm run test:valley -- --grep "@alone"`. Another filter, or `VALLEY_URL`, runs the tests but does not count. Do not change any file in this checkout while they run, because that reloads the page under test.
- `npm run test:compress`: compresses 16 small and 24 big difficult PDFs and compares size, pictures, text and pages with recorded limits. Claude Code asks for it after a change in the compression code. The first run downloads 240 MB. Add a folder name to use a copy you have. `-- --only=cmyk` runs some files. `npm run check` runs the small files.
- The limits are in `scripts/bench/check/limits.json`. `-- --record` writes limits for new files and better results. `-- --replace` can loosen them. Ask the owner first. `npx vite-node scripts/bench/check/make-small-files.ts .compress-corpus tests/fixtures/compress` makes the small files again.
- `npm run phone`: serves `dist-web` to a real phone over HTTPS and records its frames. `npm run phone:report` prints them.

## Rules

- The code rules are in `scripts/check-rules.mjs` and `.oxlintrc.json`. Each error message says how to fix the cause. Do not weaken a rule, a test or a list of exceptions to make a change pass. Ask the owner.
- When the owner corrects the same mistake twice, add a rule or a test for it instead of a line here.
- `tests/features/list.ts` lists what every tool does and what proves it. A new or changed tool mode needs an entry that opens the saved file and looks inside.
- Start a branch from `origin/main` after `git fetch`. The local `main` may be old.
- Speed on a phone is judged by `phone:report`, not by this laptop.
- All text on the page is English and is written in the component that shows it. Names and descriptions of tools are in `src/tools/groups.ts` and the batch files.
- Nothing may be sent off the device. The security policy in `index.html` blocks it.
- `studio/valley/*.bin` holds the crochet patterns. After a change to the scenery, the light or `materials.js`, run `node scripts/bake-valley.mjs`. It takes the pictures in `src/assets/valley` again. After any visible change to the valley at rest, also take `wide.webp`, `tall.webp` and `sun.webp` again.
- The folder `../PDF fo you to test` is the owner's own files. Never commit it.
