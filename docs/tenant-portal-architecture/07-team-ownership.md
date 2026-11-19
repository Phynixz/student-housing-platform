# 7. Founder and Co-founder Ownership

This defines role boundaries, not assumed individual names. Founder owns product/business policy and agency operations; co-founder owns engineering and technical operations. Both review changes at their boundary.

## Founder — product, finance policy, and agency operations

Accountable for:

- Confirming booking eligibility and whether any manual review is required before reservation/payment. Routine post-payment manual agency approval is not permitted.
- Defining agency users, operational procedures, session setup for each university, and exceptions.
- Approving landlord pricing proposals and effective dates; deciding which listed fees are applicable from reviewed fee definitions.
- Setting tenant experience and eligibility, progressive information/document purposes, support and communication operations.
- Running central room inventory and reservation exception procedures; ensuring rooms are entered accurately.
- Setting renewal/reminder/grace-period operation, maintenance responsibility, routine/major/emergency spending authority, and staff assignment.
- Coordinating legal/data governance, privacy notices, retention schedules, and financial/legal advice.
- Explicitly resolving deferred F-08 settlement and F-09 cancellation/refund questions before financial implementation.

The founder must not treat provisional policy discussion as approved tenant-facing or production behavior.

## Co-founder — engineering and technical operations

Accountable for:

- Maintaining this architecture pack and traceability from approved decisions to APIs, schema design, code, tests, and runbooks.
- Reconciling production schema, migration ledger, generated types, existing RLS/Storage, app queries, and records before proposing schema work.
- Designing additive migrations, staging, backup/restore, rollback, and preservation tests.
- Implementing verified session/role authorization, private document access, room reservation concurrency, server-side payment verification, idempotency, automatic activation, and comprehensive audit instrumentation after approval.
- Building support and agency/landlord workflow tools, observability, accessibility, CI, and recovery.
- Stopping before financial implementation while F-08/F-09 are deferred or any required product/legal rule remains open.

The co-founder does not invent pricing, permission, settlement, refund, or retention policy in code.

## Shared review and approval gates

Both founder and co-founder review:

1. Schema/RLS/Storage changes and permissions affecting tenant, landlord, or agency data.
2. Academic-session, pricing/fee, room reservation, payment verification, activation, renewal, and inventory invariants.
3. Any production database operation, migration, backfill, or data correction.
4. Sensitive data collection, document access/retention, audit access, and account/agency-role grants.
5. Any release enabling booking, payment, room reservation, or tenant activation.

Production changes require separate explicit authorization and the agreed release process. The founder spec and architecture pack are planning references, not deployment approval.

## Collaboration protocol

- Product decisions state context, confirmed/provisional/deferred status, and acceptance criteria.
- Engineering records dependencies and impact before implementation and keeps the decision log synchronized.
- Sensitive transitions require tests jointly reviewed against [03 — Business Workflows](./03-business-workflows.md) and [02 — Roles and Permissions](./02-roles-and-permissions.md).
- Pull requests identify data/security impact, migration status, audit coverage, tests, operational owner, and rollback plan.
