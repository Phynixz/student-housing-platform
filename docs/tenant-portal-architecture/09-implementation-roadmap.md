# 9. Implementation Roadmap

This is a proposed sequence, not implementation authorization. Confirmed founder decisions and the engineering design in [01 — Database Architecture](./01-database-architecture.md) are the target. Historical production-audit notes are not current deployment evidence; refresh the live schema before DDL. Real payment launch remains blocked by the specific business decisions below.

## Phase 0 — Decision traceability and production reconciliation

- Adopt [the founder specification](../DE_CROWN_FOUNDER_DECISIONS_ARCHITECTURE_SPEC.md) as the authority for product decisions.
- Reconcile live tables, objects, migration ledger, policies/grants, generated types, existing code and legacy payment flow.
- Plan verified backups, restore, production-like staging, inventory and RLS fixtures, and migration rollback.
- Confirm booking eligibility/review requirements, application state behavior, support external-channel recording, audit details, document governance schedule, and legal requirements before implementing the respective features.
- Do not reinterpret provisional refund examples as approved policies.

**Exit:** current schema diff and data preservation baseline verified; founder choices required for upcoming phase recorded; staging/restore process tested; F-08/F-09 explicitly recognized as financial build gates.

## Phase 1 — Guest browse and identity foundation

- Preserve guest property browse and verified approved-price display.
- Reuse existing student/profile identity for tenants; preserve provider and admin identities.
- Add role-scoped tenant, landlord-oversight and agency route shells without changing existing behavior unnecessarily.

**Exit:** public discovery without registration; verified actor/scope checks; no duplicate tenant account/role assumption; baseline integration tests pass.

## Phase 2 — Agency configuration, pricing and physical inventory

- Add per-university academic-session dates configured by De Crown Agency.
- Implement landlord price proposals and agency approval/effective dates; reconcile the fee catalogue so all applicable listed property fees are included.
- Register each real individual room with agency-verified ID, room type, positive maximum occupancy, private/shared arrangement, independent room features, operational status and availability. Create exactly one internal occupancy token per verified capacity unit through audited inventory operations; do not create named/student-selectable beds or fabricate rooms from aggregate counts.
- Build landlord read-only oversight view with founder-approved property-level information and basic occupant information once available; no inventory controls.

**Exit:** approved prices only appear publicly; historical price snapshots can be reproduced; all bookable rooms are individually verified and have a matching token count; room features do not imply occupancy mode; private/shared capacity, audited inventory mutation, institution ownership, non-overlapping session dates, permissions, and audit tests pass.

## Phase 3 — Applications, progressive documents and support

- Allow multiple active applications for different options; preserve one-confirmed-accommodation-per-session invariant.
- Implement minimal registration and booking-stage information; collect later documents only for stated operational purposes.
- Add private document access, document-read audit, configurable retention metadata and confirmed minimum retention rule.
- Implement in-platform tenant support and agency assignment/responses/resolution; keep phone/WhatsApp/email as additional channels.
- Resolve whether any agency eligibility/review decision gates reservation/payment before implementing such a gate.

**Exit:** cross-tenant access denied; private documents inaccessible to landlords and other tenants; access audit works; support is tenant/agency scoped; required-state transition coverage passes.

## Phase 4 — Exact-room reservation and hold lifecycle (pre-financial)

- Adapt the existing reservation foundation to bind one hold to the selected physical room and exactly one internal occupancy token. Composite foreign keys bind room/property/type, room/token, institution/session, and eventual allocation to the original reservation; immutable snapshots prevent room/session/price drift.
- Use a student/session guard (when policy applies) → room → reservation lock order. The hold RPC and database trigger lock the room, recheck session/date/status/blockout and token availability, and insert atomically. Idempotency key reuse requires an identical request fingerprint.
- Keep each token claim date-aware over `[starts_on, ends_on)`. Private rooms allow only token 1; shared rooms allow distinct concurrent bookings up to verified capacity. A database guard—not the frontend—rejects overlapping claims. Same-institution academic sessions may not overlap; room availability still uses date ranges.
- Implement the five-minute payment-initiation deadline as a database-time transition. Expiry locks room then reservation and expires only a still-uninitiated hold. Payment initiation and expiry serialize on the same rows.
- Preserve the exact token after payment intent commit, including provider-pending, timeout, late, or uncertain outcomes. Expiry cannot release it. Conclusive no-charge failure and release are explicit state transitions; retries create distinct attempts on the same obligation/room/token and never reset the original deadline.
- Audit all inventory changes; reject capacity, arrangement, status, or maintenance-blockout changes that conflict with any active claim. Direct client writes are revoked.
- Test room/token identity, idempotency fingerprint conflicts, two students racing for the final token, private/shared capacity, session overlap, capacity mutation, expiry/initiation races, and lock ordering with multiple database connections.

**Exit:** database constraints and trigger prove no overlapping token double-claim and no private/shared over-occupancy; requests are replay-safe; exact room/token cannot drift; only uninitiated holds expire; all allowed inventory writes are audited; staging reconciliation and failure-injection suite pass. This phase can be built without initiating real payments.

## Phase 5 — Payment intent, automatic allocation and reconciliation (financial launch gated)

**Engineering design is fixed, but real payment initiation stays disabled until founder approval of F-08 settlement, F-09 cancellation/refund, duplicate-success remedy, merchant-of-record/payout responsibility, remedy for permanent inability to honor the exact room, and an emergency-inventory policy (including explicit approval to ship without an override).** Student-level cross-session concurrency must be decided before enabling the affected concurrent booking behavior. Complete legal/financial review before real charges.

After required approvals:

- Preserve inspection-linked legacy payments; create one immutable full-session obligation per reservation with approved amount, currency, fee lines, merchant/account snapshot, and exact booking ownership.
- Commit a payment attempt and initialization-outbox intent before any external provider request. A worker calls the provider with a stable idempotency key/reference. Where initiation is not idempotent, query/reconcile the original reference before retrying.
- Persist authenticated provider events into an idempotent inbox; independently verify transaction ID, amount, currency, merchant/account, reference ownership, and final status. Add scheduled provider reconciliation for missed callbacks. Reject mismatches into durable reconciliation, never success.
- Enforce monotonic state transitions, one accepted successful transaction per obligation, distinct durable evidence for duplicate successful charges, and unique allocation per booking. Duplicate callbacks/reverification are no-ops.
- On independently verified success, automatically allocate the original room/token and activate the stay in the same transaction. If allocation alone fails, retain verified payment and the token, persist allocation outbox work, and automatically retry only that exact room/token. No routine agency allocation or substitution.
- Keep provider calls, inbox receipt, and outbox leasing outside the main booking lock transaction. Workers lease/commit first, then process using the single documented lock order. Alert on retry exhaustion and reconcile successes against allocations.
- Keep student-visible state pending until an exact matching allocation exists. Preserve all payment, provider-event, audit, and recovery evidence.

**Exit:** founder/legal approvals are recorded; amount/account/reference verification tests pass; webhook/reconciliation replay cannot double-settle or double-allocate; fault injection proves durable recovery after each transaction boundary; exact-room automatic allocation occurs once; no browser success authority or manual allocation path exists; staging backup/rollback and operational alerting are proven.

## Phase 6 — Renewal, maintenance, notifications and operational readiness

- Implement next-session renewal and alternate-property selection while current stay remains valid.
- Configure approved grace period/reminders; no unpaid session extension.
- Implement mid-session transfer only after agency process and financial adjustments are approved.
- Build agency-managed maintenance, landlord monitoring of progress/expenditure, and optional separate maintenance-reserve records only after spending/reserve rules and legal treatment are approved.
- Complete comprehensive audit event taxonomy, access, retention, reporting and monitoring design.
- Complete security, privacy, accessibility, responsive, integration, recovery, rate-limit and operations review.

**Exit:** all policies required by enabled features are approved; ownership and audit are tested; sensitive retention/legal questions resolved; founder and co-founder sign off.

## Dependency map

```text
Founder spec + live-schema reconciliation
  → public/identity foundation
    → non-overlapping institution sessions + approved pricing + verified physical rooms/tokens
      → applications + progressive documents + support
        → atomic exact-room/token reservation + five-minute uninitiated hold
          → payment-intent/outbox and provider verification (synthetic tests first)
            → [F-08/F-09 + other payment-policy approvals]
              → real annual payment + automatic exact-room allocation/recovery
                → renewal/grace, maintenance and full operational readiness
```

Public browse and non-financial architecture can proceed independently. Payment launch cannot precede F-08/F-09 sign-off. Room reservation must precede checkout; individually verified physical-room inventory and session-specific availability must exist before booking or availability claims. Only authorized agency personnel manage inventory, while successful verified payment automatically allocates the exact room held for the valid tenant reservation.

## Business-policy approvals before financial launch

| Decision | Options and recommended safe default | Gate |
|---|---|---|
| F-08 settlement / merchant and payout | Direct merchant settlement vs. platform collection/split; approve exact merchant of record, fees, payout timing, reversals, chargebacks, and regulatory/legal model. **Default:** do not collect real payment until a compliant merchant/payout model is approved; no assumed escrow or split. | Blocks real payments and settlement. |
| F-09 cancellation/refund | Define pre-session and in-session cancellation, refund amount/timing, funding source, and chargeback/reversal handling. Provisional examples are not policy. **Default:** no cancellation/refund automation or policy claims until signed off; keep payment processing disabled. | Blocks real payments and refund-dependent cancellation. |
| Duplicate successful charges | Refund/void second charge vs. credit it to a later obligation. **Default:** record separately, do not allocate twice or silently apply credit; escalate for prompt human finance resolution using provider capabilities. | Blocks real payments because remedy must be disclosed and funded. |
| Exact room permanently unavailable after charge | Same-room recovery/wait vs. refund/other remedy. **Default:** never substitute; freeze allocation, retain evidence, pause settlement where possible, and require an approved remedy before charging. | Blocks real payments. |
| Merchant-of-record / payout responsibility | Agency vs. platform vs. provider marketplace model. **Default:** the legally verified party that contracts with the tenant is explicitly named as merchant and accountable for refunds/chargebacks; no implementation assumption. | Blocks real payments and settlement. |
| Emergency inventory exception | Prevent withdrawal while committed vs. authorized emergency override with remediation. **Default:** no override can release or substitute a committed room; freeze and escalate. Founder must approve either this no-override MVP boundary or a governed exception/remedy. | Blocks emergency override; payment launch requires explicit approval of the no-override boundary or a governed exception. Normal inventory operations may proceed. |
| Student concurrent accommodation | One active hold/payment per session; additionally prohibit overlapping confirmed stays across institutions vs. permit them. **Default:** one in-flight confirmation per student/session and reject overlapping active confirmed date ranges across institutions. | Blocks cross-institution overlapping booking behavior; ordinary single-session booking can proceed after other gates. |
