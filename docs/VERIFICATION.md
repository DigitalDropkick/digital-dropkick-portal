# Verification record — September 20–21, 2026

## September 21 laptop continuation

The portal has launched; [LAUNCH.md](LAUNCH.md) supersedes the prelaunch requirements retained below. The owner authorized publication of the customer handoff changes after staging checks. The updated release check passes TypeScript, Vite, the Worker dry-run and **24 automated tests**, including independently decoded QR output, print-field isolation and no-email tickets. The repeatable browser suite passes **10 test groups**, including actual local sign-in, downloads, isolated print documents, expired sessions, wrong-account recovery, clipboard failure and notification non-duplication. See [CUSTOMER-HANDOFF.md](CUSTOMER-HANDOFF.md) for commands and limits.

The website candidate passed 85 viewport checks across 17 relevant routes at 320, 390, 768, 1180 and 1440 pixels. Build/route validation reports 63 public pages, 59 sitemap URLs and 2,005 internal links; the guarded packaging check verifies 484 files. The existing 18 deployment tests and site-validation regression test pass. No new routes, live deployment or infrastructure changes are implied by these local checks.

Authenticated cloud staging now passed laptop and website project lifecycles, revised estimate approval, private photo upload, no-email handoff, QR decoding, customer/staff separation and four live viewport checks. Addam completed both customer and Access sign-ins and confirmed real work-update email receipt. Scheduled dispatch was observed; all 26 test notices reached provider acceptance after the final due-notification processing. The cloud D1/R2 backup was also restored into a fresh local Worker, with matching image hash and approval history. Staging is read-only again. Physical printer/phone scans and restoration into fresh remote Cloudflare resources remain untested. The older verification record below is historical, including its old test counts and prelaunch wording.

A fictional laptop was also completed on the laptop preview: estimate approval and normalized image upload through the customer browser UI; work, three quality checks and collection through the actual local staff API; completed handover viewed in the customer UI. The local backup was then restored into a separate Workers/D1/R2 state directory. The restored portal preserved the approved estimate, event count and handover, returned the private image with its matching SHA-256 after sign-in, and denied anonymous image access. This is an image-inclusive **local** recovery drill, not cloud recovery proof. The reusable command is `node scripts/recovery-drill-local.mjs <local-backup-directory>`.

## Passed locally

`npm run release:check`: TypeScript checks, production browser build, Worker dry-run bundle, and **19 automated tests** passed. The suite uses real local D1/R2/Workers execution. Coverage includes:

- All nine intake categories, category correction, and hardware/project/infrastructure workflows.
- Customer ownership boundaries, staff-only notes and images, cross-origin/CSRF rejection, auth-code expiry/replay/attempt limits, and remote-host rejection of local shortcuts.
- Signed staff JWT verification: valid issuer/audience/signature/expiry and active membership required. Forged tokens and unauthorized accounts fail.
- Remote-mode customer auth: Turnstile hostname/action validation, Secure host-only session cookies, staging recipient allowlist, and no code disclosure in responses.
- Concurrent edits, intake idempotency, exact estimate revision/amount approval, stale revision rejection, offline decisions, quality and handover gates.
- PNG integrity/metadata stripping, attachment ownership, upload retries without orphaned objects, and image quota enforcement.
- Customer-to-staff notification queueing, delivery failure/retry, and provider-accepted status distinct from delivered/read.
- Release configuration rejects placeholders, the main website hostname, public alternate hostnames, wrong environment storage, and plaintext config secrets.

## Browser verification

Reviewed the actual built application in the in-app browser: landing page, email-code sign-in, laptop overview, estimate review/approval, all-category intake selection, website-specific fields, completed request receipt, staff queue, and staff job detail. A fictional estimate was approved and a fictional website request was submitted through the UI. No real commercial agreement or external email was created.

The customer intake and estimate layouts were visually checked at phone width. Staff detail was checked for horizontal overflow at 320, 390, 768, 1440, and 1920 pixels; none was found. Desktop landing, customer overview, queue, and detail screens were visually inspected. No browser warnings/errors were returned by the portal console check. This is targeted browser QA, not a full accessibility certification or a substitute for testing actual phones during staging.

The customer bundle is approximately 112 KB gzip; staff code loads separately. Fonts are self-hosted. Reduced-motion CSS and visible keyboard focus styles are included.

## Recovery exercise

`node scripts/backup.mjs local` exported the fictional database, fetched one normalized private PNG, verified its stored size/SHA-256, and imported the exported SQL into an independent SQLite database. Row counts and foreign keys passed, and restored attachment metadata matched the verified object manifest. The complete output is ignored under `exports/` and is not published to GitHub.

## Separate main-site integration

The Astro repository adds `/service-portal/`, homepage/menu links, and the public sitemap entry. Its guarded checks validate **63 public pages, 59 sitemap URLs, and 1,960 internal links**. Its complete artifact packaging verified **484 exact build files**. Two small portability corrections let Windows run the existing checks: file-URL conversion in the validator and deferring POSIX locking until Linux release activation.

All **18 existing deployment tests** passed under Linux in isolated temporary directories with synthetic files and mocked origin checks. They cover atomic activation, failed-validation rollback, corruption, path traversal, concurrent locks, protected assets, overlays, destination identity, and interruption recovery. Production files and services were not modified by these tests.

The built public chat page retained SHA-256 `d0dbea2a7f5ce83f0ed068aee7a813f2b84fcfe0189718270eb14a91c0ee3f10`. The Front Desk launcher source retained SHA-256 `512fbc46929b46181ef878d505c0cae520c6730443ebd45febdb368dc888a8a6`.

## Still required before launch

Cloudflare account/billing approval, isolated D1/R2 resources, verified sending subdomain, real native-email binding/delivery, Turnstile, Access policy and audience, remote secrets, staging browser acceptance, cloud backup/recovery verification, owner-selected pilot, and review of privacy/retention practice. The main website PR must remain unmerged until the production portal destination works. Real HTTPS, email delivery, scheduled execution, and the existing Front Desk's complete remote chat lifecycle cannot be certified by the local tests.
