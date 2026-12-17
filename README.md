# Student Housing Platform

A student accommodation marketplace designed to help students discover and compare housing, understand listing details and costs, and request property inspections. The first market focus is KWASU / Malete, with the product structured to support other universities over time.

## What’s in the app

- Search and browse published properties, with location, budget, and room-type filters.
- View property details, facilities, fees, availability updates, and trust information.
- Create an account, save properties, request inspections, and manage eligible requests.
- Onboard property providers, submit listings, and manage property information.
- Review providers, listings, reports, support requests, and payout setup in the private admin workspace.
- Read the FAQ, support information, and draft privacy and terms pages.

Property verification and approval indicate that a listing has gone through the platform’s review workflow; they are not a guarantee of a property’s condition or continuing availability.

## Technology

- Next.js App Router, React, and TypeScript
- Tailwind CSS
- Supabase Auth, Postgres, Row Level Security, and Storage
- Paystack checkout for exact-room bookings, disabled until explicitly configured
- ESLint and GitHub Actions for code-quality checks

## Run locally

### Requirements

- Node.js 20 or later
- npm
- Access to the Supabase project used by the app

### Install and start

```bash
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

On macOS or Linux, use `cp .env.example .env.local` instead of `Copy-Item`.

Fill in the values needed for your setup in `.env.local`. Keep this file local: actual environment files are ignored by Git and must not be committed. Only the placeholder `.env.example` is intended for sharing.

### Environment variables

| Variable | Purpose | Requirement for deployed test | Exposure | Placeholder | Source / deployment |
| --- | --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase API and storage URL | Required | Public | `https://YOUR-PROJECT.supabase.co` | Test Supabase project settings; set for build and runtime |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public Supabase API key; RLS still applies | Required | Public | `sb_publishable_YOUR_KEY` | Test Supabase API keys; set for build and runtime |
| `NEXT_PUBLIC_SITE_URL` | Authentication links and payment callback origin | Required | Public | `https://YOUR-TEST-DOMAIN` | Your deployed HTTPS origin; set for build and runtime |
| `SUPABASE_SECRET_KEY` | Signup profile verification, privileged admin, storage and payment RPCs | Required | Server only | `sb_secret_YOUR_KEY` | Use the key for the same Supabase project; deploy as a server secret |
| `ADMIN_LOGIN_EMAIL` | Agency admin login | Required for admin workflows | Server only | `admin@example.test` | Choose an admin login; deploy as a secret |
| `ADMIN_LOGIN_PASSWORD` | Admin login and session signing | Required for admin workflows | Server only | `YOUR_STRONG_PASSWORD` | Generate a unique strong password; deploy as a secret |
| `PAYSTACK_TEST_SECRET_KEY` | Exact-room initialization and verification | Required unless the fallback below contains an `sk_test_` key | Server only | `sk_test_YOUR_KEY` | Paystack test API keys; deploy as a secret |
| `PAYSTACK_SECRET_KEY` | Legacy integration; test-key fallback for exact-room checkout | Optional when `PAYSTACK_TEST_SECRET_KEY` is set; required for legacy payment verification | Server only | `sk_test_YOUR_KEY` | Paystack test API keys; deploy only if needed as a secret |
| `PAYSTACK_TEST_WEBHOOK_SIGNING_SECRET` | Authenticates current test webhook signatures | Required when the test dashboard sends `Paystack-Signature`; recommended for the deployed test | Server only | `whsec_YOUR_TEST_SECRET` | Paystack test webhook signing settings; deploy as a secret |
| `EXACT_ROOM_PAYMENTS_ENABLED` | Exact-room checkout switch | Set `true` after test setup | Server only | `false` | Deployment configuration |
| `EXACT_ROOM_PAYMENT_MODE` | Selects test or live gateway | Set `test` | Server only | `test` | Deployment configuration |
| `PAYSTACK_LIVE_SECRET_KEY` | Live exact-room initialization and verification | Not required; leave unset | Server only | `sk_live_YOUR_KEY` | Paystack live API keys; do not deploy for test |
| `PAYSTACK_LIVE_WEBHOOK_SIGNING_SECRET` | Authenticates current live webhook signatures | Not required; leave unset | Server only | `whsec_YOUR_LIVE_SECRET` | Paystack live webhook settings; do not deploy for test |
| `EXACT_ROOM_LIVE_PAYMENTS_ENABLED` | Live checkout gate | Leave `false` or unset | Server only | `false` | Deployment configuration |
| `EXACT_ROOM_FINANCIAL_TERMS_APPROVED` | Live financial approval gate | Leave `false` or unset | Server only | `false` | Deployment configuration |
| `NODE_ENV` | Next.js runtime and secure-cookie behavior | Managed by Next.js / hosting provider | Runtime | `production` | Do not manually override for deployment |
| `OPENAI_API_KEY` | Optional local Supabase Studio AI integration only | Not required for the application | Local CLI secret | `YOUR_OPENAI_API_KEY` | Supabase local Studio configuration; do not deploy for this test |

Use the intended isolated test Supabase project; missing public settings now fail explicitly instead of selecting another project. Exact-room test checkout accepts `PAYSTACK_TEST_SECRET_KEY`, or `PAYSTACK_SECRET_KEY` **only if** it starts with `sk_test_`. A nonempty dedicated test key takes precedence and an invalid dedicated key does not fall back. The legacy name does not enable checkout: set the test mode, switch and HTTPS origin explicitly. Never use live credentials for the test.

After changing environment variables, restart the development server. For hosted deployments, configure them in the hosting provider’s environment settings and redeploy. Never paste secrets into issues, chats, screenshots, or source control.

Netlify's secret scanner ignores `EXACT_ROOM_PAYMENT_MODE` because its `test`
value is not a credential and can match ordinary text. It also ignores
`SECRETS_SCAN_OMIT_KEYS` itself: its value is a non-secret list of variable
names, not a credential. The `netlify.toml` setting overrides any list set in
Netlify's environment settings. If another non-secret value needs an exception,
review it and add its key to that list without omitting real credentials or
disabling secret scanning.
See [Netlify's secret-scanning configuration](https://docs.netlify.com/build/environment-variables/secrets-controller/#configure-secret-scanning).

## Supabase setup

The SQL files under [`supabase/migrations`](./supabase/migrations) do not by themselves establish the state of an existing database. Do **not** apply the entire migration chain to an existing project: its live schema and migration ledger may differ from the checked-in files. First reconcile the live catalog, policies, storage, and migration history, and test individually reviewed changes in a separate staging environment. Production changes require explicit approval and a verified backup and rollback plan. See [Database Reconciliation](./docs/tenant-portal-architecture/08-database-reconciliation.md).

Some checked-in features require database objects that may not be present in a particular environment, including `support_requests`. Verify the live schema before relying on them; a migration file is not proof that its changes are deployed.

For signup confirmation and password recovery:

1. In the correct Supabase project's **Authentication → Providers → Email**, enable **Confirm email**. The app refuses signup when this setting cannot be verified or is disabled.
2. In **Authentication → URL Configuration**, set **Site URL** to the deployed HTTPS origin and allow that origin's callback paths, for example `https://YOUR-DOMAIN/**`. Add any authorized preview origin separately; local URLs are for local development only. A site-root-only entry does not allow `/auth/confirm` or `/auth/recover`.
3. Set `NEXT_PUBLIC_SITE_URL` to the same deployment's HTTPS origin. Production signup and recovery require this setting; development may use the request origin.
4. After deploying support for token-hash callbacks, update **Authentication → Emails → Templates → Confirm signup** using the checked-in template. New links can be opened on another device; older PKCE and implicit links remain supported. The template is not updated automatically.
5. Configure an SMTP provider in Supabase before relying on confirmation email delivery to real users.
6. See [`supabase/templates/README.md`](./supabase/templates/README.md) for email-template and sender setup.

## Useful routes

| Route                  | Purpose                                              |
| ---------------------- | ---------------------------------------------------- |
| `/`                    | Marketplace homepage                                 |
| `/explore`             | Search and filter published properties               |
| `/properties/[slug]`   | Property details                                     |
| `/signup` and `/login` | Student and provider account access                  |
| `/account`             | Student account and saved homes                      |
| `/list-property`       | Provider workspace and property management           |
| `/admin/sign-in`       | Private platform admin sign-in                       |
| `/admin/reviews`       | Provider, listing, report, and support review queues |
| `/admin/inventory`     | Physical rooms and academic sessions                 |
| `/admin/payments`      | Room payment exceptions, allocations and payouts    |
| `/faq` and `/support`  | Common questions and support                         |

The admin login is separate from regular student and provider accounts. Do not expose admin credentials or the Supabase secret key to users.

## Development checks

```bash
node --experimental-test-module-mocks --test
npm run lint
npx tsc --noEmit
npm run build
```

GitHub Actions also runs dependency installation, lint, and a production build on pushes and pull requests to `main` and `feature/**`.

## Project documentation

The [`docs`](./docs) directory contains the product specification, architecture, database schema, design system, UX flows, and implementation notes. Start with [`docs/README.md`](./docs/README.md).

## Deployment

Deployments are managed through the hosting provider connected to this repository. Configure the required environment variables for the target branch in the hosting provider, and make sure its production or branch-deployment settings match the branch you intend to publish. A GitHub push alone does not guarantee that a specific branch is deployed to the production domain; verify the deploy status and URL in the hosting provider.

Before enabling public signups or payments, verify the target database schema, access policies, email delivery, legal requirements, and environment settings. Exact-room checkout supports Paystack test mode with server-side verification and automatic allocation; keep live payments disabled until the financial decisions in [Decisions and Open Questions](./docs/tenant-portal-architecture/10-decisions-and-open-questions.md) are approved.

### Exact-room payment deployment checks

- Identify the intended Supabase project explicitly and inspect its catalog and
  migration ledger read-only; do not infer its environment from a local link.
  Confirm the existing tenant-booking foundation, verified physical rooms and
  occupancy slots, `create_exact_room_hold`, `start_tenant_booking_payment`,
  `record_tenant_booking_payment_outcome`, `allocate_exact_room_for_paid_booking`,
  and student booking history are present. Verify the shared-room allocation
  guard from `202612040002_fix_shared_room_allocation.sql` is installed.
- Review and test `202612130002_exact_room_payment_obligations.sql` followed by
  `202612130003_exact_room_checkout.sql` against a separate, representative
  database. Confirm snapshot immutability, owner-scoped reads, service-only
  payment RPCs, occupancy constraints, duplicate events and concurrent allocation.
  For development testing, apply the required additive migrations only to an
  isolated development database after verifying its prerequisites. Reconcile any
  existing ledger and schema without repairing or changing history. Production
  changes still require explicit approval, a verified backup and an agreed recovery
  plan; neither file has been applied by these checks.
- Configure `NEXT_PUBLIC_SITE_URL` as the actual HTTPS origin and configure Paystack's
  **test** webhook URL as `https://YOUR-TEST-DOMAIN/api/payments/paystack/webhook`
  in **Developers → API configuration**. Generate the test webhook signing secret
  there and configure it as `PAYSTACK_TEST_WEBHOOK_SIGNING_SECRET` server-side.
  Ensure `charge.success` events reach this endpoint; do not use the live dashboard.
  The handler verifies the current
  `Paystack-Signature` timestamped HMAC using the mode-specific webhook signing secret,
  checks the timestamp within five minutes, and accepts a matching signature during
  signing-secret rotation. The deprecated `x-paystack-signature` is also supported
  during migration using the corresponding mode's API secret key.
- In an isolated test environment, use `EXACT_ROOM_PAYMENT_MODE=test`, a test key and
  signing secret, and `EXACT_ROOM_PAYMENTS_ENABLED=true`. Keep the live checkout flags
  false and do not configure live credentials. Exercise checkout, server verification,
  duplicate webhook delivery, pending, abandoned, failed and uncertain transactions,
  exact-slot allocation, receipt, admin retry and paid-but-unallocated recovery.
  Confirm only one allocation is created.
- Hosted checkout uses a server-generated authorization URL and does not use or require
  a Paystack public key. Configure `PAYSTACK_LIVE_SECRET_KEY` only as a server-side
  secret for the intended live Paystack account; never expose it to the browser.
- Live checkout currently sends no subaccount or transaction-charge split: Paystack's
  account defaults apply. Do not set either live-approval flag until the owner approves
  those actual settlement and charge arrangements, the unresolved financial policies,
  and the complete deployment checks. Never perform a live charge without approval.
- Only a server-verified terminal failure releases a payment-started reservation.
  Pending, abandoned and inconclusive results retain the exact slot until reconciled;
  the initial hold expiry does not release a payment-started reservation. Students can
  recheck an unresolved payment from their booking status; the admin action also
  supports retrying verification. There is no automated reconciliation scheduler.

### Deployed test database checklist

The target database's existing migration ledger and prerequisite schema must be
checked before applying anything; the repository alone cannot show what the target
already has. Do not reset a database or replay an unreconciled history. In ascending
order, the recent workflow migrations to reconcile are:

1. `202612040001_public_room_discovery.sql`,
   `202612040002_fix_shared_room_allocation.sql`,
   `202612040003_student_exact_room_bookings.sql` (discovery and booking).
2. `202612110001_add_reported_physical_room_count.sql`,
   `202612120001_fix_staged_property_photo_policies.sql` (landlord submission).
3. `202612130001_atomic_listing_review.sql`,
   `202612130002_exact_room_payment_obligations.sql`,
   `202612130003_exact_room_checkout.sql` (review and payment).
4. `202612150001_listing_readiness.sql`,
   `202612160001_record_verified_exact_room_failures.sql`,
   `202612160002_automatically_assign_booking_session.sql` (publication, failure
   handling and automatic session assignment).
5. `202612170001_publish_approved_property_details.sql`,
   `202612170002_proposed_room_ranges.sql` (automatic publication and optional
   landlord-proposed room ranges).

Earlier schema, storage, inventory and authentication migrations are prerequisites;
this is not a complete fresh-project migration list. Confirm private
`property-images` and `property-detail-staging` buckets and their policies, signup
confirmation and SMTP, an open academic session for the property's institution,
and agency-managed physical rooms. Use `/admin/inventory` to add a missing
institution, create and activate its session, and register physical rooms after
the listing is verified and published. Landlords may suggest numbered ranges
in property details; the agency confirms a room type, capacity and features for
each range before registration. A conflicting room identifier prevents the
whole range from being registered; register remaining rooms individually.
Apply only missing, reviewed migrations
to the intended test environment. Production changes require separate approval.
