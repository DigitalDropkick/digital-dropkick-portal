# Customer handoff — September 21, 2026

Local release candidate based on main `8a63bce23998481303fb3a4c368f1cbd75446195`, on `feature/customer-handoff`. Website companion: `feature/portal-customer-handoff`, based on main `55bee3e0309483e9f91d9cf72f809e6af4268ac8`. Publication needs the owner's separate release instruction.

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

Finish the owner-controlled cloud workflow and actual printer/phone scan before relying on the system for customer commitments. Staging remains owner-email-only and read-only until an authorized staging release. The laptop Cloudflare CLI requires login renewal; credentials and complete remote configs were not transferred from Windows. Use the already provisioned resources, not a second deployment architecture.

The main website still runs on `sites`, with the current release independently read as `dd-20260921T042221Z-a2a3638b`. For a later approved release, commit/review/push both repositories, align website main with GitHub, and use `./scripts/deploy.sh --allow-protected-change` in the owner's real terminal. Its reviewed protected differences are the portal navigation/CTA surfaces and resulting CSS. The static chat source and launcher are unchanged. Record a fresh protected-file comparison before release.

The laptop's read-only comparison found 74 changed existing build files (73 protected): 60 HTML files reflect shared navigation/content changes, and 14 public text assets differ only by Windows/Linux line endings. One new stylesheet is added. The built public chat document still matches the active VPS file exactly. Retain production-only overlays through the existing release script.

Use the then-recorded previous Worker version for portal code rollback. The handoff's production version is historical until checked live. No D1 migration is introduced by this feature. Code rollback does not restore records or images. Website rollback after publishing this candidate is `./scripts/deploy.sh --rollback dd-20260921T042221Z-a2a3638b`, subject to the deployment script's integrity checks and a fresh current-release check.

No recurring backup task is installed. Finish an image-inclusive cloud recovery exercise and agree on the read-only window, encrypted destination and retention before scheduling one.
