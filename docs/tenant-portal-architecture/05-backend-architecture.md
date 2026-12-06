# 5. Backend Architecture

**Status:** target boundaries; not a deployed design or authorization to implement. Exact financial integration and cancellation/refund policy are blocked on the deferred founder decisions F-08 and F-09.

> **Financial implementation gate — BLOCKED:** Do not implement or enable payment initialization, payment verification, provider webhooks, or automatic financial processing (including settlement, capture/confirmation that moves money, refunds, or retries that can create a charge) until **both F-08 and F-09 are resolved and the resulting financial design is separately approved**. The contracts and flow below are planning-only. Server-side verification is a confirmed product safeguard, not authorization to build the financial workflow before this gate.

## System shape

Keep the existing Next.js + Supabase architecture. Use Server Components for reads, Server Actions for same-app mutations, Route Handlers for webhooks/callbacks/downloads, typed data modules under `src/lib/data`, and domain services under `src/lib/services`. PostgreSQL constraints, transactions, RLS/grants, and narrow RPCs enforce shared invariants.

Derive identity from a verified session. User-scoped requests and RLS are the default. Keep any service-role credential server-only and do not use it to bypass a missing authorization design. No secrets in browser bundles, logs, or returned errors.

## Logical API/action contracts

Exact URLs and transports can be adjusted to existing conventions. Every request validates actor, scope, input, and transition on the server.

### Public and tenant booking

The payment endpoints below are illustrative contracts only. Initialization,
verification, receipt issuance tied to successful processing, webhook handling,
and any automatic financial processing remain blocked by the gate above.

| Method / path | Contract |
|---|---|
| `GET /api/properties` / property detail | Public listing and approved prices; no registration required |
| `GET /api/properties/:propertyId/rooms?sessionId=:sessionId` | Public-safe physical-room attributes and advisory remaining slots for a valid session at the property's institution; no student or payment data |
| `GET /api/tenant/dashboard` | Own applications, reservations, sessions, active stay, payments, support and notifications |
| `GET/POST /api/tenant/applications` | Own application list/create; multiple active options allowed; do not require unapproved document set |
| `GET /api/tenant/applications/:id` | Own details/status and authorized document metadata |
| `POST /api/tenant/rooms/:roomId/reservations` | Atomically reserve a specific available physical room for tenant/session; snapshot approved price; return five-minute `initiateBy` |
| `POST /api/tenant/reservations/:id/payments` | Initiate one full payment only for tenant’s valid held reservation; idempotent and uses server-derived amount |
| `GET /api/tenant/reservations/:id` | Own hold/payment/confirmation state from DB/provider reconciliation |
| `GET /api/tenant/payments` | Own verified and historical transaction attempts by academic session |
| `GET /api/tenant/payments/:id/receipt` | Receipt only after server-verified successful payment |
| `POST /api/tenant/documents` or scoped document action | Progressive private document upload/access with purpose, stage, authorization, retention metadata and audit |
| `GET/POST /api/tenant/support` | Own support requests and responses; create categorized request |
| `GET/POST /api/tenant/maintenance` | Post-MVP tenant issue reporting; agency managed |

### Agency operations

| Method / path | Contract |
|---|---|
| `POST /api/agency/sessions` / `PATCH /api/agency/sessions/:id` | Configure per-university session boundaries; audit changes |
| `POST /api/agency/pricing-proposals/:id/decision` | Approve/reject landlord proposal and effective date; preserve history |
| `POST /api/agency/rooms` / `PATCH /api/agency/rooms/:id` | Register/maintain actual room inventory and availability |
| `GET /api/agency/reservations` | Operational view of holds and payment states |
| `POST /api/agency/reservations/:id/reconcile` | Restricted, audited reconciliation for uncertain provider state; does not finalize refund policy |
| `POST /api/agency/reservations/:id/exception` | Exceptional reconciliation/escalation only, with reason and comprehensive audit; must not substitute a room or bypass exact-room allocation |
| `GET/POST /api/agency/support` | Assign, respond to, and resolve authorized support requests |
| `GET/POST /api/agency/maintenance` | Assess, assign, coordinate and track work; spending authorization rules remain open |
| `GET /api/landlord/properties/:id/oversight` | Property-scoped approved inventory, basic occupants, revenue/payment, settlement and maintenance reports; read-only operationally |
| `POST /api/landlord/maintenance/:id/financial-approval` | Only if an approved spending policy requires landlord authorization; records approval/rejection and audit, without granting maintenance coordination |

### Server Action contracts

Narrow actions may include `createApplicationAction`, `reserveRoomAction`, `initiateSessionPaymentAction` (blocked by F-08/F-09), `uploadPurposeSpecificDocumentAction`, `submitSupportRequestAction`, `proposePricingAction`, `reviewPricingAction`, `registerPhysicalRoomAction`, `reconcileReservationAction` (payment reconciliation blocked by F-08/F-09), and `createMaintenanceRequestAction`. Each authenticates, authorizes, validates, calls one domain service, and returns a typed result. IDs are selectors, never proof of authority.

## Reservation, payment, and activation service

**Planning only:** the payment initialization, provider verification, webhook,
and financial-processing steps in this section must not be implemented or
enabled until F-08/F-09 resolution and separate approval. Non-financial room
reservation design does not itself authorize a payment integration.

1. `RoomReservationService` validates tenant/session/room, derives the property's institution, locks the room row, counts active reservations/allocations overlapping session dates, and atomically claims one student slot in the exact room. Effective capacity is one for private occupancy or `max_occupancy` for shared occupancy. It prevents concurrent overbooking, snapshots approved pricing, and sets a five-minute payment-initiation deadline.
2. `ReservationExpiryService` releases only an uninitiated `held` reservation after five minutes. It must not release a reservation once payment is initiated or uncertain. Conclusive failure/abandonment release is explicit and policy-aware; uncertain attempts are reconciled/escalated, not held indefinitely.
3. `PaymentInitializationService` accepts reservation ID, derives the full amount/currency/reference server-side, returns an existing valid attempt on safe retries, and refuses duplicate charges while an attempt is processing/uncertain.
4. `PaymentVerificationService` validates provider signature and server-to-server transaction details, amount, currency, reference and reservation; deduplicates events, locks the obligation/reservation transactionally, and stores the verified result.
5. After successful verification for a valid reservation, `BookingActivationService` atomically allocates the exact room/slot already selected and held, updates booking/allocation/stay state, and makes the receipt available. This routine transition is automatic; no additional agency allocation or approval. A durable, idempotent retry task handles transient allocation failure and targets only the original room; persistent conflict remains an explicit agency exception and cannot be called successful accommodation.

The exact Paystack settlement, commission, merchant-of-record, maintenance reserve, refunds, cancellation, chargebacks, reversals, or recovery operations are not specified here. F-08/F-09 are deferred; do not implement or describe these financial consequences as decided.

## Pricing and application services

- `AcademicSessionService`: agency-configured dates by university; validates session ranges and renewal boundaries.
- `PricingService`: landlord proposal → agency decision/effective date → tenant-visible approved price. Snapshot annual rent and all applicable listed property fees. Do not silently omit a fee; review its data semantics. Inspection fees are separate.
- `ApplicationService`: preserve multiple active options, prevent multiple confirmed bookings per tenant/session, and record application/eligibility changes. Whether manual application review gates room reservation before payment is unresolved; routine manual post-payment review is disallowed.
- `DocumentService`: progressive purpose/stage collection, private bucket, least privilege, secure access, access audit, and retention metadata. Implement minimum two-year post-programme retention for expiry-dated additional documents; exact category schedules/legal holds remain open.
- `SupportService`: categories, assignment, response/messages, status, resolution, notification references, and actor events; external channel cases remain a policy decision.
- `MaintenanceService`: agency-led assignment/progress; landlord view is oversight only. Reserve/expense ledger is separate from accommodation/commission; thresholds remain open.
- `RenewalService`: next-session renewal or alternate room without ending the current session; single confirmed booking per session; configured grace-period handling and reminders.

## Webhook and audit boundary

A provider webhook Route Handler validates its signature from a server secret, accepts allowlisted fields, queries provider transaction state server-side where supported, and records an idempotency key/event. Browser returns only query server status. A payment remains uncertain until a conclusive provider result; a duplicate callback cannot create a second payment or activation.

Detect a duplicate successful charge as a distinct reconciliation/financial event and preserve the original transaction. Do not automatically refund, net, or select a funding source while F-08/F-09 are deferred.

Record a comprehensive audit trail of every transaction and activity initiation by tenants, landlords, staff, and trusted integrations. Include actor, role, action, subject, timestamp, outcome, and correlation/reference; sensitive document access is also logged. Do not store credentials, full documents, or unnecessary personal data in events. Exact taxonomy, immutability mechanism, retention, access, export, and monitoring are deferred architecture work.

## Operational controls

Validate params, payloads, dates, session boundaries, monetary units, file sizes/types, and state transitions. Use safe error codes, pagination, rate limits, correlation IDs, monitoring, and explicit pending/failed states. Do not expose SQL, raw gateway payloads, private keys/paths, or another tenant’s existence.

## Production compatibility

The existing `accommodation_payments` rows are inspection-linked legacy records. Preserve identifiers, references, states, and history. Add session booking behavior only after the actual schema, RLS, ledger, existing payment code, and staging tests are reconciled. No migration or schema change is authorized by this document.
