# 4. Frontend Architecture

**Framework:** existing Next.js App Router, React, TypeScript, and Tailwind. Preserve the current server-first pattern and authentication adapter unless a separate decision authorizes change. This is target design, not deployed behavior.

## Route surfaces

| Surface | Target routes | Access |
|---|---|---|
| Public marketplace | `/`, `/explore`, `/properties/[slug]` | Guest and signed-in; browsing always public |
| Authentication | `/login`, `/signup`, `/auth/*` | Public entry, route using verified profile |
| Tenant portal | `/tenant`, `/tenant/applications`, `/tenant/applications/[id]`, `/tenant/bookings`, `/tenant/accommodation`, `/tenant/payments`, `/tenant/support`, `/tenant/maintenance` | Existing student identity; own-record access |
| Landlord oversight | Existing `/provider/(portal)` routes, evolved for property-level monitoring | Provider role, strictly scoped to owned properties |
| Agency operations | `/agency`, `/agency/sessions`, `/agency/pricing`, `/agency/rooms`, `/agency/bookings`, `/agency/support`, `/agency/maintenance` | Platform owner / trusted agency admins |
| Payment return | Existing `/payments/verify` or an equivalent tenant callback route | Display current server status only; never payment truth |

Keep `/account` compatible until links and behavior are deliberately migrated. Route groups do not appear in URLs. Do not make public property detail or browsing depend on registration.

## Rendering and data flow

- Server Components render initial public and protected data. Verify session, role, and scope before fetching personal data.
- Client Components handle narrow interactions: search filters, selecting a physical room, countdown display, upload progress, form feedback, and accessible status controls.
- The browser may display the five-minute reservation countdown, but server time/state determines expiry. Client time cannot extend a hold or initiate a payment on behalf of the server.
- Payment initiation, reservation acquisition, and room confirmation are not trusted optimistic updates. After an action, refresh from the backend.
- Use Server Actions for same-app forms and Route Handlers for provider webhooks/callbacks, protected document access, and external APIs.
- Every action has typed errors and clear loading, empty, stale, unauthorized, retryable, and validation states. Never show a success-shaped fallback for uncertain payment.
- Never pass service credentials, private document URLs, internal notes, or unrelated tenant data into client props.

## Tenant experience

Public browse shows verified property and approved annual/session pricing without account creation. Show session-specific physical-room availability only when the session is known and validated for the property's institution; the displayed count is advisory, never a guarantee before a database hold.

Registration asks only full name, email, phone, and password. Booking derives the university from the selected property, validates/selects an eligible academic session, and collects only basic accommodation information. Documents such as student ID, matriculation, photo ID, or guardian details are requested only after booking or when operationally necessary, with purpose explained.

The booking UI lets the tenant choose an **individual physical room** and occupancy arrangement. A room's maximum occupancy is not a separately bookable bedspace catalogue: each single-student booking consumes one slot, up to effective capacity one for private occupancy or `max_occupancy` for shared occupancy. On reservation, show the selected room and a clear five-minute deadline to initiate full-session payment. If payment starts, explain that the exact room/slot remains reserved while provider status is reconciled. A return from payment shows verified, failed, or pending state from the server. Show confirmed accommodation only after verified payment and allocation of that exact room; a recovery-pending state is not success.

Payment views show university/session label and exact configured dates, approved annual rent plus all applicable listed property fee lines, one full amount, transaction history, and verified receipt. Do not present instalments, monthly amounts, settlement allocations, provisional refund promises, or final cancellation terms.

The dashboard also supports multiple active applications, single confirmed accommodation per session, next-session renewal/transfer, and reminders/grace-period status as the corresponding policies become available. Tenant support submission and history are MVP functionality; phone/WhatsApp/email remain visible support channels.

## Landlord oversight

Show owned-property status, total/occupied/available rooms, occupancy percentage, property-level accommodation revenue/payment and outstanding-settlement reports, maintenance expenditure/reports, verification updates, maintenance progress, agency announcements/reports, and approved basic occupant details (name, room number, start/end, occupancy status). If an approved spending policy requires landlord financial authorization for major work, expose only that limited approval action; it does not grant maintenance coordination authority.

Do not expose private documents, credentials, internal agency discussions, payment verification controls, room/availability controls, allocation controls, or maintenance coordination controls. Landlords can submit a correction/request but cannot operate inventory.

## Agency operations

Provide interfaces for session-date setup, landlord pricing proposal review/effective dates, room registration/features/occupancy arrangement/capacity/operational availability, exceptional reservation/payment reconciliation, allocation-recovery monitoring, support assignment, and maintenance coordination. Routine successful payment must automatically allocate the exact reserved room and activate the tenant; do not add a routine post-payment allocation or approval screen. Agency staff may not substitute another room through an exception interface. Access/audit is required for sensitive reads and actions.

## Shared design and accessibility

Reuse `src/components/portal` primitives (`PageHeader`, `SectionCard`, `StatCard`, `StatusPill`, `EmptyState`, `DataWarning`) where appropriate. Follow `DESIGN_SYSTEM.md`, `COMPONENT_INVENTORY.md`, keyboard navigation, semantic headings, visible focus, accessible upload labels, and reduced-motion behavior.

Required state coverage: no applications; no available rooms; hold expired; payment not initiated; payment pending/uncertain; conclusive failure; verified payment and active room; session renewal; grace period; support/maintenance loading, empty, error, and resolved states. Never leak whether another tenant’s identifier exists.

## Frontend acceptance checks

- Guest can browse without registering.
- The selected physical room and one occupancy slot are reserved before payment; client countdown cannot determine expiry.
- Payment pending/uncertain retains the exact slot; verified success auto-allocates that room. Shared capacity is never exceeded.
- No tenant/landlord manual allocation or routine post-payment agency approval control.
- Landlord sees founder-approved property oversight/basic occupant fields but cannot perform excluded operational controls.
- No bedspace/group booking, monthly billing, instalments, agreement upload/signing, or unapproved refund promises.

### Current agency workspace

The administrator starts at `/admin`, where listing, support, room capacity and payment exception queues link to their records. The property register shows publication and verification states. The review workspace separates its listing, property update and provider queues. Opening a record brings its evidence and decision actions into one view. Payments show checkout attempts and exact allocations, with the existing provider payout setup on the same page. Operations shows moderated listings and provider decisions alongside its case queues. See the [workspace audit and capability assessment](../SUPER_ADMIN_WORKSPACE.md).
