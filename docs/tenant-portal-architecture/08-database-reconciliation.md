# 8. Database Reconciliation and Implementation Strategy

This is the gate between a read-only live audit and any schema implementation. The following baseline is a historical audit snapshot labelled **Production**, not a current deployment claim. No live database was accessed while completing the target architecture. This document and the founder specification authorize no database write.

## Audited baseline carried forward

- Live `public` has 16 tables; `support_requests` is absent.
- The remote migration ledger has four entries; three IDs differ from checked-in filenames. Several unchecked migrations have related live objects.
- `verification_events.admin_user_id` is non-null live but nullable in generated types/checked-in intent; a profile-update migration does not match the live own-profile policy set.
- Public `property-images` exists with policies differing from checked-in intent. Nine storage objects versus eight metadata rows were observed; association was not inspected.
- RLS is enabled on all 16 tables, but broad API-role grants exist and `FORCE ROW LEVEL SECURITY` is off; policies/functions/grants together determine access.
- Legacy `accommodation_payments` links payment attempts to inspections. No academic-session obligation, physical-room, reservation, application, or tenancy structure exists live.
- Audit-time counts: seven auth users/profiles, four students, two providers, one admin, three provider rows, three published/verified properties; payment, inspection, payout-account, and assignment tables had zero rows. Counts are historical and must be refreshed before a migration.
- Existing room counts are aggregate by room type, not verified physical rooms. Do not fabricate room inventory from them.

## Confirmed decisions controlling reconciliation

- Preserve the entire live database and its records, identifiers, payment references/statuses, and Storage objects.
- Students select an exact physical room. Private rooms allow one occupant; shared rooms allow one booking per verified occupancy unit up to verified capacity. Features such as self-contained are separate from occupancy arrangement.
- Each booking claims one internal room occupancy token; the token is not a marketed or student-selectable bedspace. Holds and allocation are bound to that exact room/token.
- Academic sessions are institution-specific, their end date is exclusive, and sessions at the same institution cannot overlap. Room claims remain date-aware using half-open intervals.
- The exact room/token is held before checkout. The five-minute window applies only to payment initiation. Only an uninitiated expired hold is released by expiry; pending/uncertain payment retains the token.
- Independently verified successful payment automatically allocates the exact selected room/token. No routine post-payment agency allocation and no silent substitution.
- Agency controls and verifies physical inventory. Aggregate room counts must never be converted into invented rooms or capacity.
- F-08 settlement and F-09 cancellation/refund remain unresolved; do not activate financial processing or assume a remedy while unresolved.
- Private application documents require progressive collection, narrow access, access audit, and the confirmed minimum retention rule for expiry-dated additional documents.
- A comprehensive actor-attributed audit trail is required; detailed implementation/retention remains for design.

## Engineering design fixed for implementation planning

- Use verified per-room occupancy-token rows (exactly one token per verified capacity unit); a room-row lock and database claim guard serialize overlapping token claims. Private rooms can claim token 1 only. Token count/capacity changes use audited inventory operations and cannot invalidate active claims.
- Bind reservation to room, property, room type, token, institution/session, and immutable session-date/price snapshots with composite foreign keys and guarded state transitions. Enforce student/request idempotency key plus request fingerprint.
- Keep one consistent lock order: student/session guard when applicable → physical room → reservation → payment obligation → attempt/transaction → inbox/outbox/audit. Ingestion and work leasing commit separately before this sequence.
- Commit payment intent and initialization outbox before calling the provider. Reuse a stable provider idempotency key/reference; if provider initiation is not idempotent, reconcile the original reference before retrying.
- Persist authenticated provider events idempotently; independently verify transaction identity, amount, currency, merchant/account, reference ownership, and final status. Reconcile missed callbacks on a schedule.
- Atomically allocate the same room/token on verified success. If allocation alone fails, retain verified payment and token and persist retry work. Retries target only the originally selected room/token; late or duplicate successes remain durable reconciliation evidence.
- The expiry worker locks room then reservation and rechecks state/deadline. It can expire only an uninitiated hold. A conclusive failure is an explicit state transition, not timer expiry; release/retry requires the approved retry/cancellation policy.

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
4. Do not map aggregate counts to physical room records automatically. De Crown Agency must verify each real room, stable identifier, room type, positive maximum occupancy, private/shared arrangement, independent features, and operational state; reconcile totals before booking.
5. Preserve every legacy inspection payment unaltered and distinguish it from the new session booking. Test payment schema compatibility against all live rows before adding FKs/constraints.
6. Add audited room tokens and a transactional reservation operation that binds one token to the exact physical room. Lock the room and serialize overlapping-date token claims. Test private-room exclusivity, last-token races, capacity/status edits, session overlap, five-minute pre-initiation expiry, expiry/payment-initiation race, pending/uncertain retention, and idempotent requests.
7. Add payment-intent persistence/outbox, provider inbox deduplication, server-side verification, periodic reconciliation, automatic exact-token allocation, and allocation retry. Keep provider side effects outside database transactions. Do not release capacity on a timeout or unknown outcome.
8. Enable real payment initiation only after F-08/F-09, duplicate-success remedy, merchant-of-record/payout responsibility, permanent exact-room failure remedy, and the emergency-inventory MVP boundary are explicitly approved and legally/financially reviewed. Resolve student-level overlapping-booking policy before enabling cross-session concurrent behavior. Until then, test with synthetic provider events only.
9. Test role matrix/RLS/grants, document access logs and retention, landlord property scoping, room contention, student/session guard, provider replay, allocation recovery, renewal uniqueness, and audit completeness in staging.
10. Production changes require explicit separate approval, backup restore verification, migration dry-run/locking plan, monitoring, maintenance window, and rollback procedure. Afterward reconcile counts, policies, ledger, generated types, Storage and legacy marketplace behavior.

## Prohibited shortcuts

- Applying all unrecorded migrations in timestamp order or marking ledger entries applied without verification.
- Dropping, renaming, deleting, resetting, or destructively backfilling existing structures/data.
- Converting aggregate room counts to invented individual rooms or bedspaces.
- Making tenant documents public or reusing the public listing bucket.
- Charging before an individual room has been reserved.
- Releasing a reservation while payment is processing/uncertain or unknown.
- Releasing an initiated reservation by the five-minute expiry timer.
- Implementing settlement, cancellation/refund, escrow, or money-movement remedies while F-08/F-09 remain deferred. Technical payment-event reconciliation and exact-room allocation recovery are required engineering safeguards and are not prohibited.
- Treating inspection as a booking/payment prerequisite or using a browser return as payment verification.

## Expand-contract and rollback

Prefer additive, backward-compatible changes. Deploy inert schema before code only after approval. Keep legacy marketplace payment paths working until explicit retirement is approved and records are preserved. Roll back by disabling the new feature/path; never delete tenant booking/payment/audit data as an automatic rollback.
