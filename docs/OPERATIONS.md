# Working from the shop

1. Open `/staff` and sign in through Cloudflare Access with `addam@digital-dropkick.com`. The application also checks the active staff membership in D1. Customer sign-in does not grant staff access.
2. Review the queue, or create a walk-in. Email is optional for an assisted customer; give them their reference and agree on a contact method. A later login with the same email associates their existing records.
3. Review the intake. Correct the category before quoting if needed. Category changes preserve the original request. The server chooses the appropriate workflow for outages, migrations, device repairs, and project work.
4. Publish the assessment and a clear next action. Record uncertainty rather than declaring untested findings.
5. Prepare the exact scope, exclusions, line items, tax, discount, and approved terms. The app supplies no automatic fees or repair policies. Each published revision is immutable. A revised estimate requires a fresh approval.
6. The customer approves or declines the displayed revision and total. For a phone or in-person decision, record who agreed, when, and what was reviewed; the audit records the staff member as the actor.
7. Advance through the available stages. Paid work requires approval of the current estimate. Completion requires recorded checks and handover details. The record stays available after completion.
8. Use customer messages for information the customer should see, and internal notes for shop-only information. Image visibility follows the selected message visibility. Never store passwords, device unlock codes, private keys, or payment-card data in either area.

## Notifications

Customer actions also queue a notification to the staff address. Messages and decisions are saved before notification delivery is attempted. The five-minute scheduled dispatcher retries failures up to six attempts. “Accepted by email provider” does not mean delivered or read. Check Cloudflare's email logs for delivery, bounce, or suppression details.

The **Process due notifications** button processes eligible pending/retry messages. It does not override a recipient suppression or reset exhausted attempts. Resolve the cause first; the database record and audit history remain intact. A manual reset of an exhausted notification requires an owner to review the exact record, destination, and provider log to avoid duplicate mail.

Cloudflare's native sending API does not document a provider idempotency key. The outbox prevents ordinary duplicate processing, but an uncertain provider response or worker termination can result in a duplicate notice on retry. Notice links do not mutate work. Estimate decisions and intake submissions remain idempotent. The optional Resend adapter uses provider idempotency keys.

Staging permits email only to `addam@digital-dropkick.com`. Local mail is a sink and is never reported as sent.

## Photos and exports

JPEG, PNG, and WebP input is converted by the browser into a bounded PNG, then validated, decoded, and rewritten by the Worker. Only normalized PNG is stored. Maximum stored size is 5 MB; maximum eight images per work record. Customers cannot access another customer's images or staff-only images.

**Export record** produces JSON for one work record, including staff-only history. Handle it as private customer information. Use the backup procedure for a complete database and image copy; a record export alone is not a recoverable system backup.

## Limits and intentional pilot boundaries

- Single shop, USD estimates, one initial owner account; roles exist but no staff-management UI yet.
- No SMS, payment collection, accounting synchronization, inbound email parsing, automatic appointment booking, or real-time push. An invoice link does not mark a job paid. Replies go to the owner's normal mailbox.
- Existing service policies and the terms attached to an estimate remain the source of commercial terms. Confirm the portal privacy notice and retention practice before live customer intake.
- Customer history pages load 50 jobs at a time. A work record returns its full event history; revisit event pagination if an unusually long case grows large.
- Category drafts stay in the current browser page, not persistent browser storage. Reloading discards an unsent draft. Copy important unsent text before reloading after a connection problem.
- Use an owner-selected pilot before general release. No real customer data has been imported by the local seed or tests.
