# 8. Database Reconciliation and Implementation Strategy

This is the gate between the read-only live audit and any schema implementation. The audited project is labelled **Production**. This document and the founder spec authorize no database write.

## Audited baseline carried forward

- Live `public` has 16 tables; `support_requests` is absent.
- The remote migration ledger has four entries; three IDs differ from checked-in filenames. Several unchecked migrations have related live objects.
- `verification_events.admin_user_id` is non-null live but nullable in generated types/checked-in intent; a profile-update migration does not match the live own-profile policy set.
- Public `property-images` exists with policies differing from checked-in intent. Nine storage objects versus eight metadata rows were observed; association was not inspected.
- RLS is enabled on all 16 tables, but broad API-role grants exist and `FORCE ROW LEVEL SECURITY` is off; policies/functions/grants together determine access.
- Legacy `accommodation_payments` links payment attempts to inspections. No academic-session obligation, physical-room, reservation, application, or tenancy structure exists live.
- Audit-time counts: seven auth users/profiles, four students, two providers, one admin, three provider rows, three published/verified properties; payment, inspection, payout-account, and assignment tables had zero rows. Counts are historical and must be refreshed before a migration.
- Existing room counts are aggregate by room type, not verified physical rooms. Do not fabricate room inventory from them.

## Founder decisions controlling reconciliation

- Preserve the entire live database and its records, identifiers, payment references/statuses, and Storage objects.
- Academic sessions have university-specific, agency-configured dates.
- Room reservation is acquired before payment, with a five-minute payment-initiation window. Once payment starts, a pending/uncertain result must be reconciled before release.
- Verified payment confirms the reserved room and activates accommodation automatically.
- F-08 settlement and F-09 cancellation/refund are deferred; do not build a final financial flow while unresolved.
- Private application documents require progressive collection, narrow access, access audit, and the confirmed minimum retention rule for expiry-dated additional documents.
- A comprehensive actor-attributed audit trail is required; detailed implementation/retention remains for design.

## Before proposing DDL

1. Translate the founder specification into a traceability matrix of confirmed, provisional, deferred, and open items.
2. Refresh the live catalog, migration ledger, RLS/grants/functions, Storage metadata/policies, and aggregate relationship counts. Do not reuse stale audit-time row counts as current.
3. Compare every checked-in migration’s resulting objects with live definitions. Mark each **applied and matching**, **applied but divergent**, **unapplied**, **partially applied**, or **unverifiable**. Do not infer deployment from timestamps, types, or docs.
4. Investigate the 9-vs-8 property-image object/metadata discrepancy using non-sensitive aggregate/key-presence checks; do not expose filenames or delete objects.
5. Reconcile generated types from the verified live catalog; examine app code and actual RLS predicates. Do not hand-edit types as a substitute for schema truth.
6. Map existing property/room-type pricing and fee semantics to founder-confirmed price rules. Do not narrow “all listed applicable property fees”; surface ambiguous applicability for founder confirmation.
7. Inventory currently configured agency/owner identities without exposing personal data. Decide how owner vs trusted agency admins are represented safely.

## Safe additive rollout strategy

1. Make a production-like staging copy under approved privacy controls. Use synthetic/redacted fixtures for tests.
2. Take and verify restorable database and Storage backups; capture refreshed counts, relationships, grants, policies, indexes, functions/triggers, and remote ledger.
3. Add session/pricing history, physical room inventory, reservation/hold and payment-history structures, support, audit, and document metadata only through individually reviewed additive migrations. No drop/rename/reset or destructive backfill.
4. Do not map aggregate counts to physical room records automatically. De Crown Agency must verify each real room, stable identifier, room type, capacity, and operational state; reconcile totals before booking.
5. Preserve every legacy inspection payment unaltered and distinguish it from the new session booking. Test payment schema compatibility against all live rows before adding FKs/constraints.
6. Add a transactional reservation operation that serializes concurrent claims by physical room/session. Test five-minute pre-initiation expiry, payment-initiation boundary, processing/uncertain retention, conclusive failure/abandonment release, and duplicate requests.
7. Add authenticated status/webhook processing only after F-08 and F-09 are resolved, appropriate legal/financial review is complete, and provider settlement/refund behavior is specified. Defer financial implementation otherwise.
8. Test role matrix/RLS/grants, document access logs and retention, landlord property scoping, room contention, renewal uniqueness, and audit completeness in staging.
9. Production changes require explicit separate approval, backup restore verification, migration dry-run/locking plan, monitoring, maintenance window, and rollback procedure. Afterward reconcile counts, policies, ledger, generated types, Storage and legacy marketplace behavior.

## Prohibited shortcuts

- Applying all unrecorded migrations in timestamp order or marking ledger entries applied without verification.
- Dropping, renaming, deleting, resetting, or destructively backfilling existing structures/data.
- Converting aggregate room counts to invented individual rooms or bedspaces.
- Making tenant documents public or reusing the public listing bucket.
- Charging before an individual room has been reserved.
- Releasing a reservation while payment is processing/uncertain.
- Implementing a settlement, cancellation/refund, escrow, or recovery flow while F-08/F-09 remain deferred.
- Treating inspection as a booking/payment prerequisite or using a browser return as payment verification.

## Expand-contract and rollback

Prefer additive, backward-compatible changes. Deploy inert schema before code only after approval. Keep legacy marketplace payment paths working until explicit retirement is approved and records are preserved. Roll back by disabling the new feature/path; never delete tenant booking/payment/audit data as an automatic rollback.
