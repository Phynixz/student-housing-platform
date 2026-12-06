# 1. Database Architecture

**Status:** target architecture; not deployed. This document does not establish the current live schema, data, or applied migration ledger. Re-verify those read-only before proposing DDL; see [08 — Database Reconciliation](./08-database-reconciliation.md).

## Founder-confirmed exact-room booking decision (2026-11-30)

The latest founder confirmation reaffirms F-04 in the [founder specification](../DE_CROWN_FOUNDER_DECISIONS_ARCHITECTURE_SPEC.md) and supersedes the earlier branch implementation amendment that proposed room-type holds followed by manual agency allocation:

- The student selects a property, an actual physical room, and an academic session. The property determines the institution; the student does not select it again in the booking flow.
- Academic sessions at the same institution must not overlap. Their `ends_on` date is exclusive. Room occupancy remains date-range-aware even with this session-level constraint.
- Before checkout, a transaction reserves the exact selected room or one occupancy slot in that room. The five-minute hold is a payment-initiation window, not a room-type capacity count.
- A server-verified successful payment automatically allocates the exact held room/slot to that booking and activates the accommodation. Routine agency allocation and arbitrary room substitution are not part of the target flow.
- The lifecycle is `held → payment_pending → allocated` for the normal successful path. `paid_awaiting_allocation` is an exception-recovery state only; it must never be shown as successful accommodation.
- The initial hold may expire after five minutes only if payment has not started. Pending or uncertain outcomes retain the selected room/slot until conclusive reconciliation.
- A physical room has independent features, an occupancy arrangement (`private` or `shared`), and a positive maximum occupancy. A self-contained room can have either occupancy arrangement.
- Aggregate `room_types` counts must not be used to invent physical rooms or prove individual room availability. Preserve existing Paystack tables and behavior until their actual schema is reconciled.

## Principles

- Reuse Supabase Auth and existing `profiles`, `providers`, and property relationships. A tenant is a student account using accommodation services, not a duplicate identity.
- Preserve every live table, record, payment reference/status, and storage object. Add target structures after live-schema reconciliation and approved staging tests.
- Model an academic session explicitly for each university, with agency-configured dates. Prices and obligations are session-specific and immutable once booked.
- Model physical rooms as agency-managed inventory with a stable identifier, positive maximum occupancy, operational status, occupancy arrangement, and independently modeled features. Bedspaces and group bookings are not MVP inventory.
- Acquire the selected physical room or occupancy slot transactionally before payment. Retain it while payment is pending or uncertain. A verified payment automatically allocates that exact selection in the same booking outcome workflow.
- Keep personal documents private and collect them progressively for a defined operational purpose.
- Maintain a comprehensive audit trail of every transaction and activity initiated by tenants, landlords, agency staff, and trusted integrations. Detailed taxonomy, retention, access, and export design remain deferred.
- Accommodation is one full payment per academic session. No monthly rent, monthly recurring billing, or instalments.

## Previously recorded live baseline (requires re-verification)

The table inventory below was recorded in an earlier audit note. No live database was available for independent verification during this design work, so the current live schema, data, and migration ledger remain unknown. Do not treat this list or the checked-in migrations as proof of deployment.

| Live table | Purpose and target treatment |
|---|---|
| `profiles` | One-to-one with `auth.users`; retain as profile and current role source (`student`, `provider`, `admin`). |
| `providers` | Landlord/agent identity attached to a profile. Not evidence of agency employment. |
| `universities` | Public institution lookup; retain. |
| `properties` | Property listing, provider/university links, publication and verification; retain. |
| `room_types` | Room category, annual rent, legacy capacity, and aggregate counts. Retain for compatibility; individual physical-room inventory and its per-room maximum occupancy are authoritative for booking. Do not use aggregate counts as physical-room availability. |
| `property_fees` | Existing room-type fees with no explicit frequency semantics. All listed applicable property fees are included in the annual accommodation charge; review fee definitions before implementation and do not silently exclude a listed applicable fee. A future inspection fee, if introduced, is separate. |
| `property_images` | Public listing-photo metadata only. |
| `amenities` | Shared amenity catalogue; retain. |
| `property_amenities` | Property/amenity relation; retain. |
| `property_agent_assignments` | Provider-agent/property assignment. Does not grant agency permissions. |
| `inspection_requests` | Optional inspection workflow; distinct from applications, reservations, and payment. |
| `saved_properties` | Student saved listings; retain. |
| `accommodation_payments` | Legacy Paystack attempts tied to inspection requests. Preserve all history and distinguish from new session booking payments. |
| `provider_payment_accounts` | Existing provider Paystack subaccount configuration. Do not assume it represents the approved future settlement model. |
| `reports` | Listing reports; retain. |
| `verification_events` | Provider/property verification audit history; live `admin_user_id` is non-null despite checked-in migration/type drift. |

`support_requests` appears in checked-in code/migration/types but was absent from the live schema in the audit. It is not a live table.

## Proposed additive target entities

These are logical design requirements; exact DDL, keys, retention, and transition constraints require review against the live database.

1. **`academic_sessions`** — university, session label, explicit start/end, configuration status, and agency actor/audit fields. De Crown Agency configures dates separately per university/session. Do not assume a shared calendar across institutions.
2. **Approved pricing history** — preserve landlord proposals and agency decisions/effective dates in a pricing-revision structure linked to property/room type and applicable fees. Landlords propose annual rent and fees; De Crown Agency approves/rejects. Tenants see approved prices only. Snapshot the approved rent and every applicable listed property fee used for a booking; later proposals do not change a held or confirmed booking. Exact fee classification remains to be reviewed, not used to narrow the founder-approved inclusion rule.
3. **`accommodation_applications`** — tenant, property, requested accommodation option, session, minimal booking-stage information, status, timestamps, and audit references. Allow multiple active applications for different options. Do not require all later operational documents at registration or initial application. A pre-payment eligibility gate remains unresolved; routine post-payment agency room assignment is not required because verified payment allocates the exact held room automatically.
4. **`application_documents`** — private object metadata, document category/purpose, owner/application, review state, expiry/programme completion references where applicable, and timestamps. Collect progressively, after booking or when operationally necessary. Landlords cannot access document contents. Log every sensitive document view/download. Additional documents with expiry dates must be retained for at least two years after the tenant completes their academic programme; other category-specific periods and legal holds require the deferred governance schedule.
5. **`property_rooms` and `property_room_occupancy_slots`** — individual verified physical rooms linked to a property and room type, with stable property-scoped identifier, positive verified `max_occupancy`, `occupancy_arrangement` (`private` or `shared`), agency-controlled operational status, and timestamps. Create exactly `max_occupancy` internal capacity-token rows per room. A private arrangement may claim only token 1; a shared arrangement may claim any token up to the verified maximum. Tokens are internal capacity units, not named beds or separately marketed rooms. Do not fabricate rooms or tokens from aggregate counts.
6. **Room features** — store room features separately from occupancy arrangement, preferably as a normalized feature catalogue and `property_room_features` relation. Examples include self-contained, furnished, private bathroom, and other approved room attributes. A room may be self-contained and either privately or shared-occupied; features do not determine availability.
7. **`room_reservations`** — one booking row per student selection, with student, exact selected `property_room_id`, exactly one `occupancy_slot_id`, property/room-type relationship, academic session and immutable half-open date snapshot, state, request idempotency key and server-computed request fingerprint, initial `hold_expires_at`, payment-intent timestamp, and transition audit. Composite foreign keys bind room/property/type and slot/room; a row can claim only one slot. Session dates are copied from the institution's non-overlapping session and the end date is exclusive. The room and slot are held before checkout; the five-minute expiry applies only before payment initiation. Initiated, pending, uncertain, and paid-but-unallocated attempts retain the same slot.
8. **`room_allocations`** — at most one allocation per booking, with a composite foreign key to the reservation's exact `(booking_id, property_room_id, occupancy_slot_id)`. Allocation is a confirmation of the already-counted reservation claim, not a second occupancy unit. The trusted system/payment workflow is the actor; no agency user identity is fabricated.
9. **`accommodation_stays` (or confirmed-booking record)** — a future tenant/operational record linked to an allocated reservation, with academic session, price snapshot, activation and expected end dates, status, and lifecycle history. A stay is active only when the exact room allocation exists.
10. **`accommodation_payment_obligations`** — one full annual/session amount per reservation/session, due/payment state, currency, due date if configured, and immutable amount snapshot. Line items record approved annual room rent and all applicable listed property fees. Store money as integer minor units consistent with existing `amount_kobo`. No partial instalments or monthly obligations.
11. **Payment obligations, attempts, provider-event inbox, payment-initiation outbox, and allocation outbox** — snapshot amount, currency, merchant/account, and approved line items on the obligation/attempt; enforce one accepted success per obligation while retaining every distinct provider transaction. Deduplicate provider events and transaction IDs. Persist payment-initiation intent before the external call and use a stable provider idempotency key/reference. Persist verified success and a durable allocation retry task so a transient allocation failure cannot lose the payment result. Preserve the existing `accommodation_payments` table and legacy rows; do not map them into new obligations without verified evidence. Duplicate-charge remedies remain governed by F-09.
11. **`maintenance_requests`, `maintenance_assignments`, and maintenance financial records** — tenant issue, agency assignment/work tracking, landlord-visible progress/expenditure, and optional reserve accounting. Do not merge maintenance reserve funds with rent, commission, or landlord settlement. Reserve custody and escrow legal structure are not finalized.
12. **`support_requests`, messages, assignments, and resolution history** — confirmed target functionality, scoped to the tenant and authorized agency staff. Include category, status, assignee, response/message history, notification references, and timestamps. The current live table is absent; reconcile before proposing its creation.
13. **`notifications` / `notification_preferences`** — recipient-scoped in-app updates for booking/payment/activation, renewal reminders, maintenance, support, and announcements. Delivery channels and retention require policy decisions.
14. **Comprehensive `audit_events` (logical name)** — record every transaction and activity initiation by tenants, landlords, platform owner, agency staff, and trusted integrations. Include actor/role, action, subject/entity, timestamp, outcome, and correlation/reference IDs; capture before/after state where appropriate without secrets or document contents. Log sensitive document views/downloads and relevant authorization outcomes. Application/service logging alone is insufficient. Event taxonomy, immutable implementation, access, retention, exports, and monitoring are deferred for design.
15. **Renewal/session entitlement records** — support next-session renewal and transfer without ending the current session early. Enforce at most one confirmed accommodation per tenant/session; the prior room is not renewed if a different room is secured for the next session. Grace period configuration and policy details remain open.

Financial reporting must distinguish (1) accommodation payments/landlord settlements, (2) De Crown commission/revenue, (3) optional landlord-funded maintenance reserves, and (4) refund liabilities/refund transactions once F-09 is decided. This accounting separation is a confirmed principle; settlement formulas, custody, and movement of money are not designed here.

## Relationship outline

```text
auth.users 1—1 profiles
profiles 1—0..1 providers
providers 1—many properties
universities 1—many academic_sessions
properties 1—many room_types 1—many property_rooms
property_rooms 1—many property_room_occupancy_slots
property_rooms 1—many property_room_features
profiles(student) 1—many applications / room_reservations / accommodation_stays
academic_sessions 1—many applications / room_reservations / stays
property_room_occupancy_slots 1—many non-overlapping room_reservations
room_reservations 1—0..1 automatic allocation to the exact selected room and slot
property_rooms 1—many room_allocations only within shared capacity and non-overlapping date ranges
room_reservations 1—0..1 successful session payment obligation
payment obligation 1—many payment attempts/events
accommodation_stays 1—many maintenance/support/audit/notification events
```

The reservation stores the student's exact physical-room selection and protects one occupancy unit before checkout. The `room_allocations` row must reference that same room; payment verification must not select or substitute another room. The normal verified-payment transaction creates the allocation and activates the stay atomically. If allocation cannot complete, persist verified payment and a retryable exception state without representing the student as accommodated; automatic recovery retries the same room and agency operations receives an alert. A remedy for a permanently unhonourable room is still unresolved and must not silently replace the selected room.

## Room availability and database operation contracts

These are required target invariants, not claims about the checked-in migrations or deployed database:

- **Room facts:** `property_rooms.max_occupancy` is a positive integer; `occupancy_arrangement` is independently constrained to `private` or `shared`. Private rooms have an effective booking limit of one student; shared rooms use `max_occupancy`. Room features belong in a separate relation/catalogue and never imply an occupancy arrangement.
- **Session eligibility:** the chosen open session belongs to the institution attached to the property. Institutions cannot have overlapping academic sessions; `ends_on` is exclusive. Every reservation still stores an immutable `[starts_on, ends_on)` snapshot, and room occupancy is checked by date range rather than session ID alone.
- **Room availability:** the property is published and verified; the room is agency-verified and operationally `available`; the session is open and matches the property's institution; and a valid internal occupancy token is free for the full requested date range. A private room permits token 1 only; a shared room permits up to `max_occupancy` tokens. Holds with an uninitiated deadline in the future, payment-initializing/pending/uncertain attempts, paid-but-unallocated bookings, and allocated bookings consume their token. The expiry worker alone expires uninitiated holds. A conclusive payment failure is a separate verified state transition, never a timeout-based expiry. Count each booking once; allocation is not an additional claim.
- **Concurrency:** all capacity-affecting RPCs and triggers lock the selected `property_rooms` row first, then the reservation, payment obligation/attempt, and audit/outbox rows. Under `READ COMMITTED`, recheck slot state and overlapping dates after acquiring the room lock, then claim the token in the same transaction. Triggers enforce the same guard for privileged writes; direct client writes are revoked. This serializes private-room contention and the last shared token. Frontend availability is advisory only.
- **Student/session uniqueness:** multiple applications remain allowed. Enforce at most one confirmed accommodation per student/session. A student/session payment-confirmation guard serializes payment initiation through a conclusive outcome. Recommended safe default: one in-flight payment claim per student/session; whether multiple pre-payment holds for different options are allowed remains a business-policy item, not an engineering ambiguity.
- **Allocation identity/idempotency:** `room_allocations.booking_id` is unique; allocation additionally verifies that its `property_room_id` equals the room on the reservation. Shared bookings may have multiple distinct booking allocations to the same physical room only while aggregate occupancy remains within the limit. Replaying a verified callback or allocation job returns the existing result and cannot create another allocation.
- **Indexes and constraints:** unique `(property_id, room_code)`, `(property_room_id, slot_number)`, one slot per reservation, unique student/idempotency key, unique provider reference and provider-scoped transaction/event IDs, one obligation per booking, at most one accepted payment per obligation, and one allocation per booking. Composite FKs bind reservation to the exact room/property/type/session institution and slot/room; allocation binds to the same booking/room/slot. A `BEFORE` trigger locks the room and prevents overlapping active claims on the same token; private mode accepts only token 1. Index session/room/date/status claims, uninitiated expiry scans, active payment attempts, event inbox, allocation, and outbox work. The exact predicates must match the state machine.
- **Public read RPC:** a narrow availability function returns only safe display fields for published/verified properties and open sessions. It computes candidate slots from physical inventory, current holds, and allocations; it does not grant public reads of student or payment data. Its result is advisory; the reservation RPC is authoritative.
- **Reservation RPC and trigger:** authenticate the student; derive institution and dates from the property/session; validate room/property/type, verified inventory, features, operational status, and approved price; lock the room; choose one eligible free token; and atomically create the hold, immutable price snapshot, idempotency fingerprint, and token claim. The trigger repeats the overlap/slot check. An exact replay returns the same reservation; a key reused with different input fails.
- **Payment initiation and expiry:** the expiry worker discovers candidates without retaining reservation locks, then locks room → reservation, rechecks `status = held`, no initiation, and database time at/after the deadline, and transitions to `expired`. Payment initiation locks student/session guard → room → reservation → obligation/attempt, and is allowed only before the deadline. It creates a durable payment intent and outbox row in the same transaction. Once committed, no expiry timer releases the token; unknown outcomes retain it.
- **Provider initialization and event intake:** an outbox worker claims a lease in a short transaction and commits before contacting the provider. It sends a stable attempt/reference and provider idempotency key. A webhook is authenticated and deduplicated into an inbox in its own transaction; a worker independently verifies provider status, amount, currency, merchant/account, reference, and provider transaction ID. Periodic reconciliation detects successes missed by callbacks.
- **Verified outcome/allocation RPC:** the trusted verifier processes payment evidence under the common lock order. On success, insert the accepted payment ledger row and attempt allocation of the same room/token. Normal success atomically commits payment, allocation, booking/stay, event, and outbox completion. If allocation alone fails, a savepoint preserves verified payment and a durable allocation retry while the booking remains `paid_awaiting_allocation`; retry only the same room/token. No student or routine agency UI may choose a replacement.
- **Audit:** append actor/system source, booking, room, session, provider reference/event ID, idempotency/correlation ID, timestamp, outcome, and reason for hold, expiry, payment initiation/verification, allocation, retry, and exception transitions. Do not copy secrets or raw gateway payloads into audit events.

## Core integrity and audit requirements

- Session boundaries are explicit, university-specific, and configured by the agency.
- A landlord price proposal cannot affect tenant-visible pricing or an existing booking until agency approval/effective date.
- A session-specific availability read considers only agency-verified rooms in `available` operational state belonging to a published, verified property and the property's university. The session belongs to that university; institution sessions cannot overlap; stored ranges are half-open. Availability is determined by the room's internal tokens and active reservations, never aggregate room-type counts.
- Effective occupancy capacity is one for `private` arrangement and the room's verified `max_occupancy` for `shared`. A private claim can use only token 1; each booking claims exactly one token. A self-contained, furnished, or private-bathroom feature does not determine arrangement or capacity.
- The database claim trigger locks the room row, checks the token and overlapping active reservations, and inserts/updates the claim in one transaction. All inventory edits, status changes, blockouts, cancellations, expiries, allocations, and releases use the same room-first guard. Direct client writes are revoked.
- The five-minute expiry applies only before payment initiation. An expiry worker explicitly transitions only uninitiated `held` bookings; payment-initiation and expiry serialize on the same room/reservation lock. Pending or uncertain payments retain the exact token. Verified payment automatically allocates that same room/token; success, allocation, booking/stay state, and audit are committed atomically or durably queued for retry.
- A single applicant may have multiple applications, but at most one confirmed room per academic session. Competing applications become non-confirmable/closed through a recorded transition after confirmation; exact automation remains to be specified.
- The full annual/session obligation is charged once; retries reuse the obligation and cannot create instalments or a second successful charge.
- Only a trusted server-side verifier can record provider success. It invokes the idempotent exact-room allocation operation; the student is shown an allocated/active accommodation only when the allocation record exists. Agency personnel oversee exceptions, not routine allocation.
- Landlords can view approved property-level occupancy and financial oversight, including basic occupant information approved by the founder; they cannot operate inventory, allocate, verify payments, manage maintenance, or view private documents.
- Every significant tenant, landlord, staff, and payment-system action is audit-attributed. Exact event model and retention must be reviewed before implementation.
- Financial records preserve historic attempts and audit history. F-08 settlement and F-09 cancellation/refund behavior remain deferred and must not be encoded as final policy.

## Explicitly out of MVP

Bedspace/group booking, co-applicants, split payments, tenancy-agreement signing/upload, monthly billing, instalments, and final settlement/refund automation. Routine booking is self-service; a mandatory manual pre-payment application approval gate has not been decided.

## Detailed exact-room booking and transaction design

**Design status:** proposed target model, not an implemented feature or executable migration. Names and types below are illustrative and must be reconciled with the actual live schema, migration ledger, PostgreSQL version, extensions, and existing records before DDL is prepared. This section does not authorize or perform database access or changes.

### Entity relationships

```mermaid
erDiagram
    UNIVERSITIES ||--o{ ACADEMIC_SESSIONS : configures
    UNIVERSITIES ||--o{ PROPERTIES : hosts
    PROPERTIES ||--o{ ROOM_TYPES : classifies
    ROOM_TYPES ||--o{ PROPERTY_ROOMS : contains
    PROPERTY_ROOMS ||--o{ PROPERTY_ROOM_FEATURES : has
    ROOM_FEATURES ||--o{ PROPERTY_ROOM_FEATURES : describes
    PROPERTY_ROOMS ||--o{ ROOM_RESERVATIONS : holds
    ACADEMIC_SESSIONS ||--o{ ROOM_RESERVATIONS : dates
    PROFILES ||--o{ ROOM_RESERVATIONS : requests
    ROOM_RESERVATIONS ||--o| ROOM_ALLOCATIONS : allocates
    ROOM_RESERVATIONS ||--o| PAYMENT_OBLIGATIONS : owes
    PAYMENT_OBLIGATIONS ||--o{ PAYMENT_ATTEMPTS : collects
    PAYMENT_ATTEMPTS ||--o{ PROVIDER_PAYMENT_EVENTS : receives
    ROOM_RESERVATIONS ||--o{ BOOKING_STATE_EVENTS : records
    ROOM_RESERVATIONS ||--o{ ALLOCATION_OUTBOX : retries
    ROOM_ALLOCATIONS ||--o| ACCOMMODATION_STAYS : activates
```

`room_reservations` remains the booking/hold record; do not introduce a second booking table that can disagree about the selected room. Its selected physical room is immutable after hold creation. One reservation consumes one logical occupancy unit. An allocation confirms that same reservation and does not consume an additional unit. A stay is active only when its reservation has the matching allocation.

### Physical inventory, features, and occupancy units

The physical room is the inventory authority. Each eligible record must correspond to a real, registered room and retain a stable identifier. Do not create physical-room rows or occupancy units from `room_types.total_count`, `available_count`, listing copy, or an unverified spreadsheet count.

Illustrative field shape (not executable DDL):

```sql
property_rooms (
  id                    uuid primary key,
  property_id           uuid not null,
  room_type_id          uuid not null,
  room_code             text not null,
  occupancy_arrangement text not null, -- private | shared
  max_occupancy         integer not null,
  capacity_verified_at  timestamptz,
  capacity_verified_by  uuid,
  operational_status    text not null, -- draft | available | maintenance | inactive
  created_at            timestamptz not null,
  unique (property_id, room_code),
  unique (id, property_id, room_type_id),
  check (
    (occupancy_arrangement = 'private' and max_occupancy = 1)
    or (occupancy_arrangement = 'shared' and max_occupancy >= 2)
  )
)
```

The booking eligibility RPC must require `capacity_verified_at IS NOT NULL`, a permitted operational status, and a published/verified property. `capacity_verified_by` is nullable for system-imported evidence but should be populated when a responsible agency user verifies the room. Capacity evidence/provenance belongs in an auditable inventory event; a timestamp alone is not proof of the underlying physical count.

Features such as self-contained, furnished, or private bathroom are stored separately, preferably through `room_features` and `property_room_features`. They describe the room and do not imply private/shared occupancy or available capacity. A self-contained room can use either occupancy arrangement.

For booking, define effective capacity as:

```text
private room: 1
shared room:  max_occupancy
```

`max_occupancy` is the verified physical maximum and booking limit. A private room has exactly one verified occupancy unit; a shared room has at least two. Any change to arrangement or maximum occupancy must lock the room and reject a value that would put already committed overlapping occupancy above the new limit. A change must not evict, reassign, or silently alter an existing booking.

Represent each internal occupancy unit as a stable `property_room_occupancy_slots` row with a room-scoped slot number. Create exactly `max_occupancy` tokens for a verified room; a room is not bookable unless the audited inventory operation verifies this count and that all token numbers are within the verified range. A reservation is one booking row with exactly one `occupancy_slot_id`; a unique reservation-to-slot relationship and composite FK bind that token to the selected physical room. A private room may claim only token 1; a shared room may claim any token up to `max_occupancy`. Tokens are capacity controls, not named beds, separately marketed rooms, or student-selectable bedspaces.

The database-authoritative claim guard locks the parent room row before inserting or changing a reservation claim, then rejects any other capacity-consuming reservation for the same token whose half-open session range overlaps. The same guard governs expiry, cancellation/release, allocation, room status, arrangement, capacity, and maintenance-blockout changes. Direct client DML is revoked. This explicit-token plus room-lock design avoids reliance on an unverified PostgreSQL range extension while still enforcing one slot per booking and serializing concurrent claims. Availability reads use the same claim rows but remain advisory.

Add a date-ranged operational blockout entity for maintenance that affects only part of a session. It includes `property_room_id`, half-open unavailable date range, reason, status, actor, and audit timestamps. Under the room lock, reject a blockout or status/capacity/arrangement change that conflicts with any active token claim, including an uninitiated hold, pending/uncertain payment, paid-but-unallocated booking, or allocation. Emergency exceptions are a separate founder-approved operating policy and never silently substitute a room. Operational status remains a separate whole-room eligibility gate.

### Session dates and overlap

`academic_sessions` belongs to the university derived from the selected property and has explicit, agency-configured `starts_on` and `ends_on` dates. Validate `starts_on < ends_on`; `ends_on` is exclusive. A database trigger serializes session changes on the university row and rejects overlapping sessions for the same institution, including concurrent creates/updates. Reservation creation copies the chosen session's dates into an immutable half-open interval `[starts_on, ends_on)`; touching intervals do not overlap. Room claims still compare date ranges, not only session IDs, to protect against legacy, corrected, or otherwise overlapping records. The selected session must belong to the property's university.

Once reservations or allocations refer to the snapshot, changing the session calendar must not rewrite their dates. Same-institution session overlap is prohibited by a database guard serialized on the university row. Correcting dates requires an audited policy for affected bookings and a prospective session revision or new session record; the overlap guard remains in force. Room-token range checks remain authoritative as defense in depth and for historical data.

### Core records and integrity rules

The following sketches show key fields and relationships only; they are not ready-to-run migration statements.

```sql
property_room_occupancy_slots (
  id              uuid primary key,
  property_room_id uuid not null,
  slot_number     integer not null,
  unique (property_room_id, slot_number),
  unique (property_room_id, id),
  foreign key (property_room_id) references property_rooms (id)
)

room_reservations (
  id                    uuid primary key,
  student_user_id       uuid not null,
  university_id         uuid not null,
  property_id           uuid not null,
  room_type_id          uuid not null,
  property_room_id      uuid not null,
  occupancy_slot_id     uuid not null,
  academic_session_id   uuid not null,
  session_starts_on     date not null,
  session_ends_on       date not null,
  status                text not null,
  hold_expires_at       timestamptz,
  payment_started_at    timestamptz,
  idempotency_key       text not null,
  request_fingerprint   text not null,
  created_at            timestamptz not null,
  unique (id, property_room_id, occupancy_slot_id),
  unique (student_user_id, idempotency_key),
  foreign key (property_room_id, property_id, room_type_id)
    references property_rooms (id, property_id, room_type_id),
  foreign key (property_room_id, occupancy_slot_id)
    references property_room_occupancy_slots (property_room_id, id),
  foreign key (property_id, university_id)
    references properties (id, university_id),
  foreign key (academic_session_id, university_id)
    references academic_sessions (id, university_id),
  check (session_starts_on < session_ends_on),
  check (status in (
    'held', 'payment_pending', 'paid_awaiting_allocation', 'allocated',
    'expired', 'cancelled', 'payment_failed', 'reconciliation_required'
  ))
)

room_allocations (
  id                  uuid primary key,
  booking_id          uuid not null unique,
  property_room_id    uuid not null,
  occupancy_slot_id   uuid not null,
  allocated_at        timestamptz not null,
  allocation_source   text not null, -- trusted verifier/system workflow
  foreign key (booking_id, property_room_id, occupancy_slot_id)
    references room_reservations (id, property_room_id, occupancy_slot_id)
)
```

The composite room/property/type and property/session-university foreign keys prevent mismatched inventory or institution context. The slot FK prevents a token from another room being claimed. The allocation composite FK ensures allocation uses the reservation's exact room and token. Room identity, token, session-date and pricing snapshots are immutable after hold creation. A trigger locks the room and checks overlapping active claims on that token; no second active reservation may claim it. A token-table guard ensures slot numbers stay within verified `max_occupancy`; only token 1 is eligible for private occupancy, while shared rooms use tokens up to the verified maximum. Token rows are created or retired only by the audited inventory operation under the room lock; reducing capacity below any active claim is rejected. A unique allocation per booking makes retries idempotent; reservation state is the capacity authority, and allocation is immutable confirmation evidence.

`accommodation_payment_obligations` has one row per reservation and an immutable amount/currency snapshot, with approved rent and applicable fee line items. The reservation and obligation should be linked by a unique foreign key. Amounts use integer minor units, consistent with the existing `amount_kobo` convention. A payment retry reuses this obligation and its amount; it does not create an instalment or recalculate current pricing.

`tenant_booking_payment_attempts` (or its reconciled successor) records each provider attempt: obligation/reservation, provider and merchant/account snapshot, amount and currency snapshot, client and provider idempotency keys, unique provider reference, provider transaction identifier, state, initiation/verification timestamps, and safe verification evidence. Store each authenticated webhook in a durable provider inbox with a provider-scoped event key; separately enforce unique provider transaction identity so repeated webhook delivery is distinct from a genuinely second charge. If the provider supplies no stable event ID, use a documented provider-specific canonical deduplication key and retain transaction identity. Never store provider secrets or unrestricted raw payloads.

`tenant_booking_state_events` (or the reconciled audit equivalent) is append-only for state transitions: booking, old/new state, actor kind and ID, reason/code, timestamp, provider reference where applicable, correlation/idempotency key, and source. Corrective actions append compensating events; they do not rewrite historical events.

### Availability invariant and database constraints

For room `r` and requested half-open interval `S`, calculate:

```text
effective_capacity(r) =
  1, if occupancy_arrangement = private
  max_occupancy, if occupancy_arrangement = shared

active_units(r, S, now) =
  one active reservation claim for each eligible token whose date range overlaps S

available_units(r, S, now) =
  effective_capacity(r) - active_units(r, S, now)
```

Capacity-consuming states are:

- `held` until it is explicitly transitioned to `expired` or `cancelled`; the five-minute expiry worker may transition it only when payment has not started and the deadline has passed.
- `payment_pending`, including provider initialization, pending, timeout, or uncertain outcome; `paid_awaiting_allocation`; and `reconciliation_required` while a charge or allocation is unresolved.
- `allocated` while the accommodation commitment is active for the range.

The expiry worker never uses a time-based index predicate and never frees an initiated payment. Under the room lock it transitions a stale uninitiated hold to `expired` before another claim is tested. A conclusively failed attempt does not expire by timeout; any release/retry is an explicit verified state transition under the approved retry policy. Count the reservation's single token claim once; allocation is evidence of confirmation, not a second occupancy unit.

Database-enforced invariants should include:

- Primary keys, foreign keys, positive verified `max_occupancy`, allowed arrangement/status values, date-order checks, and unique property-scoped room codes.
- Exactly `max_occupancy` room-scoped token rows; unique room/token number; one token per reservation; composite FKs binding reservation → exact room/property/type/session institution/token and allocation → exact reservation/room/token.
- Unique reservation idempotency key per student; unique provider reference; unique provider-event deduplication key; unique allocation per booking; unique obligation per booking.
- At most one accepted successful payment per obligation. Preserve a second real successful charge as a separately recorded duplicate-success/reconciliation event; do not discard evidence merely because it cannot settle the obligation twice.
- A database-enforced one-active-confirmation-per-student/session invariant. A unique active stay protects the final state; a student/session guard serializes competing holds/payment confirmation according to the approved hold policy.
- Room overlap/capacity invariant enforced by a database trigger that locks the physical-room row and rejects overlapping claims on the same token, together with the same lock in all RPCs and workers. A row-local `CHECK` cannot count other rows. Distinct tokens in a shared room may be occupied over the same dates.

Index the query paths, with final predicates matched to the implemented state model:

- `property_rooms(property_id, operational_status)` and unique `(property_id, room_code)`.
- Tokens unique by `(property_room_id, slot_number)`; reservations by `(property_room_id, occupancy_slot_id, status, session_starts_on, session_ends_on)`; and an index for uninitiated `held` rows by `hold_expires_at`.
- Allocations by `(property_room_id, booking_id)` and a unique index on `booking_id`.
- Payment attempts by obligation and status; unique provider reference; unique `(booking_id, idempotency_key)`; partial uniqueness for one unresolved attempt where policy requires it.
- Provider events by unique provider/deduplication key and by provider transaction/reference.
- State events and outbox work by booking and creation/next-attempt time.

Do not put `now()` in an index predicate. Time-dependent expiry is a locked state transition. The selected MVP design does not depend on GiST extensions: the token claim trigger takes the parent room lock and validates overlap at `READ COMMITTED`; direct table writes are revoked and the same invariant is exercised under concurrent transactions.

### Concurrency and transactional locking

The database, not the availability UI, is the final authority. Every operation that can increase/decrease occupancy or change capacity/status must use the same lock protocol. Public availability is advisory; the hold RPC repeats every validation and count inside its transaction.

1. **Lock order:** when applicable, student/session confirmation guard → physical-room row → reservation → payment obligation → attempt/transaction → inbox/outbox/audit rows. Ingestion/lease transactions never retain an inbox/outbox lock while entering this chain.
2. **Hold creation:** lock the room before choosing a free token; insert the one-row reservation and token claim atomically. A constraint/trigger rechecks that no other active reservation claims that token over an overlapping half-open date range. Repeated idempotency keys must match the stored request fingerprint.
3. **Expiry:** candidate discovery is unlocked. For each candidate, lock room then reservation and recheck the deadline and state using database time. Only an uninitiated `held` row can expire. Expiry and payment-initiation race on these same rows; if payment initiation commits first the token stays held, and if expiry commits first the provider call is never queued.
4. **Provider processing:** webhook receipt and outbox lease are committed separately before processing. Processing re-reads state and follows the lock order above. Worker leases expire safely; retries use idempotency keys. All room/status/capacity/blockout changes lock the room and check every active token claim, including uninitiated holds and pending/uncertain attempts.
5. **Isolation and retry:** use `READ COMMITTED` with the explicit locks and post-lock checks. Retry deadlocks/serialization failures by stable idempotency key; never convert them into a success response.

The five-minute deadline is only the boundary for beginning payment. After a durable payment intent is committed, provider timeout, delayed callback, or application crash does not release capacity. A conclusive verified failure is handled by an explicit payment state transition and approved retry/release policy, never by the expiry timer.

### Payment attempt and verification lifecycle

1. A trusted payment-start RPC locks the student/session guard when required, then room, reservation, and obligation. It checks the uninitiated five-minute deadline and writes an immutable attempt plus `payment_initialization_outbox` row atomically. This committed intent is the payment-initiation boundary; no provider call occurs before it.
2. A worker claims the outbox item in a short lease transaction and commits the lease before calling the provider. It uses the same stable provider idempotency key/reference on retries. If the provider lacks idempotent initiation, the worker queries the original reference before any retry; it never creates another possible charge while the first result is unknown.
3. An authenticated webhook is persisted and deduplicated in a provider inbox, then processed separately. A server-side verifier independently queries the provider and checks reference ownership, provider transaction ID, amount, currency, merchant/account, and final status. Browser redirects are never payment authority.
4. Verification and reconciliation are idempotent. Persist every distinct provider transaction; a repeated webhook/verification for the same transaction is a no-op. A second real successful charge is recorded as a separate financial exception, not accepted as a second obligation payment or a second allocation.
5. Unknown, delayed, timeout, missing callback, and inconsistent outcomes retain the selected room/token. Only an uninitiated expired hold is released by the expiry process. A verified final failure is a separate state transition; any retry or release follows the approved policy, not the five-minute timer.
6. Amount/account/reference mismatches are durable reconciliation states. Do not mark such a charge as “no payment,” allocate it as settled, or release its token automatically.

Payment-attempt state is monotonic and separate from reservation/allocation state. A late authoritative success after a prior failure is appended as new provider evidence and moves the booking to explicit reconciliation; it does not erase the earlier event. No callback may downgrade a verified success or clear an existing allocation.

### Automatic allocation and durable recovery

Use an idempotent service-only verified-outcome RPC, invoked only after server-to-server verification. The database cannot independently verify Paystack; it enforces that only a trusted server role can record verified outcomes and allocation. The RPC validates the attempt/obligation/reference/amount/currency and follows the common lock order.

On verified success:

1. The verifier stores/deduplicates the provider event in its separate inbox transaction; no inbox lock is retained while entering booking locks.
2. Processing locks student/session guard, room, reservation, obligation, attempt/transaction, then audit/outbox rows. It validates reference ownership, amount, currency, merchant/account, provider transaction ID, and the still-active exact token claim.
3. Insert the allocation with the reservation's unchanged `(property_room_id, occupancy_slot_id)`. A unique allocation per booking makes replay idempotent; an existing allocation is successful only when it matches the same room/token.
4. On the normal path, commit accepted payment, allocation, booking/stay state, audit event, and outbox completion atomically. Only then show the accommodation as allocated.

To preserve verified payment if allocation fails, first persist the verified transaction and allocation-retry outbox item in the processing transaction. Attempt allocation inside a savepoint; on allocation-only failure, roll back that sub-operation, set `paid_awaiting_allocation`, and commit payment evidence plus retry work. A worker leases tasks in a separate short transaction, commits the lease, and then retries the same room/token under the standard lock order. Record attempts and sanitized errors; alert/dead-letter after a defined threshold. Keep the original token held. Do not show the student as accommodated until the matching allocation exists. A periodic provider reconciliation job must recover successes missed when webhook delivery or the application/database was unavailable.

If retry proves the selected room cannot be honored (for example, data corruption or a legacy conflicting allocation), freeze the booking in a visible `reconciliation_required` state, retain all payment evidence, alert authorized agency operations, and follow a founder-approved refund/exception remedy. Never substitute another room or silently mark the student accommodated.

### State transitions and failure/recovery path

```mermaid
stateDiagram-v2
    [*] --> held
    held --> expired: uninitiated deadline passes
    held --> payment_pending: attempt and init outbox commit before deadline
    payment_pending --> allocated: verified success and exact-slot allocation commit
    payment_pending --> paid_awaiting_allocation: verified success; allocation savepoint fails
    paid_awaiting_allocation --> allocated: recovery retries same room/token
    payment_pending --> reconciliation_required: provider outcome unknown or mismatch
    reconciliation_required --> allocated: final verified success and same-slot allocation
    reconciliation_required --> payment_failed: final verified no-charge result and approved release
    reconciliation_required --> payment_pending: final no-charge result; retry permitted
    payment_pending --> payment_failed: no retries remain; all attempts conclusive and approved release
    payment_pending --> payment_pending: conclusive no-charge attempt; permitted retry creates new attempt
    held --> cancelled: authorized pre-initiation cancellation
    payment_failed --> reconciliation_required: late successful payment discovered
    expired --> reconciliation_required: late provider success discovered
    cancelled --> reconciliation_required: late provider success discovered
    expired --> [*]
    cancelled --> [*]
```

The expiry timer applies only to uninitiated holds. A verified failure is never interpreted as an expired hold. A conclusively failed attempt is immutable; while policy permits another attempt, the reservation remains `payment_pending`, retains the original room/token, and a retry creates a new attempt without changing the booking state, original hold deadline, or first payment-initiation timestamp. `payment_failed` ends the retry path and is reached only after all attempts are conclusively no-charge, no retry remains, and the approved release transition occurs. New authoritative evidence of a late charge reopens the booking only into `reconciliation_required`, never into a retry path. A late success can never take a different room. Its same-room or refund remedy remains a founder policy gate.

### Student/session confirmation guard

The founder allows multiple active applications and confirms at most one accommodation per student per academic session. Applications are not inventory claims. A `student_session_booking_claims` row keyed by `(student_user_id, academic_session_id)` serializes the active hold/payment/confirmation according to the approved hold policy; unique active stay enforcement protects the final state. A claim remains held through provider uncertainty and paid-but-unallocated recovery, and is released only by an explicit terminal transition or end-of-entitlement event.

Engineering mechanism is fixed: acquire this guard before room → reservation → payment rows. The recommended safe default is one active payment-confirmation claim per student/session. Whether a student may keep multiple pre-payment holds for different rooms, or may hold accommodations across overlapping dates at different institutions, remains a business-policy decision; these options do not alter the lock/constraint mechanism.

### RPC and server-action responsibilities

- **Public availability read:** return only safe room features, verified capacity/remaining tokens, property context, and eligible session choices. It is advisory and exposes no student, reservation, or payment records.
- **Create room hold:** student-authenticated RPC validates listing, room/property/type/session institution, verified inventory, dates, approved price, request fingerprint, and eligibility; it locks the room, claims exactly one token, and writes the hold atomically. A database trigger independently guards the token claim.
- **Start payment:** trusted server RPC locks the student/session guard, room, reservation, and obligation; it records one attempt and payment-init outbox row only before the five-minute deadline. The outbox worker calls the provider with a stable idempotency key/reference.
- **Provider callback and verification:** webhook handler authenticates and persists an idempotent inbox record. A separate worker verifies transaction status, amount, currency, merchant/account, and reference server-to-server. Browser redirects never set success.
- **Verified outcome/allocation:** service-only idempotent RPC commits verified payment evidence and allocates the same room/token, or commits a paid-but-unallocated exception and durable retry. It never accepts a different room.
- **Recovery/reconciliation workers:** claim inbox/outbox tasks in short committed lease transactions, then process using the common lock order. Periodic provider sweeps discover missed callbacks; allocation retries target only the originally selected room/token.
- **Expiry worker:** discovers candidates without holding reservation locks; then locks room → reservation, rechecks deadline/payment state, and expires only uninitiated holds.
- **Agency inventory RPCs:** create/edit verified physical rooms and token inventory, features, capacity, operational status, and blockouts with audit and room locking. Direct client DML is revoked. No routine post-payment allocation control.
- **Student reads:** RLS or narrow views expose only the student's own booking/payment status; a booking is described as allocated only when the exact allocation exists. Landlords do not receive payment secrets or private-document access.

### Agency and landlord responsibilities

Agency operations verify physical room identity, type, occupancy arrangement, maximum capacity, and operational status; configure institution-specific session dates; approve price revisions; monitor holds and recovery exceptions; and resolve emergency maintenance under an explicit policy. Agency staff do not routinely assign a room after payment or substitute a different room.

Landlords may submit property/price proposals and receive the approved property-level occupancy and financial oversight authorized by the founder. They do not operate inventory, confirm payment, allocate rooms, manage the payment retry queue, or view student private documents.

### Audit events and state transitions

Append an event in the same transaction as each state change. Minimum event types include:

`room_hold_created`, `room_hold_replayed`, `room_hold_expired`, `payment_initiated`, `provider_event_received`, `payment_verified_success`, `payment_verified_failure`, `payment_outcome_uncertain`, `duplicate_success_detected`, `allocation_created`, `allocation_retry_scheduled`, `allocation_retry_failed`, `allocation_recovered`, `booking_cancelled`, `room_capacity_changed`, `room_status_changed`, and `room_blockout_changed`.

Each event carries actor kind/ID, subject and prior/new state, physical room and session where relevant, timestamp, idempotency/correlation key, sanitized reason/error code, and provider reference/event key where needed. Keep provider payloads, credentials, and sensitive student documents out of the audit record. Log retries and operational overrides; retain immutable evidence for dispute and reconciliation handling.

### Reconcile current implementation before migration

Repository findings below are about checked-in code, not deployment:

- `202611300001_add_tenant_booking_foundation.sql` introduces academic sessions, physical-room records, reservations, payment attempts, allocations, state events, and booking RPCs. The current reservation path is room-type/aggregate based, with a five-minute hold and a room-type lock; it does not hold a selected physical room or one of its occupancy units.
- The current allocation model records verified payment as `paid_awaiting_allocation` and relies on a separate agency allocation operation. Its same-room overlap guard treats a room as exclusive, so it cannot support shared occupancy.
- `202611300002_admin_inventory_management.sql` adds inventory/session operations and session overlap validation but does not define occupancy arrangement, verified per-room capacity, or shared-slot accounting.
- `room_types` aggregate counts remain listing/legacy data, not proof that a particular physical room or session-specific occupancy unit is available.
- The existing booking experience is review-only. Legacy Paystack payment records are separate and inspection-linked; they must not be silently reinterpreted as new exact-room booking obligations.
- The earlier audit note in this document is not a current deployment check. Which migrations are applied, current live constraints/RLS/RPC definitions, and the live rows in reservations, allocations, or legacy payment tables are unknown until reverified through authorized read-only access.

Retain the existing session, inventory, booking, audit, and payment history where semantically compatible, but amend or replace the room-type hold and manual-allocation behavior only after a staged migration and cutover plan. Do not present any target RPC or constraint above as already implemented.

### Migration and data-preservation sequence

1. **Read-only reconciliation:** obtain an authorized read-only connection and migration ledger; inventory actual tables, constraints, functions, triggers, RLS/grants, rows, and legacy payment references. Take no production write action. Record provenance and counts without exposing credentials.
2. **Inventory verification:** reconcile real rooms to properties and room types using durable room identifiers and agency evidence. Compare aggregate room-type counts to registered physical rooms and explicitly classify gaps. Never manufacture missing physical rooms or capacity.
3. **Design and staging:** approve occupancy/maintenance/session/late-payment policies; prepare additive schema and RPC changes in a non-production environment; validate against a sanitized copy and preserve the old workflow until cutover criteria pass.
4. **Additive schema:** add verified capacity/arrangement/features, date-aware room reservations, exact-room allocations, obligations/attempt idempotency, provider event inbox, student/session guard, state audit, and allocation outbox. Add constraints/indexes initially in a safe validation mode where supported; reconcile existing duplicates before enforcing them.
5. **Backfill only provable facts:** map a legacy reservation/payment to a property room or session only when its records contain reliable evidence. Keep unmappable rows in their original tables with their original references/statuses; record a reconciliation exception rather than guessing a room, amount, owner, or successful allocation.
6. **Compatibility and cutover:** keep legacy reads/reporting available; stop creation of old room-type-only reservations only when exact-room inventory, constraints, RPCs, recovery worker, authorization, and monitoring are verified in staging. Use one authoritative write path—do not dual-create holds or payment obligations.
7. **Post-cutover monitoring:** reconcile provider successes against allocations and outbox work; monitor capacity invariants, duplicate provider events, unknown states, and legacy rows. Do not remove legacy tables until an approved retention/migration plan accounts for every row and reference.

Preserve reservation/payment IDs, provider references, statuses, timestamps, audit history, and storage links. Existing records without a trustworthy physical-room selection cannot be backfilled into exact-room allocations. Existing confirmed allocations remain authoritative historical evidence; do not rewrite them to match new capacity semantics. Legacy inspection-linked payments remain legacy payments unless a verified mapping and explicit migration policy establish their relation to a booking obligation. Never charge again merely because a legacy record cannot be mapped.

Rollback is additive and forward-recovery oriented. Before any real provider payment uses the new path, the old path can remain available behind a controlled cutover. After a payment is initiated or verified, do not roll back by deleting rows, clearing provider events, or releasing uncertain holds. Disable new initiation if necessary, preserve the room and payment evidence, and resolve outstanding outbox/reconciliation work with a forward fix. Test restoration and rollback procedures in staging; do not assume a destructive down migration is safe.

### Testing strategy

Run database tests in isolated local/staging fixtures, never against production and never with real payments:

- Room identity/property/type foreign keys; unverified, inactive, wrong-institution, closed-session, stale, and invalid-date selections fail safely.
- Private room permits only one overlapping unit; shared room permits up to verified maximum but rejects the next; arrangement features (for example self-contained) do not alter capacity.
- Half-open boundary dates do not overlap; overlapping sessions do; maintenance blockouts and operational status reject conflicting new holds.
- Parallel transactions compete for the same private room and the last shared slot: exactly one succeeds for one remaining unit, with no over-capacity result.
- Concurrent room capacity/status edit and reservation obey the same lock protocol and cannot invalidate committed units.
- Expired uninitiated hold frees capacity; payment initiation racing expiry has exactly one valid outcome; pending and uncertain attempts retain capacity past the five-minute deadline.
- Replayed idempotency keys, provider events, successful verification, and allocation workers produce one obligation, one accepted payment, one exact-room allocation, and one stay.
- Conclusive failure releases only according to policy; delayed success and duplicate successful charge remain visible and enter the correct recovery path.
- Inject allocation failure after verified payment: payment evidence and outbox task persist, booking is not displayed as allocated, retries target the original room, and a recovery retry can complete once.
- A mismatching pre-existing allocation, competing student/session confirmation, and room-capacity corruption produce explicit invariant/reconciliation errors rather than substitution.
- RLS/grants reject student, landlord, and ordinary agency direct writes to payment verification/allocation tables; only trusted server roles can invoke privileged RPCs.
- Legacy reservations, allocations, inspection-linked payment references, and unmappable records remain queryable and unchanged through migration rehearsal.

Include multi-connection concurrency tests; single-transaction unit tests alone cannot prove serialization of the last available unit. Test idempotency and fault injection at each commit boundary, then reconcile the database state and audit/outbox evidence after every injected failure.

### Decisions and risks still requiring approval

Founder-policy decisions and their options, safe defaults, and feature gates are listed in [10 — Decisions and Open Questions](./10-decisions-and-open-questions.md). They include F-08/F-09, duplicate successful charges, permanent exact-room failure, merchant/payout responsibility, emergency inventory exceptions, and student concurrency. The exact-room schema, lock order, payment idempotency, provider reconciliation, and allocation recovery are engineering decisions already specified here; do not present them as unresolved choices.

Until payment policies are approved, the schema and workflows may be tested with synthetic fixtures only. This design does not authorize real charges, unapproved financial remedies, live data changes, or deployment.
