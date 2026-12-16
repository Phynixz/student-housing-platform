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

Fill in the values needed for your setup in `.env.local`. Keep this file local: environment files are ignored by Git and must not be committed.

### Environment variables

| Variable                               | Purpose                                                                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Supabase project URL. Use the same project that contains the app’s database and authentication configuration.                         |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key used by the app’s public requests. It is intended for use alongside appropriate Row Level Security policies. |
| `NEXT_PUBLIC_SITE_URL`                 | App origin used to construct authentication confirmation and recovery links. For local development, use `http://localhost:3000`.      |
| `ADMIN_LOGIN_EMAIL`                    | Server-side email for the separate platform admin sign-in.                                                                            |
| `ADMIN_LOGIN_PASSWORD`                 | Server-side password for the separate platform admin sign-in. Use a unique, strong password.                                          |
| `SUPABASE_SECRET_KEY`                  | Server-only Supabase secret key for privileged admin data operations. Never expose it in browser code or use a `NEXT_PUBLIC_` prefix. |
| `PAYSTACK_SECRET_KEY`                  | Server-only key for the legacy payment integration.                                                                                   |
| `PAYSTACK_TEST_SECRET_KEY`             | Server-only `sk_test_` key for exact-room test transactions and legacy-signature verification.                                        |
| `PAYSTACK_LIVE_SECRET_KEY`             | Server-only `sk_live_` key for exact-room live transactions and legacy-signature verification.                                         |
| `EXACT_ROOM_PAYMENTS_ENABLED`          | Set to `true` only after the required migrations and checkout checks have been approved and completed.                                |
| `EXACT_ROOM_PAYMENT_MODE`              | `test` or `live`; use `test` for verification.                                                                                        |
| `EXACT_ROOM_LIVE_PAYMENTS_ENABLED`     | Explicit `true` required to initialize live checkout.                                                                                 |
| `EXACT_ROOM_FINANCIAL_TERMS_APPROVED`  | Explicit `true` required for live checkout after the actual settlement and fee arrangements have been approved.                       |

Set public Supabase variables to the project’s actual values rather than relying on any built-in development fallback. Admin sign-in and privileged admin data access require the admin credentials and Supabase secret key. Exact-room checkout remains disabled unless explicitly enabled; setting a Paystack key alone does not enable it.

After changing environment variables, restart the development server. For hosted deployments, configure them in the hosting provider’s environment settings and redeploy. Never paste secrets into issues, chats, screenshots, or source control.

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
| `/admin/payments`      | Provider payout setup                                |
| `/faq` and `/support`  | Common questions and support                         |

The admin login is separate from regular student and provider accounts. Do not expose admin credentials or the Supabase secret key to users.

## Development checks

```bash
npm run lint
npm run build
```

GitHub Actions also runs dependency installation, lint, and a production build on pushes and pull requests to `main` and `feature/**`.

## Project documentation

The [`docs`](./docs) directory contains the product specification, architecture, database schema, design system, UX flows, and implementation notes. Start with [`docs/README.md`](./docs/README.md).

## Deployment

Deployments are managed through the hosting provider connected to this repository. Configure the required environment variables for the target branch in the hosting provider, and make sure its production or branch-deployment settings match the branch you intend to publish. A GitHub push alone does not guarantee that a specific branch is deployed to the production domain; verify the deploy status and URL in the hosting provider.

Before enabling public signups or payments, verify the database, access policies, email delivery, legal requirements, and production environment settings. The exact-room payment workflow is not complete. Real accommodation payments must remain disabled until the booking/payment safeguards and financial decisions in [Decisions and Open Questions](./docs/tenant-portal-architecture/10-decisions-and-open-questions.md) are completed and approved.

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
  Reconcile the target's existing ledger and schema without repairing or changing
  history. Apply only after explicit approval, a verified backup and an agreed
  recovery plan; neither file has been applied by these checks.
- Configure `NEXT_PUBLIC_SITE_URL` as the actual HTTPS origin and configure Paystack's
  webhook URL as `/api/payments/paystack/webhook`. The handler currently validates the
  legacy `x-paystack-signature` HMAC header using the corresponding mode's secret key;
  Paystack calls that header deprecated, so verify the account sends it before
  enabling payments. The newer `Paystack-Signature` signing-secret header is not
  currently supported.
- In an isolated test environment, use `EXACT_ROOM_PAYMENT_MODE=test`, a test key and
  `EXACT_ROOM_PAYMENTS_ENABLED=true`. Exercise checkout, server verification, duplicate
  webhook delivery, pending and failed transactions, exact-slot allocation, receipt,
  admin retry and paid-but-unallocated recovery. Confirm only one allocation is created.
- Hosted checkout uses a server-generated authorization URL and does not use or require
  a Paystack public key. Configure `PAYSTACK_LIVE_SECRET_KEY` only as a server-side
  secret for the intended live Paystack account; never expose it to the browser.
- Live checkout currently sends no subaccount or transaction-charge split: Paystack's
  account defaults apply. Do not set either live-approval flag until the owner approves
  those actual settlement and charge arrangements, the unresolved financial policies,
  and the complete deployment checks. Never perform a live charge without approval.
- Failed or abandoned gateway results remain protected as uncertain claims until
  conclusively reconciled. The current admin action retries verification; there is no
  automated background reconciliation scheduler or operator release workflow.
