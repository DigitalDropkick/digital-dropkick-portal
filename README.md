# Digital Dropkick service portal

A working customer portal and shop workspace, built for Digital Dropkick. Graphite surfaces, large type, electric green accents, responsive layouts, and a lightweight illustrated laptop. React/Vite runs on a Cloudflare Worker with Hono, D1, private R2, Turnstile, and Cloudflare Access.

**This repository does not automatically deploy on push.** The portal launched on September 21, 2026; see [the launch record](docs/LAUNCH.md). The default Wrangler configuration is local-only. Checked-in remote examples retain placeholders; completed environment configurations and credentials stay outside Git.

## Run on Windows or Linux

Use Node 24 or newer within the package's supported range.

```sh
npm ci
npm run dev
```

In a second terminal:

```sh
npm run seed:local
```

Open http://127.0.0.1:8787. The seed creates fictional records only. Sign in as `avery@example.test` using the code displayed in the **local test inbox**. `/staff` opens the local staff preview. Local shortcuts are disabled on remote hosts; they are not production credentials.

`npm run dev` builds assets before starting Wrangler. After editing the UI, run `npm run build` and refresh the browser. Worker edits reload automatically. Local data persists in ignored `.wrangler/` storage.

## What works

- Laptop, desktop, phone, tablet, server, website, AI, security, and other intake, with category-specific questions and separate repair, project, and infrastructure workflows.
- Customer email-code sessions; private work history, messages, photos, and exact estimate approval or decline.
- Staff queue, search across records, walk-in intake without email, assessments, immutable estimate revisions, offline approval evidence, status transitions, quality checks, handover notes, hosted invoice links, and per-record JSON export.
- Customer handoff with private job QR codes, PNG/SVG downloads, copy/share and email drafts, customer tickets, and separate staff bench labels. These additions are a local release candidate until explicitly published; see [handoff verification](docs/CUSTOMER-HANDOFF.md).
- Transactional concurrency and idempotency checks; public and internal history; customer and staff notification outbox; bounded retries and explicit provider acceptance status.
- Private normalized PNG storage, metadata stripping, size limits, and per-record quotas.
- Safe local fixtures, remote authentication tests, release guards, and SQL/image backup verification.

## Verify

```sh
npm run check
npm test
npm run release:check
```

Tests use the actual local Workers runtime with D1 and R2. Authentication tests mock outbound Cloudflare certificate, Turnstile, and email requests; **they do not send emails or prove live Cloudflare configuration**. The GitHub workflow runs checks and tests, without deployment credentials.

## Operations and deployment

- [Daily shop workflow](docs/OPERATIONS.md)
- [Customer QR handoff and browser verification](docs/CUSTOMER-HANDOFF.md)
- [Provisioning, costs, release checks, rollback, and remaining gates](docs/DEPLOYMENT.md)
- [Implementation and verification record](docs/VERIFICATION.md)

Staff and customer reply-to: `addam@digital-dropkick.com`. The shop phone remains `(502) 427-9894`.

The main Astro website stays on the existing `sites` VPS. This application runs on its own Cloudflare Worker. Its private pages are excluded from search indexing and from the main site's sitemap. The site integration adds a public introduction page that belongs in the sitemap.

Never commit credentials, customer exports, local database files, screenshots of real customers, `.dev.vars`, or completed environment configs. The provided examples contain only public configuration and placeholders.
