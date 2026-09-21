# Customer handoff — September 21, 2026

Implementation commit `9fb78db899b83e332447f05b34e65a2c3fcea096`, published to portal main. Website companion: `786992de24bbdd88f69d71208b1bb67debd35911`, published to website main. Addam explicitly approved staging, owner-only test email, GitHub publication and deployment after checks. See [LAUNCH.md](LAUNCH.md) for current staging evidence and remaining operating limits.

## Included

- One QR per job using the configured environment origin and existing authenticated `/work/{id}`. Separate `/staff/jobs/{id}` bench labels; no schema or login changes.
- Copy link/message, native share where supported, recipient-free email draft, PNG/SVG download, Letter/A4 customer print and separate SHOP USE print. No automatic text or duplicate email.
- No-email walk-ins receive an assisted-contact ticket with no online tracking claim.
- Existing brand artwork, logo and favicon from the main site. The illustration comes from its Front Desk service page (`public/images/operations-radar/radar2.jpg`), copied unchanged to `public/images/front-desk.jpg`; no new image-rights claim is made.
- Main-site Front Desk in a new tab with no private job context passed to it. No framing, gateway, CORS, Caddy or Turnstile change is needed.
- Same-address recovery for wrong email and expired sessions; an unsent job message survives reauthentication in that tab. No persistent draft storage.

## Verify locally

```sh
npm ci
npm run release:check
PORTAL_DEV_PORT=8797 PORTAL_INSPECTOR_PORT=9238 npm run dev
```

In another terminal:

```sh
PORTAL_DEV_PORT=8797 npm run seed:local
PORTAL_DEV_PORT=8797 PLAYWRIGHT_CHROME_PATH=/usr/bin/google-chrome npm run test:browser
```

The alternate ports keep the existing laptop application on 8787/9229 untouched. Default ports remain 8787/9229. When using Playwright's bundled Chromium instead, install it with `npx playwright install chromium` and omit `PLAYWRIGHT_CHROME_PATH`. The browser suite refuses a non-local configuration and uses fictional records only. It saves screenshots, QR downloads, isolated print HTML, Letter/A4 PDFs and results under ignored `test-results/handoff/`.

The QR renderer is pinned `qrcode@1.5.4` (MIT). Its output is checked using the independent `jsqr` decoder, not by comparing the encoder with itself. Four white modules surround the symbol; customer print uses a 38 mm square. References: [renderer documentation](https://github.com/soldair/node-qrcode), [DENSO WAVE quiet-zone guidance](https://www.qrcode.com/en/howto/code.html).

For an image-inclusive local recovery drill, first complete a fictional `@example.test` job with an approved estimate and a customer-visible photo. Run `node scripts/backup.mjs local`, then pass the printed backup directory to `node scripts/recovery-drill-local.mjs`. This restores the SQL and image objects into a new isolated temporary state, starts a separate loopback Worker on 8807/9248, verifies approved history/handover and the authenticated image hash, and checks that anonymous image access fails. It stops its own temporary server and retains the state and result file for inspection. It refuses cloud backups, and requires those two ports to be free. The original local database is not overwritten.

## Release and rollback

The owner-controlled cloud repair and project workflows passed, as did no-email handoff, real sign-in, private image upload, QR decoding, authorization and notification checks. Addam confirmed receiving work-update emails. All 26 test notices were accepted by the provider; scheduled dispatch was observed and remaining due notices were processed through the owner endpoint. Staging was returned to read-only with its owner-only email restriction. Actual printer and phone-camera scans remain unverified. The laptop uses its renewed Cloudflare OAuth login and configs reconstructed from existing public resource bindings; Worker secrets were preserved.

The main website runs on `sites`. The release immediately before this update was independently verified as `dd-20260921T042221Z-a2a3638b`. Both main branches are published; use `./scripts/deploy.sh --allow-protected-change` in the owner's real terminal. Its reviewed protected differences are the portal navigation/CTA surfaces and resulting CSS. The static chat source and launcher are unchanged. Record a fresh protected-file comparison before release.

The laptop's read-only comparison found 74 changed existing build files (73 protected): 60 HTML files reflect shared navigation/content changes, and 14 public text assets differ only by Windows/Linux line endings. One new stylesheet is added. The built public chat document still matches the active VPS file exactly. Retain production-only overlays through the existing release script.

The production Worker version immediately before this update was independently verified as `fa0366ab-e1f8-4f4b-9a6e-501971a2eac2`; retain it for code rollback. No D1 migration is introduced by this feature. Code rollback does not restore records or images. Website rollback after publishing this update is `./scripts/deploy.sh --rollback dd-20260921T042221Z-a2a3638b`, subject to the deployment script's integrity checks and a fresh current-release check.

Staging backup `exports/staging-2026-09-21T12-23-32-714Z` includes the cloud D1 export and one actual private R2 image. Both were restored into a fresh, isolated local Workers/D1/R2 instance: approval history, event count, handover and authenticated image SHA-256 matched; anonymous access failed. Restored sessions/codes were expired and notifications set to the local sink before starting the recovered app. This proves a cloud backup can recover into the local runtime; a restore into fresh remote Cloudflare resources remains untested. No recurring backup task is installed. Agree on an encrypted destination, read-only window and retention before scheduling one.
