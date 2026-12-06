# De Crown Cottage Target Architecture and Integration Blueprint

- **Status:** Proposed target architecture; documentation only.
- **Prepared:** 30 November 2026
- **Repository baseline:** `feature/tenant-booking-payment`, HEAD `f7ab6ffdff2455581397f92d88305c6de207506b`
- **Deployment status:** No checked-in migration or target feature is assumed to be deployed.

## 1. Purpose, authority, and guardrails

This blueprint joins the audited public property journey, optional inspection workflow, booking foundation, legacy Paystack path, and agency operations into one target design. It does not authorize implementation, migration, production access, payment processing, or data changes.

The controlling founder decision is selection of an **individual physical room** and automatic allocation of that exact room after independent successful payment verification. The system holds the exact room or one shared-occupancy slot before checkout; it does not hold anonymous room-type capacity and must not silently substitute another room. Private/shared occupancy is distinct from room features, and each physical room has a positive maximum occupancy. The latest founder confirmation on 30 November reaffirms F-04 in the founder specification and supersedes the earlier same-day branch amendment proposing room-type holds followed by manual allocation. That superseded amendment remains historical, not target policy.

Other controlling boundaries:

- Public property browsing is available without registration.
- Inspection is optional and separate. It cannot reserve capacity or gate booking or payment.
- Accommodation is one full annual/session payment, not monthly billing or instalments.
- All listed property fees that are applicable to the accommodation belong in the annual obligation. Fee applicability still needs to be defined.
- Landlords do not manage physical room inventory, verify payment, or allocate rooms.
- Preserve the existing booking foundation; do not create a second reservation system.
- Reconcile live schema and migration history before any database work. The payment integration is blocked until the approved financial decisions F-08 and F-09 are resolved.

Relevant approved references: [database architecture](../tenant-portal-architecture/01-database-architecture.md), [roles and permissions](../tenant-portal-architecture/02-roles-and-permissions.md), [business workflows](../tenant-portal-architecture/03-business-workflows.md), [backend architecture and payment gate](../tenant-portal-architecture/05-backend-architecture.md), [database reconciliation](../tenant-portal-architecture/08-database-reconciliation.md), [implementation roadmap](../tenant-portal-architecture/09-implementation-roadmap.md), [decisions and open questions](../tenant-portal-architecture/10-decisions-and-open-questions.md), and the [founder decision specification](../DE_CROWN_FOUNDER_DECISIONS_ARCHITECTURE_SPEC.md).

## 2. Current-state architecture — audited baseline

This section describes the checked-in application and migrations, not the proposed target and not a claim about the live database.

| Area | Current implementation |
|---|---|
| Public discovery | `/`, `/explore`, and `/properties/[slug]` share the published-property data-access function. It reads published and verified listings, room types, fees, images, and amenities. Browsing does not require an account. Displayed availability comes from legacy aggregate `room_types.available_count`. See [public property data](../../src/lib/data/public-properties.ts), [homepage featured properties](../../src/components/home/FeaturedProperties.tsx), and [explore](../../src/components/explore/ExploreContent.tsx). |
| Property details | Details display room types, rent, fee breakdown, and separate inspection and booking entry points. Booking links carry property and room-type IDs to `/book`. See [PropertyDetailsContent](../../src/components/property/PropertyDetailsContent.tsx). |
| Booking review | `/book` carries step, institution, session, property, and room-type selections in query parameters. It reads published listings, universities, the student profile, and open sessions. Institution mismatch is explained. The review creates no reservation, hold, or payment. See [BookingExperienceContent](../../src/components/booking/BookingExperienceContent.tsx) and [academic session options](../../src/lib/data/academic-session-options.ts). |
| Authentication | Supabase Auth is the identity source; server-side auth stores access and refresh tokens in HTTP-only cookies, and application roles/profile data are separate. See [auth-server.ts](../../src/lib/supabase/auth-server.ts) and [account data](../../src/lib/data/account.ts). |
| Inspection | A signed-in student submits an optional inspection request from property details. The server action validates the student, property/room type, aggregate listing availability, phone, preferred date, group size, and note, then inserts `inspection_requests` with `requested` status. The success view now provides a direct continue-to-booking action while preserving property/room-type/institution/session context. Inspection remains separate from any physical-room hold. See [request action](../../src/app/properties/inspection-actions.ts), [form](../../src/components/property/InspectionRequestForm.tsx), [student dashboard data](../../src/lib/data/student-dashboard.ts), and [account actions](../../src/app/account/inspection-actions.ts). |
| Inspection operations | Provider pages can read property-scoped inspection data and activity. The provider status action rejects updates, while checked-in database policies/triggers allow providers to update statuses for their own properties. No agency inspection-management UI was found. Scheduling is represented by a preferred date and status, not a time-slot workflow. |
| New booking foundation | The checked-in migration defines academic sessions, physical inventory, room-type capacity reservations, payment attempts, allocation records, state events, RLS, triggers, and RPCs. No student or agency application call sites for those booking/allocation RPCs were found. See [tenant booking foundation migration](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql) and [admin inventory migration](../../supabase/migrations/202611300002_admin_inventory_management.sql). |
| Legacy payments | The student account exposes Paystack payment only for a completed inspection. Legacy payment rows reference an inspection, not a booking/session. Server verification checks gateway amount and currency, then decrements aggregate `room_types.available_count`; this is separate from the new physical-inventory capacity model. See [legacy payment action](../../src/app/payments/actions.ts), [payment context](../../src/lib/data/accommodation-payments.ts), [verification](../../src/lib/payments/verification.ts), and [webhook](../../src/app/api/payments/paystack/webhook/route.ts). |
| Agency operations | `/admin/inventory` can create/open/close academic sessions and register/change physical-room status. `/admin/payments` configures provider payout accounts; it is not a student booking or allocation queue. There is no application UI for paid new bookings or room allocation. See [admin inventory actions](../../src/app/admin/inventory/actions.ts), [inventory data](../../src/lib/data/admin-inventory.ts), and [admin payments](../../src/components/admin/AdminPaymentsContent.tsx). |

### Current-state integration gaps

1. `/book` is a review-only experience. The application does not call `create_tenant_booking`, create a hold, initiate a new-booking payment, or display `room_reservations`.
2. The inspection-to-review navigation is now connected, but the inspection record and booking review carry a room type, not a selected physical-room ID or occupancy slot.
3. The legacy payment action requires a completed inspection, contrary to the approved optional-inspection rule.
4. Public/legacy availability uses aggregate room-type counts; the new booking capacity RPC uses agency-registered physical rooms and active reservations. No reconciliation or shared availability view was found.
5. The booking foundation has no approved-price/fee snapshot or annual payment obligation. Its payment-attempt table stores booking, reference, status, and timestamps, but not the amount/currency snapshot required for a financial charge.
6. `/admin/inventory` does not display bookings; the allocation RPC has no application call site. There is no automatic exact-room allocation path, durable allocation retry queue, or paid-but-unallocated exception dashboard.
7. The inspection provider policy, status trigger, and rejecting provider action do not express one consistent operational owner.
8. The callback page verifies a payment before checking that the reference belongs to the signed-in student. The legacy availability decrement is a read-then-write operation and its failure is swallowed. These are legacy-flow risks to address before relying on or extending that flow.
9. The checked-in migrations do not define the legacy `accommodation_payments` or `provider_payment_accounts` tables. Their live schema, policies, and migration history remain unverified.

The checked-in SQL is not the target implementation for this decision. Migration `202611300001` defines `property_rooms` with room code/type/status only; `room_reservations` has no `property_room_id` and `create_tenant_booking` locks a room-type row, counts available physical records, and holds one aggregate room-type unit. `has_tenant_booking_capacity` counts reservation rows per room type/session, not per physical-room occupancy slot. `record_tenant_booking_payment_outcome` changes a normal successful booking to `paid_awaiting_allocation`; it does not allocate. `allocate_tenant_booking_room` requires an agency admin and rejects every overlapping allocation to the same room, so it cannot support shared occupancy or bind to a student preselection. `202611300002` registers a room using only room type, code, and operational status. These definitions are checked in only; deployment is unverified.

The migration RLS allows admins to manage inventory and a student to read their own already allocated room; there is no public inventory/availability read policy. The generated [database types](../../src/types/database.ts) contain none of the new booking tables, and [StudentProperty](../../src/types/property.ts) models room types and aggregate counts only. No application call sites for the booking/hold/payment-outcome/allocation RPCs were found. These are migration and application gaps, not assumptions that production matches the SQL.

## 3. Target system architecture

### 3.1 Responsibilities and boundaries

| Actor/system | Responsibilities | Must not do |
|---|---|---|
| Guest/student | Browse published properties and safe physical-room descriptions; optionally request an inspection; select a room and an open session for the property's institution; create and view their own exact-room booking; cancel only an eligible uninitiated hold; initiate payment when the approved payment flow is enabled; see the allocated room only after allocation is persisted. | Choose an institution unrelated to the selected property, create capacity outside the booking operation, mark a payment as successful, allocate/substitute a room, or access another student's records. |
| De Crown Agency | Configure academic sessions; approve effective prices; register and verify physical rooms, features, maximum occupancy and arrangement; control operational availability; oversee bookings, expiry and reconciliation; monitor automatic allocation and recover exceptions; audit operational actions. | Treat a browser redirect as payment proof, release capacity while payment is pending/uncertain, perform routine post-payment allocation, or silently substitute another room. |
| Landlord | Propose rent/fees and provide room information or correction requests; view approved property-level occupancy and financial oversight and permitted basic occupant information. | Create/manage physical inventory, alter availability, verify payments, manage payment attempts, allocate rooms, or coordinate agency operations. |
| Paystack | Process the requested transaction and provide transaction status/webhook events. | Decide application eligibility, booking capacity, room allocation, or the authoritative booking state. |
| Application/backend | Verify identity and role server-side; derive the institution from the property; validate the room/session; call narrow RPCs; derive charge from an approved snapshot; verify provider state server-to-server; persist idempotent outcomes and allocation retries; expose only actor-scoped data. | Trust client-supplied role, amount, payment success, availability, or room choice as authorization or financial truth. |
| Supabase/PostgreSQL | Enforce row-level access, room-slot capacity, exact-room binding and state invariants transactionally; retain booking/payment/allocation/audit events; expose narrow read and mutation RPCs. | Assume a migration file is deployed without reconciling the live catalog and migration ledger. |

MVP agency access is the platform owner and trusted agency administrators. A provider/agent relationship is not proof of agency employment. Agency membership/capability separation remains future authorization design.

### 3.2 Logical data relationships

Reuse and evolve `room_reservations`, `tenant_booking_payment_attempts`, `tenant_booking_state_events`, `property_rooms`, `room_allocations`, and `academic_sessions` from the existing booking foundation after schema reconciliation. Do not introduce a parallel reservation system or connect the legacy inspection payment table to the new booking flow as a shortcut. `room_reservations` must carry the selected physical-room ID and one occupancy unit; room allocation must point to the same room.

```text
auth.users 1—1 profiles
universities 1—many academic_sessions
universities 1—many properties
properties 1—many room_types 1—many agency-registered property_rooms
property_rooms 1—many room feature tags; each room has occupancy arrangement + max occupancy
profiles(student) 1—many room_reservations
room_reservations many—1 exact property_room and academic_session
room_reservations 1—many tenant_booking_payment_attempts
room_reservations 1—many tenant_booking_state_events
room_reservations 1—0..1 room_allocations
room_allocations many—1 exact property_rooms; shared room may have multiple eligible occupants
inspection_requests → student + property + optional room_type (separate from reservation/payment)
```

The following ERD describes the target logical relationships. `property_room_id`, room feature/arrangement fields, provider-event inbox, and allocation outbox are not present in the checked-in booking migration; exact DDL depends on Phase 0 reconciliation.

```mermaid
erDiagram
  UNIVERSITIES ||--o{ PROPERTIES : lists
  UNIVERSITIES ||--o{ ACADEMIC_SESSIONS : configures
  PROPERTIES ||--o{ ROOM_TYPES : classifies
  ROOM_TYPES ||--o{ PROPERTY_ROOMS : describes
  PROPERTY_ROOMS ||--o{ PROPERTY_ROOM_FEATURES : has
  ROOM_FEATURES ||--o{ PROPERTY_ROOM_FEATURES : catalogues
  PROFILES ||--o{ ROOM_RESERVATIONS : holds
  ACADEMIC_SESSIONS ||--o{ ROOM_RESERVATIONS : scopes
  PROPERTY_ROOMS ||--o{ ROOM_RESERVATIONS : selected_for
  ROOM_RESERVATIONS ||--o{ TENANT_BOOKING_PAYMENT_ATTEMPTS : has
  TENANT_BOOKING_PAYMENT_ATTEMPTS ||--o{ PAYMENT_PROVIDER_EVENTS : receives
  ROOM_RESERVATIONS ||--o| ROOM_ALLOCATIONS : allocates_exactly
  PROPERTY_ROOMS ||--o{ ROOM_ALLOCATIONS : occupied_by
  ROOM_RESERVATIONS ||--o{ TENANT_BOOKING_STATE_EVENTS : records
  ROOM_RESERVATIONS ||--o{ BOOKING_OUTBOX : retries
  PROFILES ||--o{ INSPECTION_REQUESTS : separately_requests
  PROPERTIES ||--o{ INSPECTION_REQUESTS : receives

  PROPERTY_ROOMS {
    uuid id PK
    uuid property_id FK
    uuid room_type_id FK
    string room_code
    int max_occupancy
    string occupancy_arrangement
    string operational_status
  }
  PROPERTY_ROOM_FEATURES {
    uuid property_room_id FK
    uuid room_feature_id FK
  }
  ROOM_RESERVATIONS {
    uuid id PK
    uuid student_user_id FK
    uuid property_room_id FK
    uuid academic_session_id FK
    int occupancy_units
    date session_starts_on
    date session_ends_on
    string status
    timestamptz hold_expires_at
  }
  ROOM_ALLOCATIONS {
    uuid id PK
    uuid booking_id FK
    uuid property_room_id FK
    string allocation_source
    timestamptz allocated_at
  }
  TENANT_BOOKING_PAYMENT_ATTEMPTS {
    uuid id PK
    uuid booking_id FK
    string provider_reference UK
    string status
  }
```

Features (self-contained, furnished, private bathroom, and other approved room attributes) are independent from `occupancy_arrangement` (`private` or `shared`). A private room permits one student per overlapping session; a shared room permits up to its positive `max_occupancy`, with each student booking consuming one slot. `room_reservations` holds the exact selected room/slot. A successful verified payment automatically inserts the `room_allocations` row for that same room and activates accommodation. A logical approved-price snapshot and full-session payment obligation are required before financial integration; those structures are not present in the booking migration and must be designed only after reconciliation.

### 3.3 Target system architecture diagram

```mermaid
flowchart LR
  Guest["Guest / student"] --> PublicUI["Next.js public pages<br/>Homepage · Explore · Property details"]
  PublicUI --> PropertyData["Shared public property data access"]
  PropertyData --> ListingDB[("Published properties<br/>sessions · room types · prices · images")]
  PropertyData --> AvailabilityRead["Safe session-specific room availability"]
  AvailabilityRead --> PhysicalDB[("property_rooms<br/>features · arrangement · max occupancy")]
  AvailabilityRead --> ReservationDB[("room_reservations")]
  AvailabilityRead --> Allocations[("room_allocations")]

  PublicUI --> InspectionUI["Optional inspection request"]
  InspectionUI --> InspectionAction["Authenticated request action"]
  InspectionAction --> InspectionDB[("inspection_requests")]
  InspectionUI -. "continue with same property/room/session" .-> BookingUI

  PublicUI --> BookingUI["Property context<br/>physical room · property-derived institution · session"]
  BookingUI --> LaunchGate{"Booking and checkout enabled?"}
  LaunchGate -->|"No: review only"| ReviewOnly["No booking or capacity hold"]
  LaunchGate -->|"Yes, after approvals"| BookingAction["Authenticated booking action"]
  BookingAction --> CreateHold["create_tenant_booking<br/>exact room/slot + idempotency key"]
  CreateHold --> ReservationDB
  CreateHold --> StateEvents[("tenant_booking_state_events")]
  CreateHold --> PaymentService["Server payment orchestration"]
  SessionDB[("academic_sessions")] --> CreateHold
  PhysicalDB --> CreateHold

  BookingUI --> StudentAccount["Student account<br/>own booking/payment/allocation history"]
  ReservationDB --> StudentAccount
  PaymentAttempts[("tenant_booking_payment_attempts")] --> StudentAccount
  Allocations --> StudentAccount

  PriceSnapshot[("Approved price snapshot<br/>and annual obligation")]
  CreateHold --> PriceSnapshot
  PaymentService --> PriceSnapshot
  PaymentService --> StartAttempt["start_tenant_booking_payment"]
  StartAttempt --> PaymentAttempts
  PaymentService --> Paystack["Paystack"]
  Paystack --> Webhook["Signed webhook / browser return"]
  Webhook --> Verify["Server-to-server verification"]
  Verify --> Outcome["record_tenant_booking_payment_outcome"]
  Outcome --> ReservationDB
  Outcome --> StateEvents
  Outcome --> AutoAllocate["Atomic exact-room allocation"]
  AutoAllocate --> Allocations
  AutoAllocate --> ReservationDB
  AutoAllocate --> StateEvents
  AutoAllocate --> Stay[("Active accommodation")]
  Outcome -. "transient allocation failure" .-> Retry[("Durable allocation retry/outbox")]
  Retry --> AutoAllocate

  Agency["De Crown Agency admin UI"] --> SessionOps["Session configuration"]
  Agency --> InventoryOps["Physical-room verification<br/>features · capacity · status"]
  Agency --> ExceptionQueue["Reconciliation and allocation exceptions"]
  SessionOps --> SessionDB
  InventoryOps --> PhysicalDB
  ExceptionQueue --> ReservationDB
  ExceptionQueue --> Retry

  Landlord["Landlord oversight UI"] --> ReadOnly["Property-scoped reporting projection"]
  ListingDB --> ReadOnly
  ReservationDB --> ReadOnly
  Allocations --> ReadOnly
  ReadOnly -. "no inventory, payment verification, or allocation controls" .-> Landlord
```

This is the intended target, not the current implementation. End-to-end payment launch remains gated on F-08 (settlement/merchant/commission) and F-09 (cancellation/refund) approval. The price snapshot/obligation, safe availability read, exact-room reservation/allocation, and retry/outbox are logical target components, not claims that those objects or call sites exist. Until separately approved and implemented, `/book` remains review-only and creates no hold.

## 4. Intended student journey

### 4.1 Common entry

`Homepage → Explore → Property details`

The public pages use the same published listing source. Property details is the main decision page: it explains the property, its institution, published room features, occupancy arrangement, maximum occupancy, approved annual pricing, and session-specific availability. Students choose an **individual physical room**. Room features (such as self-contained, furnished, private bathroom) are separate from private/shared occupancy arrangement. A room must not be presented as available without evaluating its capacity for the selected academic session.

### 4.2 Optional inspection branch

From property details, a student may select a room and submit an optional inspection request. If authentication is required, the return path must retain the property, selected physical room, institution derived from the property, and session context. Existing inspection records store a room type, so the selected physical room is journey context only unless a future inspection data decision says otherwise. The request creates no room hold, booking/payment obligation, or availability guarantee.

After submission, show confirmation and a direct continue-to-booking action carrying the same property/room/session context. The student can also open inspection history. No inspection status is checked by booking or payment eligibility. Direct booking skips inspection and converges on the same booking flow.

### 4.3 Direct booking branch

Both inspection and direct paths converge on the same target booking workflow:

1. Browse published property details without registering. The property determines the institution; no separate institution-selection step is shown. If the student's profile institution does not match, explain the mismatch and enforce the approved eligibility rule server-side.
2. Select an open academic session for the property's institution. Because availability is session-specific, do not claim a room is available before a session is known. If there is exactly one eligible session, it may be preselected; do not guess when there are multiple or none.
3. View the actual room's features, private/shared arrangement, maximum occupancy, annual price, and availability for that session. A shared room has one booking slot per student up to its maximum; private occupancy permits one student.
4. After authentication, preserve the property, room ID, and session through sign-in. Submit the selected room/session to the reservation action. The database independently validates published/verified property, property-derived institution, open session, operational status, exact room ownership, overlapping reservations, and remaining slot capacity.
5. The transaction creates a five-minute hold for the exact physical room or occupancy slot. Payment must be initiated before the deadline. Once payment starts, expiry is suspended while status is pending or uncertain.
6. Payment is initialized only from the server-derived approved price snapshot. The provider redirect is not proof; a trusted server independently verifies transaction reference, amount, currency, and status.
7. On verified success, the database allocates the exact held room/slot automatically and atomically updates allocation, booking/stay status, and audit history. No routine agency allocation or room substitution occurs.
8. The student sees confirmation with the allocated room only after the allocation row exists. A transient allocation failure enters automatic retry/reconciliation; until then the student sees payment received/room confirmation pending, not successful accommodation.
9. Back-navigation and account history preserve the same property, room, and session. Invalid or stale selections return to property details or Explore, never to an unrelated housing search.

### 4.4 Student journey flowchart

```mermaid
flowchart TD
  Home["Homepage"] --> Explore["Explore published properties"]
  Explore --> Details["Property details<br/>physical-room features + costs"]
  Details --> Session["Select/confirm open session<br/>institution derived from property"]
  Session --> Rooms["View session-eligible rooms<br/>private/shared + max occupancy"]
  Rooms --> Select["Select exact physical room"]
  Select --> Choice{"Request an inspection?"}

  Choice -->|"Yes, optional"| InspectForm["Request inspection<br/>preserve room/session context"]
  InspectForm --> AuthCheck{"Signed in as student?"}
  AuthCheck -->|"No"| SignIn["Sign in / create student account<br/>preserve property + room + session"]
  SignIn --> SaveInspection
  AuthCheck -->|"Yes"| SaveInspection["Save inspection request"]
  SaveInspection --> Confirmation["Show request status<br/>no room hold or payment"]
  Confirmation --> Continue["Continue booking with same exact room + session"]

  Choice -->|"No, skip inspection"| Continue

  Continue --> Review["Review property, exact room, session and full annual price"]
  Review --> LaunchGate{"Booking and payment enabled?"}
  LaunchGate -->|"No"| ReviewOnly["Remain in review<br/>no reservation or hold"]
  LaunchGate -->|"Yes, after approvals"| Confirm["Student confirms booking"]
  Confirm --> Hold["create_tenant_booking<br/>atomic exact-room/slot hold"]
  Hold --> Payment["Immediately initiate one full annual/session payment"]
  Payment --> Outcome{"Server-verified outcome"}
  Outcome -->|"Success + allocation"| Allocated["allocated<br/>show exact room in account"]
  Outcome -->|"Failed"| Failed["payment_failed / retry policy"]
  Outcome -->|"Uncertain"| Reconcile["reconciliation_required<br/>capacity retained"]
  Outcome -->|"Success, allocation exception"| Retry["paid_awaiting_allocation<br/>durable automatic retry"]
  Retry --> Allocated
```

Inspection and direct booking converge at the same institution/session and booking review steps. Inspection is never a branch condition for payment.

## 5. Booking and payment lifecycle

### 5.1 Lifecycle states

| State | Meaning and capacity behavior | Existing database support |
|---|---|---|
| `held` | One unit in the exact selected room is held. Effective limit is one student for private arrangement or `max_occupancy` for shared arrangement. Initial deadline is five minutes to initiate payment. | Current `create_tenant_booking` holds one unit of room-type capacity, has no selected physical-room ID, and must be redesigned to lock/check one room/slot. |
| `payment_pending` | A trusted server has recorded a payment attempt and started payment. The initial five-minute expiry no longer releases the exact room/slot. | Current `start_tenant_booking_payment` records an attempt and changes the booking state; it does not call Paystack. Its five-minute behavior can be retained after the hold dimension is changed. |
| `allocated` | Independently verified payment and allocation of the exact selected room/slot committed; accommodation is confirmed. | Current status is reached only by a separate agency RPC after payment, and the migration does not bind allocation to a room selected in the reservation. Target requires payment outcome and exact-room allocation atomically. |
| `paid_awaiting_allocation` | Exception-only state: verified payment is durable but a transient allocation failure is being retried. It is not a successful accommodated outcome and retains the exact slot. | Current payment outcome RPC uses this as the normal successful-payment state. Target changes it to a recoverable outbox/worker state; manual allocation is not the routine path. |
| `expired` | An uninitiated `held` reservation passed its expiry deadline. Its slot is released. | Current `expire_tenant_booking_holds` is service-role-only; `create_tenant_booking` also expires holds while checking a room type. No application scheduler/worker call site was found. |
| `cancelled` | Student cancellation is allowed only for their own eligible, uninitiated `held` booking. Admin reconciliation has a separate resolution path. | `cancel_tenant_booking`; `resolve_tenant_booking_reconciliation` can resolve a reconciliation case as cancelled when its guards allow it. |
| `payment_failed` | Payment failed conclusively; capacity can be released under the defined transition. | `record_tenant_booking_payment_outcome` records a conclusive failure. Retry semantics and whether a new booking/attempt is used require decision and design. |
| `reconciliation_required` | Payment is uncertain, late, duplicated, or otherwise inconsistent. The exact slot is retained until a trusted outcome is conclusive. | Current `record_tenant_booking_payment_outcome` can record uncertainty; `resolve_tenant_booking_reconciliation` is admin-only. Durable provider-event intake, automatic polling/retry, and an escalation queue are missing. |

`room_reservations` transitions are guarded and state changes are recorded by database triggers in `tenant_booking_state_events`. The checked-in foundation does not store a selected physical room, model room features/arrangement/per-room capacity, support shared occupancy, or automatically allocate on payment. Its transition guard does not permit the target atomic `payment_pending → allocated` path. It also lacks the one-confirmed-accommodation-per-student/session invariant, approved-price snapshot, and annual payment obligation. No deployment of these migrations is assumed.

### 5.2 State diagram

```mermaid
stateDiagram-v2
  [*] --> held: create_tenant_booking
  held --> payment_pending: start_tenant_booking_payment before deadline
  held --> expired: deadline passes before payment starts
  held --> cancelled: student cancels eligible hold

  payment_pending --> allocated: verified success + exact-room allocation
  payment_pending --> paid_awaiting_allocation: success recorded; retry allocation
  payment_pending --> payment_failed: conclusive failure recorded
  payment_pending --> reconciliation_required: uncertain / inconsistent outcome

  paid_awaiting_allocation --> allocated: automatic retry of same room succeeds
  paid_awaiting_allocation --> reconciliation_required: retry detects persistent conflict

  reconciliation_required --> allocated: verified success + exact-room recovery
  reconciliation_required --> payment_failed: agency resolves conclusive failure

  expired --> [*]
  cancelled --> [*]
  payment_failed --> [*]
  allocated --> [*]
```

The diagram omits post-payment cancellation/refund transitions because those policies are unresolved. Do not infer a refund, release, or rebooking behavior from this state model.

### 5.3 Booking/payment sequence

This is the target sequence after F-08/F-09 are resolved and the financial design is separately approved. Until then, the booking page remains review-only and creates no reservation or hold.

```mermaid
sequenceDiagram
  actor Student
  participant UI as Student booking UI
  participant Server as Next.js server action/service
  participant DB as Supabase/Postgres
  participant Gateway as Paystack

  Student->>UI: Confirm property, exact room, session
  UI->>Server: Submit room ID, session ID, idempotency key
  Server->>DB: create_tenant_booking(property room, session, key)
  DB->>DB: Derive institution; lock room and count overlapping units
  DB-->>Server: booking ID, held, expiry
  Server->>DB: Read approved immutable amount snapshot
  Server->>DB: start_tenant_booking_payment(booking ID, unique reference)
  DB-->>Server: Attempt ID; booking becomes payment_pending
  Server->>Gateway: Initialize payment with server-derived amount/reference
  Gateway-->>UI: Hosted checkout URL
  Gateway-->>Server: Signed webhook and/or browser return
  Server->>Gateway: Verify transaction server-to-server
  Server->>Server: Check reference, amount, currency, booking and outcome
  Server->>DB: record verified outcome(reference, outcome)
  DB->>DB: Lock booking/room; persist payment; allocate exact room
  DB->>DB: Update attempt, booking/allocation and append event atomically
  DB-->>UI: Student reads allocated room from server-owned records
  DB-->>Worker: Durable retry task if allocation transaction has a recoverable failure
  Worker->>DB: Idempotently retry allocation for the same room
```

The browser return is a status-display trigger, never proof of payment. The server must authorize ownership before any payment mutation, independently verify provider transaction, enforce idempotency, and derive amount/currency from the approved booking snapshot. A durable provider-event inbox (unique provider event/reference) makes duplicate webhooks harmless; an allocation outbox/retry makes a verified success recoverable if exact-room allocation fails. Allocation replays return the existing allocation. The current legacy callback’s verification-before-ownership ordering must not be copied.

### 5.4 Authoritative room availability and occupancy

The database, not the public listing count or browser, is authoritative. A read model may display candidate availability, but the hold RPC must repeat every check transactionally.

For the selected property's open academic session, evaluate each individually verified `property_rooms` record:

1. The property is published and verified; its institution matches the session. The property supplies institution context; the student does not choose another institution in the booking flow. Existing profile/property eligibility checks remain server-side.
2. The room's `operational_status` is `available`. This is a separate gate; an available status does not mean unoccupied or indicate remaining slots. Date-specific maintenance/unavailability must also exclude overlapping periods if that data is introduced.
3. Use the session's immutable half-open date interval `[starts_on, ends_on)`. Two bookings compete when their intervals overlap, even if they have different session IDs.
4. Compute effective booking capacity as `1` for `private` arrangement and the room's positive `max_occupancy` for `shared`. Each MVP booking consumes one student slot. Features such as self-contained, furnished, or private bathroom do not alter this calculation.
5. Count each overlapping reservation once by its selected `property_room_id`: unexpired `held`, `payment_pending`, `paid_awaiting_allocation`, `reconciliation_required`, and `allocated` consume a slot. A `held` row counts only while `hold_expires_at > now()`. Exclude `expired`, `cancelled`, and conclusive `payment_failed` rows. An allocation row does not add a second count to its reservation.
6. Remaining slots are `effective_capacity - active_occupancy_units`; a room is selectable only when this is greater than zero. Never derive room IDs or availability from `room_types.available_count`.

Guests can browse safe published room attributes; session-specific availability requires a selected/confirmed session associated with the property's institution. If there are multiple eligible sessions, do not guess. The public read surface must not expose student, payment, internal room, or allocation records.

### 5.5 Required database constraints, indexes, and RPC responsibilities

These are target responsibilities for additive/replacement migrations after Phase 0; they do not describe what the checked-in migrations currently enforce.

- **Room model:** `property_rooms.max_occupancy > 0`; `occupancy_arrangement IN ('private','shared')`; operational status remains its own field. Add normalized room-feature data. Keep unique `(property_id, room_code)`.
- **Room selection:** add `property_room_id` and `occupancy_units = 1` to the reused reservation model. Enforce that the room belongs to the stored property and room type with composite foreign keys or an equivalent database guard. The allocation must use exactly this room ID.
- **Serialization:** `create_tenant_booking` locks the selected physical-room row `FOR UPDATE`, expires only stale uninitiated holds, counts overlapping active reservations, and inserts the hold in the same transaction. The same row lock protects inventory edits that reduce capacity. A plain `CHECK` cannot protect cross-row shared capacity.
- **Student/session confirmation:** retain F-11's multiple active options but serialize successful confirmations for a student/session and enforce one confirmed accommodation with a database guard/unique partial index. An uncertain payment blocks another confirmation until reconciled.
- **Idempotency:** unique student-scoped reservation request key; unique provider reference and provider event ID; current partial unique index for one pending/uncertain attempt per booking may be retained after review; unique allocation per booking (already present in the checked-in migration). A replay returns the prior reservation/payment/allocation instead of duplicating it.
- **Lookup indexes:** index rooms by property/status; reservations by `property_room_id`, status, hold expiry, and session date range; allocations by room; payment attempts by booking/reference; state/provider/outbox events by booking or idempotency key and creation/processing state. Use an overlap-capable date index only after validating required PostgreSQL extensions and query plans.
- **`list_available_property_rooms(property_id, session_id)`:** narrow public-safe read function/view returns only displayable room features, arrangement, capacity, price association and calculated remaining slots. It is advisory and does not authorize a hold.
- **`create_tenant_booking(property_room_id, session_id, idempotency_key)`:** authenticated student RPC derives the property institution, validates profile/property/session/room, locks and rechecks capacity, snapshots approved pricing, and returns the exact-room hold with expiry.
- **`expire_tenant_booking_holds`:** scheduled trusted worker marks only expired, uninitiated holds as expired. `start_tenant_booking_payment` locks the booking, validates the deadline and records the payment-initiation boundary; no expiry job releases payment-pending or uncertain slots.
- **`record_tenant_booking_payment_outcome`:** service-only entry after independent provider verification; deduplicates events, locks booking/room, stores conclusive outcome, and normally creates exact-room allocation plus `allocated` state in one transaction. It must not depend on an agency user choosing a room.
- **Allocation recovery:** a durable provider-event inbox and allocation outbox/retry queue preserve the verified result and retry only the reserved room after transient failure. The allocation function is idempotent and verifies slot, dates, status, and exact-room identity. The agency receives persistent exceptions, not routine allocation tasks.
- **Audit/events:** append-only state and operational events record actor/system identity, booking, selected room, session, provider reference/event, correlation/idempotency key, transition/outcome, and reason. A system allocation uses an explicit system actor/source, never a fabricated admin user.

## 6. Agency booking management and physical allocation

The agency console must separate session/inventory administration from booking operations while using the same booking foundation:

- **Sessions:** create, open, close, and audit per-university academic sessions. Existing admin session operations are in [admin inventory actions](../../src/app/admin/inventory/actions.ts) and [the admin inventory migration](../../supabase/migrations/202611300002_admin_inventory_management.sql).
- **Inventory:** register and verify actual property rooms, independent room features, private/shared arrangement, maximum occupancy, operational status, and any date-specific unavailability. Only agency personnel control inventory. Do not transform aggregate room counts into invented physical rooms.
- **Booking and exception queue:** show active holds, initiation deadlines, payment attempt states, automatic allocation retries, and cases that require escalation, scoped to authorized agency personnel.
- **Allocation:** the trusted payment outcome transaction allocates the exact held room/slot automatically. Agency personnel do not choose a different room or perform routine post-payment allocation. Any exceptional correction requires a defined student-consent/remedy policy and an audited operation; no silent substitution.
- **Reconciliation:** expose uncertain provider outcomes and persistent allocation failures with evidence and an audited resolution action. Retry the same room automatically first. Do not mark the student accommodated until the matching allocation exists, and do not provide a status override that bypasses database guards.
- **Landlord view:** read-only, property-scoped oversight. It may show operational status and permitted basic occupant details after allocation; it cannot expose agency-only reconciliation data or controls.

### Automatic allocation and agency exception oversight

```mermaid
sequenceDiagram
  participant Payment as Verified payment outcome
  participant DB as Supabase/Postgres
  participant Worker as Allocation retry worker
  actor Agency as De Crown Agency admin
  participant Console as Exception console
  actor Student
  participant Account as Student account

  Payment->>DB: Persist verified success and allocate the held room
  DB->>DB: Lock exact room; validate slot; insert allocation and set allocated
  DB-->>Account: Student reads confirmed exact room
  alt Transient allocation error
    DB->>DB: Persist paid_awaiting_allocation and durable retry task
    Worker->>DB: Retry same booking and exact room idempotently
    alt Retry succeeds
      DB->>DB: Insert allocation; set allocated; append audit event
      DB-->>Account: Show exact allocated room
    else Persistent invariant/data conflict
      Worker->>DB: Mark reconciliation_required; retain commitment
      DB-->>Console: Raise authorized agency exception
      Agency->>Console: Review evidence and contact student if remedy required
      Note over Agency,DB: No arbitrary room substitution; follow approved remedy policy
    end
  end
```

`room_allocations.booking_id` remains unique. The target allocation additionally requires the room ID to equal the reservation's selected `property_room_id`. For shared occupancy, multiple distinct bookings may point to that same room only when the transactionally counted occupancy remains within the limit.

## 7. Decision register

“Confirmed rule” records existing approval. “Unresolved” identifies missing policy detail, implementation, evidence, or explicit owner decision. This register does not invent a resolution.

| Topic | Confirmed direction | Unresolved decision or implementation gap | Status / gate |
|---|---|---|---|
| Applicable annual fees | Include annual rent and all listed property fees applicable to the accommodation; any inspection fee is separate. | `property_fees` does not adequately define frequency/applicability. Define how “applicable” is determined and how exceptions are approved. Do not interpret `required=false` as automatically excluded. | Founder approval required for fee applicability semantics before calculating obligations. |
| Price snapshots | Preserve approved rent and applicable fee lines used for the booking; later changes must not silently alter that booking. | The booking migration has no price snapshot/obligation. Decide the exact historical price source, line-item snapshot, tax/rounding treatment if relevant, and when snapshotting occurs. | Product rule confirmed; schema and financial review required before payment work. |
| Room availability | Physical room inventory and session-overlapping one-student holds/allocations are authoritative; aggregate counts never prove an individual room is available. | Public listing and legacy payment still use `room_types.available_count`; checked-in `property_rooms` has no per-room maximum occupancy or arrangement. Verify real inventory; add a safe session-specific read model; reconcile without synthetic backfill. | Live catalog/inventory reconciliation and staging contract required; no migration is assumed deployed. |
| Room features and occupancy | Features are separate from private/shared arrangement. Every room has positive maximum occupancy; private permits one student and shared permits up to the maximum. | Checked-in inventory has only room code, room type, and operational status. Define the approved feature catalogue and verify room attributes/max occupancy before availability is shown. | Product distinction confirmed; exact feature taxonomy and inventory verification procedure remain open. |
| One booking per student/session | At most one confirmed accommodation per student per academic session; multiple active options may exist. | The existing booking RPC does not visibly enforce this invariant. Define how competing holds/applications are made non-confirmable and enforce the invariant transactionally across concurrent successes. | Business invariant confirmed; technical enforcement and competing-state behavior remain to implement. Founder clarification only if changing the approved invariant. |
| Payment uncertainty and reconciliation | Keep the exact room/slot while payment is pending or uncertain. Verified success automatically allocates the exact selection; allocation failure is persisted and retried. | Retry/abandonment thresholds, webhook timeout/escalation, duplicate successful charges, late success, manual evidence, and exceptional paid-but-unhonourable remedy remain unresolved. No policy permits silent substitution. | F-08/F-09 and operational/legal review block payment implementation; allocation recovery must be designed and tested. |
| Legacy payment records | Preserve legacy inspection-linked records and keep them distinct from new session booking payments until reconciliation. | Actual legacy schema, RLS/grants, ledger, current references, provider payout setup, in-flight attempts, and accounting history require live read-only reconciliation. No automatic linking or migration is approved. | Must reconcile schema and financial records before any coexistence, linking, retirement, or migration. |
| Inspection management ownership | Inspection is optional, separate, and creates no reservation or payment obligation. | Existing DB policies allow provider status updates while the provider action says De Crown coordinates; no agency inspection UI was found. Decide whether De Crown Agency or property providers confirm/decline/complete requests and what “scheduled/completed” records mean. | Founder approval required to settle operational ownership and align policy, UI, and actions. |
| Session and room authority | De Crown Agency configures sessions, verifies/registers real rooms and controls operational availability. System allocates the exact held room after verified payment; agency oversees exceptions. | Confirm operational room verification checklist, authorized agency identities, maintenance/unavailability windows, and reconciliation workflow for exceptional inventory conflicts. | Authority confirmed; detailed operating procedure and authorization audit are required. |
| Settlement and refunds | One full annual/session payment; server-side verification; no installments. | Merchant of record, settlement/splits/commission, cancellation/refund windows, chargebacks/reversals, custody, and recovery are deferred. | F-08/F-09 are explicit financial implementation gates; no financial movement or policy promise before approval. |

### Founder approvals to obtain before the affected work

1. Define applicable fee semantics and approve the snapshot/amount rule.
2. Decide who operationally manages inspection status and scheduling.
3. Resolve F-08 settlement/merchant/commission treatment and F-09 cancellation/refund policy, including uncertain and duplicate payment outcomes.
4. Approve an exceptional paid-but-unhonourable booking remedy before any production payment launch; the system must not silently offer another room.
5. Confirm the room-feature catalogue and operational checklist for registering a room as bookable.
6. Separately approve any live schema migration or production rollout after reconciliation and staging evidence.

The one-confirmed-booking-per-session invariant is already approved; it needs reliable enforcement and defined competing-state transitions rather than a new product decision.

## 8. Implementation roadmap

Phases are sequenced by risk. The journey-continuity slice can proceed independently of schema and financial decisions. Database changes require a separate approved live-schema reconciliation and staging plan. Payment work remains blocked by F-08/F-09.

### Phase 0 — Read-only schema and decision reconciliation

- **Objective:** Establish verified live schema, migration ledger, data and financial baseline before any database implementation.
- **Existing files/functions:** [database reconciliation plan](../tenant-portal-architecture/08-database-reconciliation.md), [booking migration](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql), [inventory migration](../../supabase/migrations/202611300002_admin_inventory_management.sql), [generated database types](../../src/types/database.ts), [legacy payment access](../../src/lib/data/accommodation-payments.ts).
- **Missing functionality:** Verified migration deployment status; actual legacy payment and provider payout DDL/policies; fee-applicability decision; availability reconciliation plan; one-confirmed-booking enforcement design.
- **Dependencies:** Read-only access to the authorized database catalog and migration ledger; no production writes.
- **Security considerations:** Minimize exposed data; verify effective RLS, grants, function privileges and service-role boundaries; do not copy credentials, payment payloads, or personal records into the document.
- **Acceptance criteria:** Every relevant table/function/policy is classified as deployed/matching, divergent, unapplied, partially applied, or unverifiable; legacy records are preserved; founder decisions and gates are recorded.
- **Tests/evidence required:** Catalog/ledger comparison, policy/grant review, migration diff, non-sensitive count/relationship checks, and staging backup/restore evidence before DDL planning.

### Phase 1 — Student journey continuity (completed)

- **Objective:** Make optional inspection and direct booking converge on the same review-only page while retaining the selected property and room type.
- **Existing files/functions:** [PropertyDetailsContent](../../src/components/property/PropertyDetailsContent.tsx), [InspectionRequestForm](../../src/components/property/InspectionRequestForm.tsx), [requestInspection](../../src/app/properties/inspection-actions.ts), [BookingExperienceContent](../../src/components/booking/BookingExperienceContent.tsx).
- **Implemented:** Inspection success CTA to continue booking with the submitted room type; direct-book/skip-inspection path; property/room-type context preserved through login, review, and return navigation.
- **Dependencies:** None from payment or database schema. Existing inspection request behavior is retained and `/book` remains review-only.
- **Security considerations:** Do not trust hidden IDs as authorization. The existing server action must continue validating the authenticated student and property/room relationship. Do not add a reservation or payment mutation.
- **Implemented outcome:** Inspection success and skip-inspection paths link to the same `/book` review; property and room-type IDs survive navigation; booking remains review-only and creates no hold or payment.
- **Tests required for future changes:** Preserve public browse, authenticated inspection behavior, property/room context, login/back-navigation continuity, invalid-ID handling, and absence of booking/payment mutations.

This navigation-only phase is present in commit `f7ab6ffdff2455581397f92d88305c6de207506b`. It remains room-type based and does not implement the newly confirmed physical-room reservation or payment lifecycle. That mismatch is the purpose of Phase 2 onward, not a defect in the completed UI-only scope.

### Phase 2 — Physical-room inventory and availability contract

- **Objective:** Reconcile actual deployed state, then evolve existing inventory/booking records to identify a real room, its features, private/shared arrangement, maximum occupancy, and session-specific availability.
- **Existing files/functions:** [booking migration](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql), [inventory migration](../../supabase/migrations/202611300002_admin_inventory_management.sql), [database types](../../src/types/database.ts), [public property data](../../src/lib/data/public-properties.ts), [admin inventory data/actions](../../src/lib/data/admin-inventory.ts).
- **Missing functionality:** Per-room maximum occupancy and arrangement; room-feature data; exact-room reservation reference; safe public session-specific availability read; capacity-aware shared occupancy; RLS/type updates; maintenance/unavailability windows if needed.
- **Dependencies:** Phase 0 catalog and ledger reconciliation, verified real inventory, staging fixtures, and separate migration approval. Never infer deployment from checked-in SQL.
- **Security considerations:** Keep raw inventory/private booking rows protected; expose only safe room display fields through a narrow read path. Verify guest/student/admin RLS and function grants; service-role reads must remain server-only.
- **Acceptance criteria:** Real rooms are individually verified; features and occupancy mode are distinct; every room has positive maximum occupancy; no room list derives from `room_types.available_count`; the read model checks session dates, room status, holds and allocations.
- **Tests required:** Inventory/session/property cross-reference constraints; public read data minimization; RLS/grant tests; private versus shared occupancy fixtures; unavailable/maintenance rooms; overlapping and non-overlapping session cases; migration upgrade/replay on staging.

### Phase 3 — Exact-room reservation and five-minute hold

- **Objective:** Adapt and reuse `room_reservations` so one student atomically holds the selected room or one shared occupancy slot for a specific session.
- **Existing files/functions:** `create_tenant_booking`, `cancel_tenant_booking`, `expire_tenant_booking_holds`, transition/event triggers in [the booking migration](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql); [booking review UI](../../src/components/booking/BookingExperienceContent.tsx).
- **Missing functionality:** `property_room_id` and one-unit booking identity; idempotency key; room-row serialization; active overlapping hold/allocation count; one confirmed accommodation per student/session; automatic expiry scheduling; approved price and fee-line snapshot.
- **Dependencies:** Phases 0 and 2, staging data, approved additive migration/design, and a working path through payment before any user-visible live hold.
- **Security considerations:** Derive student from Auth and institution from property; validate session ownership/open state and exact room/property relationship in the database; URL IDs are selectors only; serialize room/slot and student/session invariants; do not let clients change hold status/deadline.
- **Acceptance criteria:** The RPC locks the physical-room row, expires eligible stale holds, rechecks capacity, and creates exactly one exact-room `held` reservation. Private rooms admit one overlapping booking; shared rooms admit up to `max_occupancy`. A repeated key returns the original hold. Pending/uncertain payment retains the slot.
- **Tests required:** Concurrent same-room private claims; concurrent final shared-slot claims; same-student/session confirmation race; date overlap boundaries; expired-hold boundary; inventory status/capacity change while held; duplicate idempotency key; student-only access.

### Phase 4 — Verified payment and automatic exact-room allocation (financial gate)

- **Objective:** After F-08/F-09 approval, verify payment idempotently and allocate the exact held room automatically in the same transaction.
- **Existing files/functions:** `start_tenant_booking_payment`, `record_tenant_booking_payment_outcome`, `resolve_tenant_booking_reconciliation`, `allocate_tenant_booking_room`, and payment-event/state tables in [the booking migration](../../supabase/migrations/202611300001_add_tenant_booking_foundation.sql); current legacy Paystack path is separate.
- **Missing functionality:** Booking-specific provider verifier/webhook, durable event inbox, atomic verified-success/exact-room allocation, allocation retry/outbox, no-routine-agency allocation, exception monitoring, and approved amount/fee snapshot.
- **Dependencies:** Phases 0–3; F-08/F-09 founder/legal/financial approval; staging provider contract tests. No production payment test.
- **Security considerations:** Browser success is never proof; authorize ownership before mutation; server derives amount/currency/reference from immutable snapshot; verify provider server-to-server; idempotency at reference/event/booking/allocation; retain exact slot while uncertain; never silently substitute.
- **Acceptance criteria:** Normal success records the payment and exact allocation atomically and makes the stay active only when the allocation exists. If allocation fails transiently, persist success plus retry task and `paid_awaiting_allocation`; retry the same room automatically. Escalate persistent conflicts without presenting successful accommodation or changing rooms.
- **Tests required:** Provider verification and webhook replay; repeated verification; amount/currency/reference mismatch; success/failure/uncertain/late results; same-session double success; atomic rollback and durable retry; shared capacity limit; allocation failure and recovery; no duplicate allocation; no client-supplied amount or payment status.

### Phase 5 — Agency oversight and exception recovery

- **Objective:** Provide agency visibility into sessions, room inventory, holds, reconciliation, and automatic allocation exceptions without making routine allocation a manual task.
- **Existing files/functions:** [admin inventory UI](../../src/components/admin/AdminInventoryContent.tsx), [admin inventory actions](../../src/app/admin/inventory/actions.ts), `getAdminInventory`, and the reused booking/state/allocation tables.
- **Missing functionality:** Inventory feature/arrangement/capacity editing; exact-slot operations queue; failed retry alerting; authorized exception/reconciliation views; non-substitution remedy workflow after founder approval.
- **Dependencies:** Phases 0–4. Any exceptional room change requires an explicit approved policy and student agreement.
- **Security considerations:** Require trusted agency-admin identity, never provider role alone; restrict booking/payment evidence; audit all interventions; landlords have oversight only and no inventory/payment/allocation controls.
- **Acceptance criteria:** Agency can monitor automatic holds and allocation outcomes; routine success needs no staff action; persistent exceptions are visible and auditable; no operation silently changes the selected room.
- **Tests required:** Admin versus landlord/student authorization; exact-room mismatch; conflicting status/capacity; exception transition audit; no broad service-role exposure; tenant read scope.

### Phase 6 — Student account and history integration

- **Objective:** Present inspection, booking, payment and allocation as separate, accurate histories.
- **Existing files/functions:** [StudentAccountContent](../../src/components/account/StudentAccountContent.tsx), [student dashboard data](../../src/lib/data/student-dashboard.ts), [account page](../../src/app/account/page.tsx), existing booking and attempt tables.
- **Missing functionality:** Own booking list/status; session, selected room, arrangement and hold state; payment receipt after verified outcome; allocated physical room; distinguish `paid_awaiting_allocation` as pending recovery; visible errors instead of empty-on-error payment history.
- **Dependencies:** Phase 2 data contract; Phase 4 for verified payment/allocation; Phase 5 for exception state and escalation. Inspection history remains usable independently.
- **Security considerations:** Query only the authenticated student’s records; keep payment references and gateway details scoped; do not expose another student’s existence; report data failures explicitly.
- **Acceptance criteria:** Inspection status never implies reservation; booking and payment states are read from server data; student sees successful accommodation only when the exact allocation exists; history distinguishes old legacy records from new session bookings.
- **Tests required:** Own/other-student access; empty and unavailable data states; each booking/payment/allocation status; legacy record display without linking or rewriting it.

### Phase 7 — Legacy coexistence and retirement decision

- **Objective:** Preserve and reconcile legacy inspection-linked payments while keeping them separate from the new booking model.
- **Existing files/functions:** [legacy payment action](../../src/app/payments/actions.ts), [legacy payment data](../../src/lib/data/accommodation-payments.ts), [legacy verification](../../src/lib/payments/verification.ts), [legacy callback](../../src/components/payments/PaymentVerifyContent.tsx), and [webhook](../../src/app/api/payments/paystack/webhook/route.ts).
- **Missing functionality:** Verified live schema/policy map, outstanding-attempt reconciliation, corrected authorization/inventory semantics, approved coexistence/retirement plan, and account UX that clearly labels legacy records.
- **Dependencies:** Phase 0 reconciliation and founder approval. Do not connect this path to `room_reservations` as an expedient.
- **Security considerations:** Preserve all references and states; fix ownership-before-mutation ordering before any continued reliance; avoid non-atomic availability mutations; do not silently fail history reads; no destructive migration or automatic record rewrite.
- **Acceptance criteria:** Legacy records remain intact and distinguishable; no new booking depends on inspection; no legacy payment is treated as a tenant-booking payment without an approved and verified migration plan.
- **Tests required:** Read-only schema reconciliation; record-count/reference integrity checks; owner-scope tests; idempotent verification tests; rollback and data-preservation tests in staging.

### Dependency overview

```text
Phase 0: read-only schema/decision reconciliation
  └─> Phase 2: room inventory/availability contract
        └─> Phase 3: exact-room reservation and hold
              └─> Phase 4: verified payment + automatic exact-room allocation
                    ├─> Phase 5: agency exception oversight
                    └─> Phase 6: student booking/history

Phase 1: journey continuity (completed; UI remains room-type based)
Phase 0 + founder/financial approval ─> Phase 7: legacy coexistence/retirement
```

## 9. Recommended first implementation task

The journey-continuity work in Phase 1 is already present in commit `f7ab6ffdff2455581397f92d88305c6de207506b`. Do not begin physical-room UI implementation yet. The safe next phase is **Phase 0: read-only schema and inventory reconciliation**, followed by Phase 2 on a separately approved staging environment:

> Verify which checked-in migrations, tables, RPCs, constraints, indexes, policies and generated types actually exist in the authorized target environment. Reconcile agency-verified physical inventory and determine whether each room has a valid max occupancy, private/shared arrangement and required features. Do not query or modify production under this documentation task.

The existing UI displays aggregate room-type availability and the review-only `/book` route does not call booking RPCs. The checked-in `property_rooms` model lacks room-level capacity, arrangement, feature, and selected-room reservation fields, so no accurate physical-room selector can be built from current public data. Do not infer individual rooms from `room_types.available_count`.

After reconciliation, the first implementation should be an additive, staging-tested physical inventory/availability contract. Only then should the exact-room reservation UI and transactional hold be connected. Do not modify Paystack, payment verification, migrations, production resources, or application code until separately approved.
