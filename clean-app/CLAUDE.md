# LeelKit

Private PDF and image tools that run in the browser. React, Vite, TypeScript, plain CSS in `src/styles/tokens.css`. The look is described in `DESIGN.md`, the product in `PRODUCT.md`.

## Commands (run here, in `clean-app`)

- `npx tsc --noEmit`, `npm run test:unit`, `npm run check:progress`, `npm run check:i18n`: before every handover.
- `npm run build:web` and `npm run build:ext`: both must pass. They need a POSIX shell.
- `npm run test:e2e`: needs `dist-web` and `dist-ext`, and port 4179 free.
- `npm run test:valley`: the 3D home page, on a real graphics card. It pulls every object and fails on a slow frame. Run it after any change in `src/valley`. Tests with `@alone` in their name measure real time and need a quiet computer. The others do not: `npm run test:valley -- --grep-invert @alone`.
- `npm run phone`: serves `dist-web` to a real phone over HTTPS and records its frames. `npm run phone:report` prints them.

## Rules

- Speed on a phone is judged by `phone:report`, not by this laptop.
- All text on the page is in `src/i18n/locales`, English and Indonesian.
- Nothing may be sent off the device. The end to end tests fail on any outside request.
- `studio/valley/*.bin` holds the crochet patterns. After a change to the scenery, the light or `materials.js`, run `node scripts/bake-valley.mjs`. It takes the pictures in `src/assets/valley` again. After any visible change to the valley at rest, also take `wide.webp`, `tall.webp` and `sun.webp` again.
- The folder `../PDF fo you to test` is the owner's own files. Never commit it.
