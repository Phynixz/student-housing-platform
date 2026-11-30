# 10. Architecture Decisions and Open Questions

**Authority:** [De Crown Founder Decisions & Architecture Specification](../DE_CROWN_FOUNDER_DECISIONS_ARCHITECTURE_SPEC.md) records the original approved direction. For this branch, the subsequent explicit user approval below controls wherever it differs. “Confirmed” means approved business direction, not that it is deployed. “Provisional,” “deferred,” and “open” are not implementation requirements.

## Approved implementation amendment (2026-11-30)

For the tenant booking foundation on `feature/tenant-booking-payment`, the user explicitly approved a booking lifecycle that supersedes the earlier target proposal to reserve and automatically confirm a specific physical room. Students select a property and room type; the system atomically holds one unit of room-type capacity, then a verified payment moves the booking to `paid_awaiting_allocation`. Agency personnel alone subsequently assign the physical room. Initial holds expire after five minutes only before payment starts; pending or uncertain payments retain capacity. No existing Paystack behavior or legacy payment table is changed by this foundation. See [01 — Database Architecture](./01-database-architecture.md) for the implementation details.

## Confirmed decisions

| ID | Decision |
|---|---|
| F-01 | An accommodation payment covers one academic session. De Crown Agency configures explicit start/end dates separately for each university. |
| F-02 | The full session accommodation obligation includes annual room rent and all listed property fees applicable to the property/accommodation. Any future inspection fee is separate. Review existing fee semantics before implementation; do not silently exclude applicable listed fees. |
| F-03 | One full payment per session; no monthly rent, monthly recurring payment, or instalments. A retry after conclusive failure is not an instalment. |
| F-04/F-05 | **Superseded for this branch by the implementation amendment above:** atomically hold one unit of room-type capacity, not a selected physical room. Allow five minutes to initiate payment; if not initiated, expire the hold. Once initiated, retain capacity through processing/uncertainty and reconcile before release. |
| F-06 | MVP agency access: platform owner full control and trusted agency administrators with broad operations permissions. Add granular membership/capability/property scope later; existing provider does not mean agency staff. |
| F-07 | Landlords receive property-level oversight: room/occupancy counts, occupancy %, revenue/payments, outstanding settlements, maintenance expenditure/reports, verification updates, maintenance progress, announcements/reports, and basic occupant name/room/start/end/status. They do not get private docs, credentials, internal agency discussion, payment controls, inventory/availability controls, allocation, or maintenance coordination. |
| F-10 | Progressive information/document collection; minimum account fields are name/email/phone/password; booking needs university and basic accommodation data; additional documents only after booking or when operationally necessary. Tenants access own docs, owner/authorized staff access only as necessary, landlords cannot access them, and all document access is logged. Expiry-dated additional files/documents have a minimum two-year retention after programme completion; hybrid category-specific retention may be longer. |
| F-11 | Multiple active applications for different options are allowed; at most one confirmed accommodation per tenant per academic session. Competing applications become non-confirmable/closed through a defined transition. |
| F-12 | Inspection is optional and separate; not required for applying, booking, or paying; does not reserve inventory or create an obligation. Fee separate from accommodation payment. |
| F-13 | Individual physical rooms—not separately bookable bedspaces—are agency-managed inventory. The approved booking amendment holds room-type capacity first and assigns a physical room only after payment; landlords cannot manage availability or allocation. No group bookings, co-applicants, invitations, or split payments in MVP. |
| F-14 | Tenant in-platform support requests are required; agency receives, assigns, responds, tracks, resolves, and notifies. Phone/WhatsApp/email remain additional channels. |
| A-01 | **Superseded for this branch by the implementation amendment above:** successful server-side payment verification moves the booking to `paid_awaiting_allocation`; an authorized agency administrator then assigns a physical room and the booking becomes `allocated`. Payment verification does not auto-assign a room. |
| A-02 | Existing tenants receive next-session renewal opportunity for the same room or may select another property. At most one confirmation per session; a next-session transfer does not end the current accommodation early. |
| A-03 | Non-renewal reminders and a configurable grace period protect the room after session end. Grace period does not create paid entitlement or silently extend the paid session; at expiry, room may be released. |
| A-04 | Landlords propose annual rent and applicable fees; De Crown Agency approves/rejects with effective date. Approved pricing is visible; the booking/reservation snapshots approved charges and later price changes do not silently alter it. |
| A-05 | De Crown Agency centrally manages maintenance; tenants report, agency assesses/assigns/co-ordinates/tracks work, landlords monitor progress/expenditure. Spending thresholds and approvals remain open. |
| A-06 | Optional landlord-funded maintenance reserve is not compulsory for MVP and remains separate from accommodation proceeds and De Crown commission. Escrow/legal custody is not finalized. |
| A-07 | Preserve production schema, records, references, states, and storage objects; reconcile live schema/ledger/code/types/policies before additive migrations. |
| A-08 | A comprehensive audit trail of every transaction and activity initiation by tenants, landlords, staff, and integrations is required. Sensitive document access is logged. Detailed event taxonomy, immutable implementation, retention, access, exports, and monitoring are deferred for design. |

## Provisional, not policy

The founder specification records a preferred time-based cancellation direction: a 48-hour initial cooling-off/full-refund period before session start and non-occupancy, followed by a partial-refund direction before session start. The deduction, post-session treatment, processing timelines, exceptions, and funding/recovery remain unsettled. These examples are **not a tenant policy** and must not be encoded, exposed in UI, or used to move money.

“Automatic activation after payment” is confirmed for a valid active reservation; exceptional inability to honor a confirmed booking still needs a remedy. It does not resolve F-09.

## Deferred decisions

| Topic | Deferred items / implementation boundary |
|---|---|
| F-08 settlement | Merchant of record, Paystack split support, commission calculation, landlord settlement timing, reserves/holdbacks, refunds after settlement, chargebacks/reversals, negative recovery, regulatory permission, and legal/financial treatment. Do not implement final financial flow until reviewed. |
| F-09 cancellation/refunds | Final windows/amounts, post-session cancellation, process timelines, exceptions, replacement occupancy, landlord recovery, refund funding source, and chargebacks/reversals. Provisional examples are not policy. |
| Maintenance reserve | Legal/account structure, custody, funding, approvals, disbursement, reconciliation, and balance return. Do not call it legally valid escrow without professional validation. |
| Audit architecture | Taxonomy, immutable mechanism, actor/subject attribution detail, retention, access, export, and monitoring. The comprehensive audit requirement itself is confirmed. |
| Document governance | Exact category-by-category retention schedule, lawful purposes, notices, deletion/hold process, legal exceptions. The expiry-dated additional-document two-year minimum is confirmed. |
| Inventory exceptions | Exceptional paid-but-unhonourable booking, room withdrawal during a hold, reconciliation escalation and remedy. Normal conflict is prevented by pre-payment reservation. |
| Renewal details | Reminder cadence, renewal deadline, grace duration/configuration and exact room-protection/release procedure. |
| Mid-session transfer | Eligibility, approval, adjustment/proration, old-room release and new-room confirmation. |
| Fee semantics | Existing fee classification/applicability and identification of future inspection fees, consistent with confirmed inclusion of all listed applicable fees. |
| Staff authorization | Future granular roles, capability/property scope, separation of finance duties. MVP platform owner/trusted-admin direction is confirmed. |
| Support operations | Categories, SLA/escalation, attachments/privacy, external-channel case recording. Core in-platform tenant support is confirmed. |
| Legal review | Nigerian consumer/tenancy/data-protection/payment obligations, merchant/custody and operating contracts. |

Financial recordkeeping must ultimately distinguish accommodation payments/landlord settlements, De Crown commission, optional maintenance-reserve funds, and refund liabilities/refund transactions. This separation principle is confirmed; it does not decide settlement, custody, or refund flows.

## Open questions requiring founder clarification

1. Is any eligibility/application review required before a tenant may reserve a room and initiate payment? Routine post-payment manual agency approval is explicitly not required.
2. What precise application states, withdrawal rules, and automatic closure timing apply when a booking is confirmed and the tenant has competing active applications?
3. What booking eligibility, room description, and application fields are required at booking beyond university/session and basic accommodation information?
4. Which document categories are actually necessary and at what post-booking/operational trigger? How is “programme completion” determined for the confirmed two-year minimum?
5. Who verifies initial physical-room inventory and what data is required for a room to be bookable? Agency controls it; exact operational checklist is open.
6. What is the standard retry policy after a conclusive payment failure and when is abandonment conclusive? Must not conflict with F-08/F-09.
7. What categories/statuses, response expectations, and external-channel case capture are needed for support?
8. What routine, major-work, and emergency maintenance spending limits require landlord financial authorization?
9. What reports, aggregation, and update frequency constitute landlord “outstanding settlements” and financial oversight, without implying a settlement method?
10. Which agency admin can access which documents/cases, and how should exceptional accesses be approved?

## Decisions and deployment boundary

The architecture recommendations in documents 1–9 are target proposals constrained by confirmed decisions above. Do not convert deferred/open/provisional items into implemented requirements. The founder spec is planning authority only; no code, database, Storage, migration, commit, push, or deployment action is authorized without separate approval.
