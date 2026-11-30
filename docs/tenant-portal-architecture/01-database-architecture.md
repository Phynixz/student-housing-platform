# 1. Database Architecture

**Status:** target architecture; not deployed. The live schema below is the read-only audited baseline, not a claim that checked-in migrations were applied. See [08 — Database Reconciliation](./08-database-reconciliation.md) before proposing DDL.

## Approved booking-foundation amendment (2026-11-30)

For the tenant booking foundation on `feature/tenant-booking-payment`, the subsequently approved lifecycle supersedes earlier target statements that reserve a selected physical room before payment or automatically allocate one after payment:

- The student selects a property, room type, and academic session. A transaction holds one unit of that room type's capacity; it does not select or reserve a physical room.
- The initial hold expires after five minutes if payment has not started. Capacity remains held while payment is pending or uncertain.
- A server-verified payment moves the booking to `paid_awaiting_allocation`. De Crown Agency personnel then assign a matching physical room; payment verification never assigns one automatically.
- The lifecycle is `held → payment_pending → paid_awaiting_allocation → allocated`, with `expired`, `cancelled`, `payment_failed`, and `reconciliation_required` recovery states.
- Capacity is derived only from agency-registered physical inventory. Aggregate room counts must not be used to create synthetic room records.
- Existing Paystack tables and payment behavior remain unchanged until their actual schema is reconciled.

## Principles

- Reuse Supabase Auth and existing `profiles`, `providers`, and property relationships. A tenant is a student account using accommodation services, not a duplicate identity.
- Preserve every live table, record, payment reference/status, and storage object. Add target structures after live-schema reconciliation and approved staging tests.
- Model an academic session explicitly for each university, with agency-configured dates. Prices and obligations are session-specific and immutable once booked.
- Model physical rooms as agency-managed inventory; initially hold one unit of the selected room type's verified capacity. Assign a specific physical room only after payment, through an agency action. Bedspaces and group bookings are not MVP inventory.
- Acquire the room-type capacity hold transactionally before payment. Retain it while payment is pending or uncertain.
- Keep personal documents private and collect them progressively for a defined operational purpose.
- Maintain a comprehensive audit trail of every transaction and activity initiated by tenants, landlords, agency staff, and trusted integrations. Detailed taxonomy, retention, access, and export design remain deferred.
- Accommodation is one full payment per academic session. No monthly rent, monthly recurring billing, or instalments.

## Audited live baseline (16 `public` tables)

| Live table | Purpose and target treatment |
|---|---|
| `profiles` | One-to-one with `auth.users`; retain as profile and current role source (`student`, `provider`, `admin`). |
| `providers` | Landlord/agent identity attached to a profile. Not evidence of agency employment. |
| `universities` | Public institution lookup; retain. |
| `properties` | Property listing, provider/university links, publication and verification; retain. |
| `room_types` | Room category, annual rent, capacity, and aggregate counts. Retain for compatibility; verified `property_rooms` provide room-type capacity. Do not fabricate physical rooms from aggregate counts. |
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
3. **`accommodation_applications`** — tenant, property, requested room type, session, minimal booking-stage information, status, timestamps, and audit references. Allow multiple active applications for different options. Do not require all later operational documents at registration or initial application. A pre-payment eligibility gate is not part of this booking-foundation migration; it does not replace the required post-payment agency room assignment.
4. **`application_documents`** — private object metadata, document category/purpose, owner/application, review state, expiry/programme completion references where applicable, and timestamps. Collect progressively, after booking or when operationally necessary. Landlords cannot access document contents. Log every sensitive document view/download. Additional documents with expiry dates must be retained for at least two years after the tenant completes their academic programme; other category-specific periods and legal holds require the deferred governance schedule.
5. **`property_rooms`** — individual physical rooms linked to a property and room type, stable property-scoped room identifier, agency-controlled operational status, and timestamps. These verified records define capacity; do not fabricate them from aggregate counts or treat room capacity as separately bookable bedspaces.
6. **`room_reservations`** — tenant, selected property and room type, academic session and date snapshot, state, initial `hold_expires_at`, payment-initiation timestamp, and transition audit. The student does not select a physical room. Session intervals use an inclusive start date and exclusive end date. Atomically hold one unit of room-type capacity before checkout; the initial five-minute expiry applies only before payment starts. Pending or uncertain payments retain capacity until conclusive reconciliation.
7. **Agency room allocation** — after server-verified payment moves a reservation to `paid_awaiting_allocation`, an authorized agency administrator assigns a matching physical room. This is a separate audited action and changes the booking to `allocated`; payment verification never assigns a physical room.
8. **`accommodation_stays` (or confirmed-booking record)** — a future tenant/operational record linked to an allocated reservation, with academic session, price snapshot, activation and expected end dates, status, and lifecycle history. Its activation semantics are not implemented by the booking-foundation migration.
9. **`accommodation_payment_obligations`** — one full annual/session amount per allocated reservation/session, due/payment state, currency, due date if configured, and immutable amount snapshot. Line items record approved annual room rent and all applicable listed property fees. Store money as integer minor units consistent with existing `amount_kobo`. No partial instalments or monthly obligations.
10. **Payment-attempt and provider-event history** — preserve the existing `accommodation_payments` table and legacy rows. Reconcile its actual schema before adding any relationship; retain unique references and enforce no more than one successful charge per obligation. Record gateway notifications/events idempotently; keep uncertain attempts attached to the room reservation until reconciled. Detect duplicate successful charges as separate reconciliation/transaction events without erasing the original charge; the automatic refund trigger/funding source is deferred. The booking-foundation migration does not modify legacy payment tables or call Paystack.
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
profiles(student) 1—many applications / room_reservations / accommodation_stays
academic_sessions 1—many applications / room_reservations / stays
room_types + academic_sessions 1—many capacity-holding room_reservations
room_reservations 1—0..1 agency room allocation; one physical room may serve non-overlapping allocated sessions
room_reservations 1—0..1 successful session payment obligation
payment obligation 1—many payment attempts/events
accommodation_stays 1—many maintenance/support/audit/notification events
```

Reservation, agency allocation, obligation, confirmed stay, and payment-attempt history are related but distinct records. A room reservation protects room-type capacity before checkout; verified payment moves it to `paid_awaiting_allocation`; an agency administrator later selects the physical room. Room capacity is never split into bookable bedspaces in the MVP.

## Core integrity and audit requirements

- Session boundaries are explicit, university-specific, and configured by the agency.
- A landlord price proposal cannot affect tenant-visible pricing or an existing booking until agency approval/effective date.
- Reservation acquisition serializes on the selected room type and checks overlapping academic-session dates against verified physical-room capacity. Five-minute expiry applies only before payment initiation; processing or uncertain payments retain capacity until reconciliation.
- A single applicant may have multiple applications, but at most one confirmed room per academic session. Competing applications become non-confirmable/closed through a recorded transition after confirmation; exact automation remains to be specified.
- The full annual/session obligation is charged once; retries reuse the obligation and cannot create instalments or a second successful charge.
- Only a trusted server-side payment verifier can move a booking to `paid_awaiting_allocation`. Agency personnel alone subsequently assign the physical room; payment verification never allocates one automatically.
- Landlords can view approved property-level occupancy and financial oversight, including basic occupant information approved by the founder; they cannot operate inventory, allocate, verify payments, manage maintenance, or view private documents.
- Every significant tenant, landlord, staff, and payment-system action is audit-attributed. Exact event model and retention must be reviewed before implementation.
- Financial records preserve historic attempts and audit history. F-08 settlement and F-09 cancellation/refund behavior remain deferred and must not be encoded as final policy.

## Explicitly out of MVP

Bedspace/group booking, co-applicants, split payments, tenancy-agreement signing/upload, monthly billing, instalments, and final settlement/refund automation. Routine booking is self-service; a mandatory manual pre-payment application approval gate has not been decided.
