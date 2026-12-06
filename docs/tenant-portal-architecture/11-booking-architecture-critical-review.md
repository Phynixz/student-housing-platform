# 11. Exact-Room Booking Architecture — Critical Review

**Review date:** 2026-11-30
**Review scope:** read-only review of the proposed architecture and checked-in migration source. No live database was accessed, and no deployment or applied-migration status is inferred.

## Executive summary

The founder-approved direction is sound: a student commits to an actual physical room, one booking consumes one occupancy unit, private rooms cap at one student, shared rooms cap at verified capacity, and independently verified payment must allocate the exact held room automatically.

The proposed architecture is not yet a complete implementation contract. Its room-row lock-and-count approach can be safe, but only if every reservation, release, allocation, inventory change, worker, and privileged write follows one exact locking protocol. The document does not yet resolve the slot representation, the full lock order across workers and provider events, student-level duplicate holds, or session-overlap policy. It also describes payment initiation and allocation recovery more fully than the external payment-initiation recovery boundary.

The checked-in foundation migrations are not an exact-room implementation: reservations bind to a room type, capacity is aggregate, and an agency administrator assigns a physical room after payment. They cannot be treated as an already-safe base for the founder-confirmed commitment. The new schema and transition path must enforce the selected room/slot before any payment-capable rollout.

**Verdict: Ready after specified changes.** The model is viable, but the corrections in this review are preconditions for migration design. Financial implementation remains blocked by founder-deferred F-08 settlement and F-09 cancellation/refund decisions. The live schema, data, and migration ledger must also be reverified read-only before DDL planning.

### Severity meaning

- **Critical:** blocks implementation of the affected booking/payment phase.
- **High:** must be resolved before production.
- **Medium:** should be addressed during implementation.
- **Low:** improvement that does not change the safety invariant.

## Critical findings

### C-1 — The authoritative occupancy-slot enforcement mechanism is not selected

**Severity: Critical — blocks room-hold implementation until resolved.**

The proposed model uses one reservation row with `occupancy_units = 1`, then counts overlapping rows while holding a `property_rooms` row lock. This is a valid serialization design if every capacity-affecting write is forced through the same trusted database operation and all writers lock the room before changing reservation/allocation/inventory state. A row-local `CHECK` cannot enforce a cross-row sum, and a lock convention alone does not protect against a future RPC, trigger, service-role write, or agency path that omits that lock.

**Recommended correction:** represent the internal occupancy units as stable capacity tokens per physical room. Each reservation claims exactly one token; the token is not a marketed bed or a separately selected physical room. Keep the room-row lock for capacity edits and consistent workflow ordering, and add a database-enforced no-overlap-per-token invariant for active claims when the deployed PostgreSQL extension/operator support is verified. For a held reservation, expiry must be an explicit state transition that releases the token; do not make a time-dependent partial-index predicate. If the required range exclusion facility is unavailable, retain the room-lock/count method only with all table writes revoked outside audited RPCs/triggers and with concurrency tests proving every writer follows the protocol.

Also enforce one token claim per booking with a unique relationship and a composite room/token foreign key. For `private`, only one token is eligible; for `shared`, up to the verified maximum are eligible. A reservation must never carry multiple units.

The proposed one-row/count model is at [01 — Database Architecture](01-database-architecture.md#L190) and its lock requirement at [the concurrency section](01-database-architecture.md#L302). The checked-in reservation has no physical-room or slot reference at all: [foundation migration](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql#L44).

### C-2 — Payment initiation lacks a durable external-call recovery contract

**Severity: Critical — blocks payment implementation.**

The design records payment initiation before making the provider request, which correctly prevents an expiry worker from releasing a room after a payment may have started. But the database and provider call cannot commit atomically. If the server crashes after setting `payment_pending` but before the provider receives the request, the reservation can remain held indefinitely. If the request reaches the provider but the response is lost, retrying without a provider-supported idempotency key may create a second charge. An allocation outbox alone does not solve this payment-initialization gap.

**Recommended correction:** define a durable payment-initiation intent/outbox and stable attempt/reference before the network call. Specify provider idempotency support and request-key reuse. A worker or retry path must reuse the same provider intent/reference where supported; otherwise it must query/reconcile that reference before creating another provider transaction. Add a scheduled reconciliation path independent of webhook delivery. Distinguish “intent committed,” “provider request acknowledged,” “provider outcome pending/unknown,” and “verified terminal result.” Do not release the room or issue a second charge while the original attempt may have succeeded.

The design's payment boundary is described at [the payment lifecycle](01-database-architecture.md#L315); it does not yet specify durable retry for the external initialization call. F-08 and F-09 also remain launch gates: [roadmap Phase 5](09-implementation-roadmap.md#L55) and [founder specification](../DE_CROWN_FOUNDER_DECISIONS_ARCHITECTURE_SPEC.md#L711).

### C-3 — F-08/F-09 remain unresolved financial policy gates

**Severity: Critical — blocks payment launch and post-payment exception handling.**

The architecture correctly says settlement and cancellation/refund behavior remain deferred. That means duplicate successful charges, payment success after a room becomes unhonourable, chargebacks/reversals, and verified payment followed by permanent allocation failure do not yet have an approved financial remedy. Automatic allocation and durable recovery can be designed, but they cannot safely be treated as a complete production payment system without the funding, refund, and escalation policies.

**Required boundary:** continue non-financial inventory/hold work only under approved scope. Do not accept real payments or promise a refund/compensation outcome until F-08/F-09 and the unhonourable-room remedy are approved. Preserve every charge and provider reference for manual reconciliation in the meantime.

The deferrals are explicit in [10 — Decisions and Open Questions](10-decisions-and-open-questions.md#L50) and [the founder specification](../DE_CROWN_FOUNDER_DECISIONS_ARCHITECTURE_SPEC.md#L711).

## High-priority findings

### H-1 — Lock ordering is inconsistent across the proposed workers and event processing

**Severity: High — must be resolved before production concurrency tests.**

The architecture prescribes student/session guard → room → booking → attempt → outbox/event locks, but other steps insert/deduplicate a provider event before locking the booking/room. It also proposes claiming outbox work with `SKIP LOCKED` and expiring batches of holds. If a worker locks an outbox/booking row first and then waits on a room while a callback holds the room and waits on that row, a deadlock is possible. `SKIP LOCKED` does not fix a lock-order inversion.

**Recommended correction:** document and implement one lock order for each transaction. Candidate discovery must not retain a booking lock before acquiring the room lock. Claim outbox work in a short lease transaction, commit the claim, then process in a separate transaction using the room-first order. Similarly, persist webhook receipt in an inbox transaction, commit it, then process it with a worker that follows the booking/room lock order. Re-read all mutable state after locks. Exercise deadlock/serialization retry paths with concurrent connections.

See [the proposed lock order and worker flow](01-database-architecture.md#L302) and the existing [hold-expiry implementation](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql#L700).

### H-2 — Student-level duplicate booking and payment-claim semantics are incomplete

**Severity: High — must be resolved before hold/payment implementation.**

An idempotency key prevents replay of the same request only if the caller reuses it and the server verifies the complete immutable request. A student can still send two different keys and create two holds for the same room/session, or create separate holds for different rooms. F-11 permits multiple active *applications*; it does not decide the number of active room holds or payment attempts. The proposed student/session guard is acquired at payment initiation, not necessarily when a hold is created. A unique active stay does not prevent two payment attempts racing before either stay exists.

**Recommended correction:** persist a canonical request fingerprint and require exact-parameter equality on idempotent replay. Enforce one claimed occupancy token per booking. Add a student/session payment-confirmation claim that serializes payment initiation through conclusive failure or completed allocation. Decide whether duplicate holds for the same student, room, and overlapping session are prohibited. Do not conflate multiple applications with multiple room reservations.

The open policy is acknowledged at [student/session confirmation guard](01-database-architecture.md#L364) and [F-11](10-decisions-and-open-questions.md#L27); the checked-in `create_tenant_booking` has no idempotency key: [migration](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql#L763).

### H-3 — Academic-session overlap policy conflicts with the proposed availability model

**Severity: High — founder/product decision required before session migration design.**

The proposed design handles overlapping session date ranges at the room level, but the checked-in `202611300002` trigger rejects any overlapping academic sessions for one university, regardless of session status. The documents do not clearly state whether that prohibition is the desired product rule or only a current implementation choice.

If overlap is prohibited, document it as a product invariant and retain the serialized session guard; room-range checks remain useful for legacy, manually corrected, or cross-session data. If overlap is allowed, the existing trigger must not remain as-is, and every room-slot claim must enforce date overlap. In either case, half-open `[start, end)` intervals are sufficient only if `ends_on` is explicitly defined as the first unoccupied day (for example, checkout day). If the end date is intended to be occupied, the stored range must represent that unambiguously.

Also decide whether a student may hold two bookings in different rooms whose sessions overlap. F-11 limits confirmations per session ID, not necessarily across overlapping date ranges. A session-ID unique index alone would permit two simultaneous stays in different sessions.

Evidence: [session overlap trigger](../../supabase/migrations/202611300002_admin_inventory_management.sql#L3), [proposed range handling](01-database-architecture.md#L210), and [F-11](10-decisions-and-open-questions.md#L27).

### H-4 — Exact-room operational changes must protect every active hold, not only allocations

**Severity: High — must be resolved before inventory write paths are enabled.**

The proposed document says capacity/status/blockout changes must share the room lock, but its blockout text specifically rejects conflicts with paid/pending commitments and does not clearly include an unexpired hold. An unexpired hold is already the student's exact-room commitment. A room cannot be taken offline or its capacity/arrangement reduced if doing so would invalidate that hold. The same applies to a reservation whose payment outcome is uncertain.

The current inventory trigger checks allocated/reconciliation bookings and aggregate room-type capacity, not exact-room pending reservations; exact-room reservation references do not exist in that migration. Require all inventory changes to lock the exact room and reject or explicitly escalate conflicts with any active slot claim. Emergency maintenance needs a separate operational exception, not ordinary status editing.

Evidence: [proposed operational blockouts](01-database-architecture.md#L201), [current inventory guard](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql#L412), and [status RPC](../../supabase/migrations/202611300002_admin_inventory_management.sql#L182).

### H-5 — Provider amount/reference integrity needs explicit persistent fields and discrepancy states

**Severity: High — must be resolved before payment verification is implemented.**

The proposed target describes checking amount, currency, merchant/account, and provider reference, but the checked-in `tenant_booking_payment_attempts` stores only booking ID, reference, status, and reason. The outcome RPC accepts a reference and outcome, with no amount, currency, provider transaction ID, event ID, or verified evidence fields. Its comment correctly puts verification responsibility on the caller; the database therefore needs enough immutable attempt/obligation data to detect a verifier passing the wrong transaction or amount.

**Recommended correction:** bind each attempt to exactly one obligation and reservation using foreign keys that prevent cross-booking references; snapshot expected amount/currency and provider/account; persist provider transaction identity and verification outcome/time. Treat a provider-confirmed charge with wrong amount/currency or mismatched merchant as a durable discrepancy that retains the room while reconciled; do not downgrade it to “no payment” and release capacity. Deduplicate both webhook delivery and provider transaction identity, and make terminal state updates monotonic except for an explicitly modelled late-success correction.

Evidence: [attempt table](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql#L87), [outcome RPC](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql#L1000), and [target payment requirements](01-database-architecture.md#L315).

### H-6 — The current allocation path is incompatible with automatic exact-room allocation

**Severity: High — current migration cannot be used unchanged for the confirmed journey.**

The existing reservation has no `property_room_id`; the room is chosen only by an agency after the payment is marked `paid_awaiting_allocation`. The allocation table requires an agency user's `assigned_by_user_id`, and its guard requires `private.is_admin()`. The guard rejects every overlapping allocation to the same room, so it cannot represent shared occupancy. The unique booking constraint prevents duplicate allocations, but it does not make the selected room exact because the booking contains no selected room.

**Recommended correction:** add an immutable selected room and one slot claim to the reservation; make allocation reference that exact room/slot through a composite foreign key; permit only the trusted automatic allocation service to create it; and count the reservation once whether it is held or allocated. Remove the routine agency assignment path only as part of a reviewed migration/cutover, preserving historical allocations.

Evidence: [reservation and allocation tables](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql#L44), [allocation guard](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql#L1227), and [agency allocation RPC](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql#L1296).

### H-7 — Inventory writes and public availability can bypass the future verified-inventory model

**Severity: High — must be addressed in the schema/RLS migration.**

The current migration grants authenticated users insert/update/delete on `property_rooms` under an agency-admin RLS policy, in addition to exposing a service-only registration RPC. Direct table writes can bypass that RPC's published/verified-property checks. The current room row has no occupancy arrangement, maximum occupancy, or capacity verification evidence. Separately, `202611030001` initializes `total_count` from aggregate `available_count`; aggregate counts are not physical-room inventory. Public availability must not continue to present aggregate counts as proof that an exact room/slot is available.

**Recommended correction:** revoke direct client inventory writes, restrict mutations to audited database functions, enforce verified inventory in the hold RPC, and keep public aggregate counts explicitly informational or replace them with a safe physical-room availability read. Reconcile all real rooms; do not backfill invented rooms.

Evidence: [current inventory grants](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql#L269), [aggregate initialization](../../supabase/migrations/202611030001_align_marketplace_backend.sql#L1), and [inventory verification gate](08-database-reconciliation.md#L41).

## Missing constraints and database safeguards

These are target-schema requirements, not claims that they already exist:

1. A unique claim per reservation/booking and a foreign key binding the claimed capacity token to the exact selected room.
2. No overlapping active date claim on the same token; private rooms expose one eligible token, shared rooms at most verified `max_occupancy`. Alternatively, a documented room-lock/count invariant with all writes forced through the same trusted RPC.
3. Composite foreign keys ensuring reservation room/property/room-type agree; session/university agrees with the property's institution; and allocation room/token equals the reservation's room/token.
4. Unique student-scoped idempotency key plus canonical request fingerprint; unique provider reference, provider transaction ID, and provider-event deduplication key; one accepted successful charge per obligation; one allocation per booking.
5. One unresolved payment attempt per booking and one payment-confirmation claim per student/session (or an explicitly approved alternative). A unique active stay is not enough to serialize a payment that has not allocated yet.
6. Explicit state-transition enforcement for reservation, payment, allocation, and outbox. A status `CHECK` only limits labels; it does not enforce legal transitions or prevent terminal-state regression.
7. Immutable booking room/session/date/price snapshot after hold creation; immutable payment amount/currency/reference after provider initiation; append-only state and financial events.
8. A single authoritative capacity state. Do not count both reservation and allocation as separate units; do not allow `released_at`, reservation status, and stay status to disagree about whether capacity is committed.
9. Indexes supporting exact-room overlap/active-state checks, expiry scans, active payment attempts, provider-event deduplication, allocation lookups, and outbox leasing. Verify range-index operator support before depending on an exclusion constraint.
10. Explicit privileges: students and ordinary agency users cannot directly insert/update/delete booking, payment outcome, slot claim, or allocation rows. Service-role access must be narrow despite RLS bypass behavior; grants, function execution rights, `SECURITY DEFINER` ownership, and fixed `search_path` must all be reviewed together.

The current migration does have useful safeguards—status checks, immutable booking identity/date/expiry fields, append-only booking state events, unique provider reference, one unresolved payment attempt per booking, and unique allocation per booking. They do not provide the exact-room, shared-capacity, payment-amount, or automatic-allocation guarantees above.

## Concurrency analysis

Assume the corrected implementation uses one authoritative room/token lock protocol, transactionally checked slot claims, and no direct-write bypass. Public availability remains advisory.

| Race | Required serialized result | Required protection |
|---|---|---|
| Two students request the last shared slot | Exactly one obtains it; the other receives a conflict and may refresh/select another room | Same room lock plus active-claim exclusion/unique token constraint; insert claim and reservation in one transaction |
| Two students request the same private room | Exactly one claim for overlapping dates | Private effective capacity of one plus the same room/token lock and overlap constraint |
| Two students request different remaining shared slots | Both may succeed if two tokens remain; if only one remains, one succeeds | Allocate distinct token IDs while holding room lock; database no-overlap constraint is defense in depth |
| Hold expiry races payment initialization | If payment initiation commits first, hold stays active; if expiry commits first, initiation fails before calling provider | Both paths lock the same room/token then reservation; compare deadline using database time; atomic state transition |
| Two callbacks confirm the same booking | One payment result and one allocation; replay returns the same result | Lock obligation/attempt/booking/room in a consistent order; unique event/transaction, accepted-success, and allocation keys |
| Two booking requests from one student | Same request key returns the same booking only if payload matches; distinct-key duplicates follow the approved student/session policy | Stable idempotency key + payload fingerprint; student/session claim; optional unique active same-room reservation |
| Two successful attempts for one obligation | At most one allocation and one accepted payment outcome; both charges remain recorded for reconciliation | Unique accepted payment per obligation; separately record each provider transaction; lock the obligation |

The current foundation serializes the aggregate room-type hold by locking `room_types`, not the selected physical room. That is suitable only for its aggregate model. `create_tenant_booking` has no idempotency key and creates another hold on a repeated request. The current allocation function locks the booking before its trigger locks the room, while the proposed target prescribes room before booking. Do not carry either lock order forward without reconciling all writers.

## Payment integrity analysis

- **Duplicate webhook:** authenticate the notification, persist it in an idempotent inbox, and independently verify the provider transaction. Deduplicate the provider event and transaction; repeated event handling must be a no-op on financial state and allocation.
- **Repeated server verification:** safely re-query, but do not append another accepted charge or allocation. Store verification attempts/results for audit.
- **Delayed or unknown outcome:** keep the original room/token held; do not treat timeout, connection failure, or missing webhook as failure. Reconcile from provider query and scheduled sweeps.
- **Incorrect amount/currency/account:** record the charge and mismatch as a financial exception; do not allocate under an underpayment or release the room as if no charge occurred. Policy must define whether/when a corrected payment can be made.
- **Reference belongs to another booking:** reject the association and alert; reference, attempt, obligation, and reservation must be FK-/unique-bound. Never trust a browser-supplied reference as ownership evidence.
- **Duplicate successful payments:** allocate at most once; retain each distinct charge with provider transaction ID and reconciliation/refund liability. A duplicate webhook for the same provider transaction is not a second charge.
- **Success after hold expiry:** payment initiation must be rejected if expiry won the lock race. If the provider nevertheless reports success for an expired/released attempt, record it as a late charge, do not take a substitute room, and route to the approved same-room/refund exception process.
- **Success but allocation fails:** commit verified payment evidence and a durable allocation retry task while keeping the exact original token unavailable. Student state remains pending/reconciliation, not accommodated. Retry only the same room/token. Persistent failure escalates; it never becomes a manual room-selection workflow.

The present SQL foundation stores no amount/currency/obligation or provider event identity and its outcome RPC accepts a reference plus outcome only. It also records success as `paid_awaiting_allocation` and exposes agency allocation. Those are repository findings, not claims about the live database or the future target.

## Automatic allocation and recovery analysis

The proposed target is directionally correct: the verifier is server-side; allocation references the original reservation; the allocation is unique per booking; and `paid_awaiting_allocation` is not shown as a confirmed stay. To make that reliable:

1. Provider verification must identify one immutable attempt and obligation and validate reference, merchant/account, currency, and amount.
2. The success transaction must store the verified transaction/event idempotently and bind allocation to the exact selected room/token.
3. The normal path atomically transitions payment, allocation, booking/stay, audit, and outbox state. If allocation alone fails, a savepoint may preserve the verified payment and pending outbox task.
4. A durable worker must have leases, retry count/backoff, sanitized last error, monitoring, and an alert/dead-letter threshold. Its claim transaction must not hold an outbox lock while acquiring room/booking locks.
5. A periodic reconciliation job must discover provider successes missed because the webhook or application/database was unavailable.
6. Only a trusted service path may allocate. The current `assigned_by_user_id` and admin-only trigger/RPC do not support system allocation.
7. Ensure reservation and allocation state cannot drift. If an allocated booking is later released, transition the canonical reservation/stay/slot state and append an event atomically.

No automatic retry policy can settle the permanently unhonourable-room case until the founder decides the remedy. Agency operations should monitor and resolve exceptions, not routinely select or assign rooms after payment.

## Academic sessions, dates, and availability

Half-open date ranges `[start, end)` are a correct way to avoid false overlap on adjacent sessions when the end is defined as exclusive. The room’s active slot claims—not `room_types.available_count`—must be checked by date overlap. A room with an existing allocation and its still-active reservation is one occupied unit, not two; query one canonical claim source or deduplicate by booking ID.

The checked-in `202611300002` migration serializes session changes on the university and rejects any overlapping session dates for that university. The proposed target instead treats overlap as something to handle at the room level. Resolve this explicit mismatch before migration design. Also decide:

- Whether dates represent local calendar dates or instants with institution timezone.
- Whether `ends_on` is exclusive (last day is not occupied) or whether the date supplied by staff is the last occupied day.
- Whether overlapping session claims are prohibited for the same student even when they are for different physical rooms.
- Whether existing commitments block setting a room to maintenance/inactive, changing capacity/arrangement, or creating a date-specific blockout.

The global operational status should gate every new hold. A date-specific blockout must also be checked under the room lock. Do not rely on a status change to protect a room that already has an active exact-room hold.

## Failure scenario matrix

| Scenario | Expected system behaviour | Required database protection | Recovery |
|---|---|---|---|
| Two students race for the final shared slot | One succeeds; the other receives a conflict | Room/token lock; unique/exclusion claim constraint | Refresh availability and choose another room |
| Two students race for one private room | One succeeds only | Effective private capacity one; token/date exclusion | Reject loser without creating a hold |
| Two students request separate slots in a shared room | Both succeed only when capacity has at least two free units | Distinct slot token per reservation; room lock | Return conflict for any excess request |
| Same idempotency key replayed with same payload | Return the original booking/hold | Unique student/key and canonical payload fingerprint | No new capacity consumption |
| Same idempotency key reused for another room/session | Reject; do not return a mismatched hold | Compare stored request fingerprint/immutable fields | Client must issue a new intentional request |
| Same student submits a second key for same room/session | Apply explicit duplicate-hold policy; never silently consume a second slot | Active student/room/session uniqueness or student-session guard | Return existing hold or reject with conflict |
| Same student initiates two payments for different holds in one session | Only allowed under an explicit policy; safe default is one in-flight claim | Unique student/session payment claim | Reconcile/cancel only after conclusive provider state |
| Hold timer and payment initiation race | Exactly one transition wins; no provider call after expiry wins | Shared lock order; state/deadline check in transaction | Return expired or preserve pending payment |
| Expiry worker races with pending payment | Pending/uncertain booking stays occupied | Expiry only transitions uninitiated `held`; lock and recheck | Retry worker after lock conflict |
| Outbox worker claims task while callback processes booking | No lock cycle or duplicate work | Short claim/lease transaction, then room-first processing | Lease expiry and idempotent retry |
| Duplicate webhook for one transaction | One recorded transaction outcome and one allocation | Unique provider event and transaction IDs | Return existing processing result |
| Webhooks arrive out of order (failure then success) | Verified success is not lost or overwritten as failure | Monotonic state machine; lock attempt/obligation | Reconcile final provider status |
| Provider request times out with unknown result | Keep room; do not issue a second charge | Durable attempt/reference and provider idempotency/reconciliation | Query provider and retry same intent/reference |
| Payment-init server crashes before provider call | Intent remains visible and retryable; room remains held | Payment-init outbox and state distinct from provider-pending | Worker retries same idempotent request |
| Provider confirms wrong amount or currency | Record charge discrepancy; do not silently allocate or release | Immutable obligation snapshot and verified transaction ledger | Financial reconciliation under approved policy |
| Payment reference is presented for another booking | Reject cross-booking association | Unique reference + attempt/obligation/booking FK binding | Alert and investigate; do not mutate either booking |
| Two different attempts both succeed | One allocation; both charges remain recorded | Unique accepted success per obligation; distinct transaction ledger | Duplicate-charge refund/credit per approved F-09 |
| Provider reports success after hold expired | No room substitution; record late charge | Immutable expired booking/attempt; no resurrection to another room | Same-room eligibility check or approved refund exception |
| Allocation fails transiently after verified success | Keep paid-but-unallocated state; retain original slot | Payment commit plus durable outbox; unique allocation per booking | Automatic retry of same room/token |
| Allocation worker runs twice | One allocation and one stay | Unique booking allocation and idempotent RPC | Return the already-created exact allocation |
| Room changes to maintenance with an active hold | Reject ordinary status change | Room lock and check all active claims, not allocations only | Emergency exception workflow and escalation |
| Room capacity is reduced below active occupants | Reject change | Lock room; validate every overlapping committed slot | Reassess after commitments end or approved transfer |
| Sessions overlap for one institution | Follow the chosen policy consistently | Session-level exclusion if forbidden; room-slot range exclusion if allowed | Reject setup or allow only if capacity checks pass |
| Same student books two overlapping session IDs in different rooms | Permit or reject only according to explicit policy | Student/date-range guard if only one concurrent stay is allowed | Close competing application or route to founder-approved resolution |
| Existing reservation has no verifiable room | Preserve it as historical/legacy; do not invent a room | No automatic room backfill; retain original IDs/references | Manual data reconciliation with evidence |
| Booking is allocated and reservation is also counted separately | Count one occupancy unit | One canonical slot claim per booking | Reconcile mismatched state; append correction event |

## Recommended corrections before migration planning

1. Adopt the internal capacity-token model (or explicitly approve lock/count as the sole invariant and document how bypass is prevented). Preserve room-only student selection; do not introduce named bedspace selection.
2. Define exact reservation, token, allocation, obligation, attempt, provider-inbox, state-event, and outbox relationships. Add composite FKs and uniqueness for room/property/type, session/university, booking/token, allocation/booking, obligation/booking, provider identity, and idempotency.
3. Make the same room/token lock protocol apply to hold creation, expiry, payment initiation, verification/allocation, cancellation/release, blockouts, capacity changes, and all worker paths. Split outbox/inbox claiming from processing so lock order remains consistent.
4. Add durable payment-initiation intent, provider idempotency/reconciliation rules, periodic provider-success sweeps, and discrepancy states for wrong amount, duplicate charge, and late success.
5. Define monotonic payment and booking state machines, retry/release conditions, and exactly when a payment attempt is conclusively failed. Do not treat provider timeout as failure.
6. Reconcile the current session-overlap prohibition with the target range model; decide same-student overlapping-session behavior and date-end semantics.
7. Remove direct inventory-table write bypasses in the target ACL/RLS design. Ensure only audited RPCs can create/verify physical rooms or modify capacity/status.
8. Define the same-room exception remedy and settle F-08/F-09 before payment implementation. Keep the design’s no-substitution rule.
9. Re-run the authorized read-only live schema/ledger/data reconciliation before DDL. Keep aggregate counts and unmappable historical bookings out of physical-room backfills.
10. Stage fault-injection and multi-connection tests for every matrix row applicable to the MVP before rollout.

## Outstanding founder decisions

- Confirm whether academic sessions for one university may overlap; the checked-in migration currently forbids it.
- Confirm whether a student may maintain multiple room holds and/or payment attempts in one session, distinct from multiple applications.
- Confirm whether overlapping session periods may produce two simultaneous accommodations for one student.
- Define session date/timezone and exclusive end-date semantics.
- Approve the exact remedy and response time for a verified payment when the selected room cannot be allocated.
- Resolve F-08 settlement and F-09 refund/cancellation, including duplicate charges, reversals, chargebacks, and late success.
- Approve the provider idempotency and reconciliation strategy after an uncertain initialization request.
- Define how physical-room identity, capacity evidence, and mid-session capacity/operational changes are verified and audited.

## Final readiness verdict

**Ready after specified changes.**

The product model is coherent, and the proposed room-row lock/count approach can prevent races if every writer obeys a single protocol. For stronger practical database guarantees, prefer internal capacity tokens with transactional room locking and a verified no-overlap-per-token constraint; do not expose tokens as bookable beds. The current checked-in migrations remain room-type/manual-allocation foundations and are not safe to use unchanged for exact-room booking.

The listed critical and high findings must be resolved in the architecture and migration plan before implementing room holds or payments. Payment launch is separately blocked until F-08/F-09 and the unhonourable-room remedy are approved. This review is repository-only: the `08` audit counts are historical, and no live schema, data, or applied migration status was rechecked under this read-only task.
