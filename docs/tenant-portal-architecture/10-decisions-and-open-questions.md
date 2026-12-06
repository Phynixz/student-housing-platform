# 10. Architecture Decisions and Open Questions

**Authority:** [De Crown Founder Decisions & Architecture Specification](../DE_CROWN_FOUNDER_DECISIONS_ARCHITECTURE_SPEC.md) records the original approved direction. Subsequent explicit founder approval controls wherever it differs. “Confirmed” means approved business direction, not deployment. Engineering mechanisms in this document and [01 — Database Architecture](./01-database-architecture.md) are settled design choices, not founder-policy questions.

## Latest founder confirmation (2026-11-30)

The founder has reaffirmed the original F-04 physical-room commitment and clarified automatic allocation. This later confirmation supersedes the earlier same-day branch implementation amendment recorded in Git history, which proposed room-type capacity holds followed by manual agency allocation. The earlier amendment is historical and is no longer the target architecture.

- Students select an actual physical room and an academic session; the property's institution is authoritative and is not selected again.
- The database holds the exact room or one shared-occupancy slot before payment. The five-minute window applies only to payment initiation.
- Independently verified successful payment automatically allocates the exact selected room/slot and activates the accommodation. No routine manual agency allocation or silent room substitution.
- Room features (for example self-contained, furnished, private bathroom) are distinct from `private`/`shared` occupancy arrangement. Every room has a positive maximum occupancy; private occupancy allows one student, shared occupancy allows one student per slot up to that maximum.
- Pending/uncertain payment retains the hold. A paid-but-unallocated state is an exception-recovery state, not successful accommodation; retries target the same room and agency operations receives an escalation.
- Academic sessions at the same institution cannot overlap; session end dates are exclusive. Room occupancy remains independently date-aware.
- The agency controls and verifies physical inventory. Aggregate room counts must never be converted into invented rooms or capacity.
- The founder specification and [01 — Database Architecture](./01-database-architecture.md) record the controlling target. This is a product decision, not a deployment claim.

## Confirmed decisions

| ID | Decision |
|---|---|
| F-01 | An accommodation payment covers one academic session. De Crown Agency configures explicit start/end dates separately for each university. |
| F-02 | The full session accommodation obligation includes annual room rent and all listed property fees applicable to the property/accommodation. Any future inspection fee is separate. Review existing fee semantics before implementation; do not silently exclude applicable listed fees. |
| F-03 | One full payment per session; no monthly rent, monthly recurring payment, or instalments. A retry after conclusive failure is not an instalment. |
| F-04/F-05 | Atomically hold the selected physical room or shared occupancy slot before checkout. Allow five minutes to initiate payment; if not initiated, expire the hold. Once initiated, retain the exact selection through processing/uncertainty and reconcile before release. Verified success automatically allocates the held selection. |
| F-06 | MVP agency access: platform owner full control and trusted agency administrators with broad operations permissions. Add granular membership/capability/property scope later; existing provider does not mean agency staff. |
| F-07 | Landlords receive property-level oversight: room/occupancy counts, occupancy %, revenue/payments, outstanding settlements, maintenance expenditure/reports, verification updates, maintenance progress, announcements/reports, and basic occupant name/room/start/end/status. They do not get private docs, credentials, internal agency discussion, payment controls, inventory/availability controls, allocation, or maintenance coordination. |
| F-10 | Progressive information/document collection; minimum account fields are name/email/phone/password; booking needs university and basic accommodation data; additional documents only after booking or when operationally necessary. Tenants access own docs, owner/authorized staff access only as necessary, landlords cannot access them, and all document access is logged. Expiry-dated additional files/documents have a minimum two-year retention after programme completion; hybrid category-specific retention may be longer. |
| F-11 | Multiple active applications for different options are allowed; at most one confirmed accommodation per tenant per academic session. Competing applications become non-confirmable/closed through a defined transition. |
| F-12 | Inspection is optional and separate; not required for applying, booking, or paying; does not reserve inventory or create an obligation. Fee separate from accommodation payment. |
| F-13 | Individual physical rooms—not separately bookable bedspaces—are agency-managed inventory. Each room has separate features, a private/shared occupancy arrangement, and a positive maximum occupancy. Shared rooms may hold multiple one-student bookings up to capacity; private rooms allow one student. Landlords cannot manage availability or allocation. No group bookings, co-applicants, invitations, or split payments in MVP. |
| F-14 | Tenant in-platform support requests are required; agency receives, assigns, responds, tracks, resolves, and notifies. Phone/WhatsApp/email remain additional channels. |
| F-15 | A booking consumes one unit of verified room occupancy. Internal occupancy tokens represent those units but are not separately marketed or student-selectable. Tokens bind reservations and allocations to the exact selected room. Same-institution academic sessions cannot overlap; session end dates are exclusive; room-level availability compares actual half-open date ranges. |
| A-01 | Successful independent server-side verification automatically allocates the exact room/token held by the reservation and activates the accommodation. `paid_awaiting_allocation` is reserved for automatic recovery when an allocation transaction cannot complete; it is not a successful student outcome. |
| A-02 | Existing tenants receive next-session renewal opportunity for the same room or may select another property. At most one confirmation per session; a next-session transfer does not end the current accommodation early. |
| A-03 | Non-renewal reminders and a configurable grace period protect the room after session end. Grace period does not create paid entitlement or silently extend the paid session; at expiry, room may be released. |
| A-04 | Landlords propose annual rent and applicable fees; De Crown Agency approves/rejects with effective date. Approved pricing is visible; the booking/reservation snapshots approved charges and later price changes do not silently alter it. |
| A-05 | De Crown Agency centrally manages maintenance; tenants report, agency assesses/assigns/co-ordinates/tracks work, landlords monitor progress/expenditure. Spending thresholds and approvals remain open. |
| A-06 | Optional landlord-funded maintenance reserve is not compulsory for MVP and remains separate from accommodation proceeds and De Crown commission. Escrow/legal custody is not finalized. |
| A-07 | Preserve production schema, records, references, states, and storage objects; reconcile live schema/ledger/code/types/policies before additive migrations. |
| A-08 | A comprehensive audit trail of every transaction and activity initiation by tenants, landlords, staff, and integrations is required. Sensitive document access is logged. Detailed event taxonomy, immutable implementation, retention, access, exports, and monitoring are deferred for design. |

## Provisional examples (not policy)

The founder specification mentions a 48-hour initial cooling-off/full-refund direction before session start and non-occupancy, followed by a partial-refund direction before session start. The deduction, post-session treatment, processing timelines, exceptions, and funding remain unsettled. These examples must not be encoded, exposed in UI, or used to move money. The precise approval needed is captured under F-09 below.

Automatic activation after verified payment is confirmed for a valid active reservation. It does not authorize room substitution or settle the remedy if the exact room cannot be honored; see the explicit decision below.

## Other deferred feature policies

These are not engineering alternatives for the booking transaction. Record each before implementing its named feature:

| Topic | Remaining product/legal detail |
|---|---|
| Maintenance reserve | Legal/account structure, custody, funding, approvals, disbursement, reconciliation, and balance return. Do not call it escrow without professional validation. |
| Audit architecture | Event taxonomy, immutable mechanism, actor/subject attribution detail, retention, access, export, and monitoring; the comprehensive audit requirement is confirmed. |
| Document governance | Category retention, lawful purposes, notices, deletion/hold process, and legal exceptions; the expiry-dated additional-document two-year minimum is confirmed. |
| Renewal details | Reminder cadence, renewal deadline, grace duration/configuration, and exact room-protection/release procedure. |
| Mid-session transfer | Eligibility, approval, adjustment/proration, old-room release, and new-room confirmation. |
| Fee semantics | Existing fee classification/applicability and identification of future inspection fees, consistent with inclusion of all listed applicable fees. |
| Staff authorization | Future granular roles, capability/property scope, and finance-duty separation; MVP platform owner/trusted-admin direction is confirmed. |
| Support operations | Categories, SLA/escalation, attachments/privacy, and external-channel case recording; core in-platform support is confirmed. |
| Legal review | Nigerian consumer/tenancy/data-protection obligations and operating contracts; payment and fund-flow legal review is separately gated in F-08/F-09. |

## Engineering design fixed for implementation planning

These are engineering responsibilities and are not open choices between implementation techniques:

- Create exactly one internal occupancy-token row per verified room capacity unit through audited agency inventory operations. Private rooms may claim token 1 only; shared rooms may claim distinct tokens up to verified capacity.
- Bind each reservation to one exact room and one token using composite foreign keys. Bind each allocation back to the same reservation, room, and token. Never backfill an unproven historical room assignment.
- Serialize competing claims by locking the room and enforcing overlapping half-open token claims in the database. Session changes serialize on the institution row and reject any same-institution date overlap. Database guards—not frontend availability—are authoritative.
- Use one lock order: student/session guard when applicable → room → reservation → obligation → attempt/transaction → inbox/outbox/audit. Provider-event ingestion and outbox leasing commit separately before entering that lock order.
- Require booking idempotency key and stable request fingerprint. Persist a payment intent and initialization outbox before provider calls; use stable provider idempotency/reference and reconcile before retry if initiation is not idempotent.
- Deduplicate authenticated provider events; independently verify transaction ID, amount, currency, merchant/account, booking ownership, and final status. Use monotonic transitions and scheduled provider reconciliation.
- Automatically allocate the exact held room/token on verified success. If allocation fails, persist verified payment plus durable retry, retain the token, and retry only the same room/token. No routine agency post-payment allocation.
- Expire only uninitiated holds after five minutes. Pending, delayed, or uncertain payment retains the token. Capacity/status/arrangement/blockout edits are audited and cannot conflict with active claims.
- Preserve historical rows and provider evidence. No aggregate-to-room fabrication or destructive migration; reconcile live schema and ledger before migration planning.

## Founder decisions required before real payment launch

The options and defaults below are recommendations for approval, not adopted policy. Do not implement financial movement or imply a remedy until approved.

| Decision | Options, trade-offs, and recommended safe default | What remains blocked |
|---|---|---|
| F-08 — settlement model | **Options:** direct agency merchant settlement; platform as merchant with later payout; provider marketplace/split settlement. Direct settlement may simplify custody but limits platform control; platform collection increases regulatory, reconciliation, refund, and chargeback obligations; split capabilities depend on provider/legal terms. **Recommended default:** no real charges until a Nigerian legal/financial review approves the named merchant, account flow, commission, payout timing, reversals, chargebacks, and reconciliation model. Do not assume escrow or split settlement. | All real accommodation payments, settlement, and payout features. |
| F-09 — cancellation/refund policy | **Options:** full/partial refund by defined timing; no refund after a defined point; case-by-case exceptions. These choices shift student, landlord, and platform risk and require funding/timing rules. **Recommended default:** keep real payment disabled until exact windows, amounts, post-session treatment, funding source, processing SLA, exceptions, and chargeback handling are approved. Provisional examples are not policy. | Real payment launch and automated cancellation/refunds. |
| Duplicate successful charges | **Options:** void/refund duplicate; retain as credit toward a later obligation. Refunds require available funds and provider support; credits create liability and reconciliation complexity. **Recommended default:** record each distinct charge, accept at most one against the obligation, never allocate twice or silently apply credit, pause settlement where possible, and send for prompt finance review. No automatic money movement until approved. | Real payment launch unless a remedy, responsible party, and funding route are approved. |
| Permanent inability to honor the exact paid room | **Options:** continue same-room recovery/wait; offer a different room only with explicit student consent and a defined price/contract change; cancel and refund. Substitution without consent violates the confirmed decision; refund liability depends on F-09/F-08. **Recommended default:** never substitute; freeze allocation, retain evidence, pause payout where possible, and provide only a founder-approved remedy. | Real payment launch; normal exact-room booking remains designable and testable. |
| Merchant of record and payout responsibility | **Options:** agency, platform, or provider marketplace arrangement. Contractual responsibility must match actual fund flow; unclear ownership creates consumer, tax, refund, and chargeback exposure. **Recommended default:** identify the contracting merchant and legally accountable refund/chargeback party before enabling charges; name no party in code or UI until approved. | Real payments, settlement, receipt wording, and refund ownership. |
| Emergency inventory exceptions | **Options:** prohibit withdrawal while claims exist; permit exceptional closure with manual remedy and audited override. A hard prohibition protects commitments but may be unsafe in emergencies; override can invalidate a paid promise. **Recommended default:** no override may silently release a committed token or substitute inventory. Freeze and escalate. Founder must approve either a no-override MVP boundary or a governed exception/remedy. | Emergency override remains blocked without a governed remedy; real payment launch requires founder approval of the no-override boundary or exception policy. Ordinary audited inventory controls can proceed. |
| Student-level concurrent accommodation | **Options:** allow only one in-flight booking; allow multiple non-overlapping holds; permit overlapping confirmed stays across institutions vs. reject them. More concurrency improves flexibility but risks duplicate obligations and impossible stays. **Recommended default:** one in-flight confirmation claim per student; reject date-overlapping confirmed stays across institutions, while allowing non-overlapping sessions. Confirm whether multiple pre-payment holds are desired. | Cross-institution overlapping bookings and multiple simultaneous holds; ordinary single-session booking can proceed after financial gates. |

Financial recordkeeping must distinguish accommodation payments/landlord settlements, De Crown commission, optional maintenance-reserve funds, and refund liabilities/refund transactions. This separation principle is confirmed; it does not decide settlement, custody, or refund flows.

## Other product-policy details (feature-specific, not database-engineering blockers)

The following operational details still require approval before their corresponding features, but do not reopen the exact-room transaction design:

- Eligibility/application review before reservation; routine post-payment agency approval is not permitted.
- Application withdrawal, competing-application closure transitions, and booking-stage fields beyond the confirmed minimum.
- Exact room-feature taxonomy and evidence checklist for agency verification; agency ownership and inventory-verification responsibility are already confirmed.
- Document categories/triggers, programme-completion determination, and category-specific retention beyond the confirmed two-year minimum.
- Support categories, service expectations, and external-channel case recording.
- Maintenance spending thresholds, landlord oversight report cadence, and detailed agency document/case authorization.
- Renewal reminders/grace-period details, mid-session transfer policy, and detailed audit taxonomy/retention.

These feature-specific policies must be recorded before implementing the affected behavior, but they do not justify weakening exact-room holds, automatic allocation, or payment verification.

## Decisions and deployment boundary

Documents 1–10 describe a target architecture, not deployed behavior. Historical audit counts and migration notes must be reverified against an authorized read-only live database before DDL. Founder approval is required for the business policies above; separate authorization is required for code, database, Storage, migrations, production, commits, pushes, or deployment.
