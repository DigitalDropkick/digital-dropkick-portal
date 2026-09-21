# Deploying the portal and connecting the website

## Verified access and current boundary

On the Windows build machine, Git Credential Manager is signed in as `DigitalDropkick`; Wrangler 4.135.0 is signed in using OAuth stored in the OS keyring. No shared API token is required for those local workflows. Cloudflare account: `d555d22d3c77165e6a574f64034f327b`.

The `sites` VPS is reachable as `ddropkick@100.113.81.122` over Tailscale. Its independently confirmed ED25519 host fingerprint is `SHA256:WAdYku7Yai6PGCPDHPhCmgpF0qrN6DXtcJdJMpdFV54`. The existing Caddy service is active and the static webroot is `/srv/www/digital-dropkick/current`. At inspection it points to release `dd-20260920T191122Z-15fa7d84`; **record the actual current release again before a future deployment**.

Cloud provisioning was performed September 21, 2026. Workers Paid was already active; Addam approved R2 activation and owner-only test emails. Staging and production each have their own D1 database, private R2 bucket, Turnstile widget and Worker secrets. Native email sending uses `mail.digital-dropkick.com`; the existing apex Proton MX/SPF records remain unchanged. Staff Access uses the existing `ddropkickserver.cloudflareaccess.com` team and the owner-only policy. See `docs/LAUNCH.md` for acceptance evidence and publication status.

## Resource and cost decision

| Resource          | Staging                               | Production                     |
| ----------------- | ------------------------------------- | ------------------------------ |
| Worker            | `dd-portal-staging`                   | `dd-portal-production`         |
| Host              | `portal-staging.digital-dropkick.com` | `portal.digital-dropkick.com`  |
| D1                | `dd-portal-staging`                   | `dd-portal-production`         |
| Private R2 bucket | `dd-portal-staging-private`           | `dd-portal-production-private` |
| Customer email    | Owner allowlist only                  | Verified customer addresses    |
| Staff             | `addam@digital-dropkick.com`          | `addam@digital-dropkick.com`   |

Use `portal@mail.digital-dropkick.com` for transactional mail, with reply-to `addam@digital-dropkick.com`. Verify that `mail.digital-dropkick.com` is unused before choosing it. If it is already used, choose and review another subdomain and update the examples and release validator together. Do not change the apex domain's existing MX records or mailbox service.

Native Cloudflare Email Sending is currently an open beta. Sending to arbitrary customers requires Workers Paid. The published minimum is **$5/month**, with usage charges beyond the plan's included allowances. Email includes 3,000 sends per month, then $0.35/1,000. Standard R2 includes 10 GB-month storage plus an operations allowance; activation may require billing setup. These are account-wide allowances, **not a guaranteed monthly bill or hard spending cap**. Approve the plan/billing activation and review account usage before enabling them. Keep alerts on and review usage during the pilot.

Sources checked September 20–21, 2026: [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Email pricing](https://developers.cloudflare.com/email-service/platform/pricing/), [R2 pricing](https://developers.cloudflare.com/r2/pricing/), [Email sending API](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/).

## Provision staging first

Run from this repository on the authenticated Windows PC or Linux laptop. Use `npx.cmd` on Windows if PowerShell blocks npm's script shim. Use the current user's existing Git/Wrangler login; do not email tokens or private keys.

1. Confirm the resource/cost decision above with Addam. Enable R2 in the dashboard; enable Workers Paid only if it is not already active and the subscription is approved.
2. Inspect existing DNS for the two portal hostnames and the proposed sending subdomain. Onboard only the dedicated mail subdomain through Email Service, reviewing its generated SPF, DKIM, DMARC, and bounce MX records. Preserve apex email routing. Native email sending does not require a Resend account; that adapter is an optional fallback, not a second required provider.
3. Create the staging D1 and private R2 bucket. Leave public R2 access and `r2.dev` disabled.

```sh
npx wrangler d1 create dd-portal-staging
npx wrangler r2 bucket create dd-portal-staging-private
```

4. Copy `deploy/staging.example.json` to `wrangler.staging.json` in the repository root and insert the returned database UUID. The completed file is ignored by Git. Do not run a copied example from the `deploy/` folder; entry paths are relative to the root copy.
5. Create Turnstile for the exact staging hostname. Store the site key in config and its secret as a Worker secret.
6. Configure Cloudflare Access for staff navigation and staff APIs: `/staff`, `/staff/*`, and `/api/staff/*` on the staging hostname. Allow only `addam@digital-dropkick.com`, preferably through an identity provider with MFA. Set the real team URL and application audience in config. If separate Access applications are used, align their audience contract before deployment; this implementation expects one application audience. Verify unauthenticated API requests cannot bypass Access and the Worker independently rejects invalid JWTs. Do not add a public bypass policy.
7. Apply the reviewed schema to the new empty staging database, then seed the owner membership. Never run the fictional `seed:local` script against a cloud environment.

```sh
npx wrangler d1 migrations apply DB --remote --config wrangler.staging.json
npx wrangler d1 execute DB --remote --config wrangler.staging.json --file deploy/staff.sql
npx wrangler secret put AUTH_SECRET --config wrangler.staging.json
npx wrangler secret put TURNSTILE_SECRET --config wrangler.staging.json
```

Generate a unique random AUTH_SECRET of at least 32 bytes for each environment; enter secrets through Wrangler's secure prompt. Keep the staging email allowlist fixed to the owner. Configure the native EMAIL binding for the verified sender. The examples begin with `READ_ONLY=true`.

8. The first deployment uses reviewed, clean, pushed `main` and its full SHA. The release command validates the configuration, secrets, local tests, and Git state. It does not purchase services or apply database migrations.

```sh
npm run release:staging -- --commit FULL_REVIEWED_COMMIT_SHA
```

After verifying the deployment identity, publish staging with `READ_ONLY=false` to exercise mutations. Obtain explicit permission for real test emails to the owner before sending them. A configured reply-to address alone is not permission to send a test message.

## Staging acceptance

Record real results, not just checkmarks copied from local tests:

- Staff Access login and logout, wrong-account rejection, no direct API bypass, and invalid/missing JWT denial.
- Customer code email reaches the owner mailbox; code replay/expiry and session logout work. Staging refuses other recipients.
- Create and complete a laptop request through assessment, revision, approval, repair, checks, and handover. Exercise a website project and a no-email walk-in. Confirm no fabricated fees or default terms.
- Customer-visible messages and photos remain separate from internal notes/images; another account cannot fetch record or attachment URLs.
- Native Email binding actually sends from the verified subdomain with the correct reply-to. Inspect delivery logs and provider status. Confirm scheduled dispatch, failures, suppression handling, and retries.
- Inspect phone/desktop layouts, keyboard use, focus states, reduced motion, and direct navigation to deep links. Test a stale tab and an expired session.
- Put the pilot into read-only mode and run the complete database/image backup below. Restore to isolated test storage and verify a real image and approval audit record. The local backup check does not replace this cloud exercise.
- Review the privacy notice, existing shop policies, and the retention process before allowing real customer records.

## Production and main website

Provision production with separate storage, secrets, Turnstile, and Access configuration. Repeat the staging steps with the production names. Record a D1 Time Travel bookmark before subsequent schema changes and take an image-inclusive backup when records exist. Keep schema changes additive during rollout.

```sh
npm run release:production -- --commit FULL_REVIEWED_COMMIT_SHA --staging-verified
```

For an explicitly owner-approved pilot before all manual cloud acceptance checks are complete, use `--owner-approved-pilot` instead of `--staging-verified` and record the remaining checks in `docs/LAUNCH.md`. This option does not skip configuration, storage isolation, authentication secrets, clean Git, build or automated test checks. Do not describe that release as fully accepted.

Start with an owner-selected pilot, then promote to general availability. The main website integration branch is `feature/service-portal` in `DigitalDropkick/digital-dropkick-site`. It adds the public `/service-portal/` page, homepage/menu links, and a required build artifact. Astro generates the sitemap entry. Private portal URLs stay out of the main sitemap.

Merge the website PR only after the production portal passes its live checks. Deploy the website from clean, current `main` using its **existing** guarded command in a real terminal on the Linux laptop:

```sh
git pull --ff-only
./scripts/deploy.sh --check-only
./scripts/deploy.sh
```

The VPS sudo prompt stays in that terminal. Do not send a password into chat, alter Caddy, copy individual files into the live webroot, or replace the Front Desk. The Windows SSH key is not assumed to exist on the laptop; use its already-authorized identity. If the guard flags protected production changes, inspect the actual difference before considering `--allow-protected-change`.

After deploy, verify the main page, portal introduction, sitemap, existing booking link, and a complete Front Desk chat flow through `/chat/api/*` and Hermes. A static build alone cannot prove that external path. No old migration/DNS reversal is part of this release.

## Backups and rollback

Publish `READ_ONLY=true` before a coordinated backup, then run:

```sh
node scripts/backup.mjs staging
# Use production only when that environment is configured and read-only.
```

The script exports SQL, retrieves every referenced private R2 object, verifies sizes and SHA-256, and imports the SQL into independent SQLite to check row counts and foreign keys. A complete backup has `manifest.json`; a partial directory without it is not a verified backup. The SQL includes private records and session hashes. Store the complete directory on encrypted storage outside Git; do not email it.

For an app regression, set read-only, record the current Worker deployment/version and D1 bookmark, then use Wrangler's version rollback to a known compatible Worker. Code rollback does not revert D1 or R2. Never reset a production database merely to undo a UI issue.

For data recovery, restore the SQL and objects to **fresh isolated** test resources first. Verify manifests, job counts, immutable estimate decisions, images, and authentication. Restored sessions must be cleared before exposing recovered data, and outbox records must be reconciled with provider logs to avoid re-sending mail. D1 Time Travel is an in-place destructive restore and needs a deliberate incident decision; it covers the database, not R2 objects. [D1 recovery documentation](https://developers.cloudflare.com/d1/reference/time-travel/).

For the main website, run its guarded rollback using the release recorded immediately before deployment:

```sh
./scripts/deploy.sh --rollback PREVIOUS_VERIFIED_RELEASE_NAME
```

That rolls back the static website links without changing the portal's customer records. Keep the portal available in read-only mode when appropriate.
