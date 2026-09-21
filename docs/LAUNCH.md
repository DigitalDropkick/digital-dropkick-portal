# September 21, 2026 customer handoff release

Addam explicitly approved owner-only staging, publication to both GitHub main branches, and deployment after checks. The implementation is `9fb78db899b83e332447f05b34e65a2c3fcea096`; website integration is `786992de24bbdd88f69d71208b1bb67debd35911`. Documentation-only descendants contain this evidence. Deploy from the clean, published main using its full HEAD SHA. Production continues as an owner-approved pilot; use the release script's `--owner-approved-pilot` flag while the operating limits below remain open.

## Evidence for this update

- Portal release checks: 24 automated tests, both TypeScript targets, browser build and Worker dry run pass. [GitHub Actions](https://github.com/DigitalDropkick/digital-dropkick-portal/actions/runs/35598205148) passed on the implementation commit. Ten additional browser groups passed locally.
- Owner completed real customer email-code login and Cloudflare Access staff login in the laptop browser. No authentication code or cookie was saved to the test reports.
- A clearly marked fictional staging laptop completed customer intake, staff assessment, two estimate revisions, browser approval, private R2 image upload, repair, three quality checks and collection. A fictional website project completed approval, work, review, checks and handover. A no-email walk-in produced an honest assisted-contact ticket and a separate staff QR.
- Independent decoding verified environment-correct customer QR codes for two jobs and the staff bench QR. Customer ticket print documents exclude staff/internal fields; one-page Letter/A4 PDFs were generated. GET/QR/handoff actions left record/event/outbox counts unchanged.
- Anonymous job/image access failed; staff APIs stayed behind Access. The owner customer could not read the unrelated no-email record. Internal notes stayed out of the customer response. Two distinct signed-in email identities were tested locally only, as cloud mail remains owner-only.
- Four live staging viewport checks passed at 320/390/768/1440. Main-site Front Desk opened in a separate tab without passing job context. Chat backend and framing headers were unchanged.
- Scheduled notification dispatch was observed. Addam confirmed work-update email receipt. All 26 staging test notices reached provider acceptance after processing the remaining due notifications. This is not a delivery guarantee for future recipients or a live bounce/failure test.
- Staging was returned to `READ_ONLY=true`; email stays restricted to `addam@digital-dropkick.com`. Its updated read-only Worker version is `80ef58f5-fb91-4382-bf51-6f8068456421`.
- Image-inclusive cloud backup: `exports/staging-2026-09-21T12-23-32-714Z`, kept outside Git. SQL plus the real private R2 image restored into fresh isolated local Workers/D1/R2 storage. Approval history, event count, handover and authenticated image SHA-256 matched; anonymous image access failed. Recovered auth was expired and notifications sunk before starting the isolated app.
- Website build/route/package checks passed: 63 public pages, 59 sitemap URLs, 2,005 internal links, 484 packaged files; 85 viewport checks, 18 deployment tests and one validator test passed. The static main-site chat still matched the active VPS byte-for-byte before publication.

## Release and rollback

The approved update reuses existing Cloudflare Workers, D1, private R2, Access, Turnstile and email settings. No database migration, secret replacement, apex DNS change, Caddy reload or Front Desk backend change is needed. Production requests retain `READ_ONLY=false`.

Before publication, production Worker version `fa0366ab-e1f8-4f4b-9a6e-501971a2eac2` and website release `dd-20260921T042221Z-a2a3638b` were independently verified. Retain those as rollback targets. Worker code rollback does not restore D1/R2 data. Website rollback uses `./scripts/deploy.sh --rollback dd-20260921T042221Z-a2a3638b` in a real terminal. The protected website differences were reviewed: portal navigation/content and 14 line-ending-only public text assets; overlays remain under the existing release guard.

The laptop's detailed deployment results, exact current version/release identifiers, safe test artifacts and complete changed-file lists are recorded in `/home/astro/Desktop/DDPortal/implementation-2026-09-21/STATUS.md`. Use live platform metadata to establish the currently active deployment before any later rollback; the older launch identifiers below are historical.

## Remaining operating limits

Physical printing and camera scans on iPhone/iPad/Android remain unverified. The image-inclusive cloud backup recovered into an isolated local runtime; restoration into newly provisioned remote Cloudflare resources remains untested. An encrypted backup destination, retention and a regular read-only window still need an operating decision before recurring backups are installed. No-email reassignment and organization delegation are separate future features. Existing shop policies and explicit estimate terms remain authoritative; no commercial terms were invented. See [customer handoff](CUSTOMER-HANDOFF.md) and [operations](OPERATIONS.md).

---

# Initial Windows launch record (historical)

Addam explicitly instructed publication after reporting that the staging login code arrived and was tested on his iPad. This is an owner-approved initial launch. The Windows browser does not share the iPad's authenticated session.

## Confirmed before production publication

- Staging serves HTTPS on `portal-staging.digital-dropkick.com` with production-style authentication and a real Turnstile widget.
- Unauthenticated staff pages and staff APIs redirect to Cloudflare Access. The existing owner policy allows only `addam@digital-dropkick.com`; Worker JWT validation and D1 membership are separate checks.
- A real customer sign-in code was sent only to the owner; the owner confirmed receipt and iPad testing.
- All 20 automated runtime/security/release tests passed on `d6b077206981c401afbd933b7f974ebca601cfa3`, locally and in GitHub Actions. Production release runs them again.
- The corrected initial D1 migration and owner membership seed applied successfully to both isolated cloud databases.
- Staging D1: `4ef8c9ff-d599-48f5-baec-9f4fbb3af788`; production D1: `b398a0cb-0c8f-43d6-be88-1b7d649ec2ce`.
- Private buckets: `dd-portal-staging-private` and `dd-portal-production-private`.
- Workers Paid was already active. R2 usage billing and owner-only test emails were explicitly approved. The dedicated mail subdomain preserves the existing mailbox DNS.

## Remaining manual acceptance

The agent has not independently completed an authenticated cloud laptop/project/walk-in lifecycle, two-customer isolation through real accounts, real estimate approval, or an image-inclusive cloud restore into isolated resources. Automated tests cover these application paths locally; they do not replace those manual cloud checks. Scheduled notification delivery and retry outcomes need observation on real jobs. No result is inferred solely from receiving a login code.

Only the owner has staff membership. Initial operational use should establish real shop terms and validate a complete owner-controlled job before relying on the portal for customer commitments. The application does not invent diagnostic fees, payment terms or estimates.

## Published and verified

- Customer portal: `https://portal.digital-dropkick.com/`; new request: `/start`; customer sign-in/history: `/work`; staff: `/staff`.
- Production requests are enabled (`READ_ONLY=false`). Staging remains read-only and owner-email-only.
- Published application commit: `ab9e67f09a5f6004dc3923c053acaaf21c7ca516`. All 20 tests passed during release and in [GitHub Actions](https://github.com/DigitalDropkick/digital-dropkick-portal/actions/runs/35560130923).
- Active production Worker version: `fa0366ab-e1f8-4f4b-9a6e-501971a2eac2`. Initial read-only version, available if needed: `07585aac-e798-4e6b-954c-dc99e1e110ee`.
- Production Access application: `366ed875-65bd-4390-8f32-4fc0e1f172a2`; audience: `fe955fa9d023ee54be0f589450e47b098b0c188b6e08380e9d5a0965f3960bcd`. Team: `https://ddropkickserver.cloudflareaccess.com`. HTTP-only cookies enabled; owner policy `35f62ccd-5d91-4817-8ea5-0b016503917c` protects `/staff`, `/staff/*` and `/api/staff/*`.
- Production Turnstile public site key: `0x4AAAAAAE-bLvEXzLLXxuah`, restricted to the production hostname. Secrets stay in Cloudflare, not in this document.
- Live `/`, `/start`, `/work`, `/help` and `/api/config` return 200; customer APIs return 401 without a session; staff page/API paths redirect to the correct Access team. The portal remains excluded from indexing.
- The production R2 bucket has public `r2.dev` access disabled and no custom domains.
- Production customer sign-in passed managed Turnstile and reached the email-code step. Addam subsequently confirmed receiving mail at his address and from the portal, that the live checks were green, and that the main-site Front Desk worked. The agent did not independently complete the authenticated repair workflow.
- Initial cloud backups were exported and independently imported into SQLite with foreign-key validation: `exports/production-2026-09-21T04-14-27-220Z` and `exports/staging-2026-09-21T04-14-08-574Z` on the Windows build machine. Both contained one owner and no customer jobs or images; this is a baseline restore check, not an image-inclusive production recovery drill. These ignored directories are outside Git; no recurring backup schedule was created.

## Main website release

- [Website PR #1](https://github.com/DigitalDropkick/digital-dropkick-site/pull/1) was merged; published website commit: `55bee3e0309483e9f91d9cf72f809e6af4268ac8`.
- Active release on `sites`: `/srv/www/digital-dropkick/releases/dd-20260921T042221Z-a2a3638b`.
- Retained rollback release: `dd-20260920T191122Z-15fa7d84`.
- The guarded deployment passed build, analytics, route, sitemap, package and origin checks. It packaged 484 files and preserved 115 existing overlay files. All 16 protected differences were reviewed: menu/sitemap changes plus Windows line endings; the homepage adds its one portal link. Only the new portal page and its stylesheet were new artifacts.
- Public homepage/menu links, `/service-portal/`, canonical URL, 59-entry sitemap, robots sitemap reference and existing Square booking links passed live checks.
- The Front Desk origin file retains SHA-256 `d0dbea2a7f5ce83f0ed068aee7a813f2b84fcfe0189718270eb14a91c0ee3f10`. The public response matches after removing only Cloudflare's injected challenge script. Caddy is active. No Caddy reload, apex DNS change, Hermes change or other-site deployment was required.
- Front Desk remains on the main site. Addam explicitly deferred adding it to the portal.

Website rollback from the website repository on an authorized machine:

```sh
./scripts/deploy.sh --rollback dd-20260920T191122Z-15fa7d84
```

On this Windows workspace, the equivalent is `bash --noprofile --norc ./work/deploy-site-from-windows.sh --rollback dd-20260920T191122Z-15fa7d84` from the parent workspace in a real terminal; the wrapper selects the dedicated SSH key without disclosing it. Static rollback does not remove portal records. For a portal issue, first consider publishing read-only mode; code rollback never restores D1/R2 data automatically.
