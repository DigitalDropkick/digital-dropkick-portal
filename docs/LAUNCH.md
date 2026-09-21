# September 21, 2026 launch record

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

Production URLs, deployment versions, website release and post-publication checks will be appended after they are verified.
