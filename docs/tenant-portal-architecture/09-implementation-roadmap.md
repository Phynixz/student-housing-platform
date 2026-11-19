# 9. Implementation Roadmap

This is a proposed sequence, not implementation authorization. Confirmed founder decisions are requirements; provisional/deferred/open items remain gated. The live production schema must be reconciled before DDL. Financial implementation is blocked until F-08 settlement and F-09 cancellation/refund design are resolved and reviewed.

## Phase 0 — Decision traceability and production reconciliation

- Adopt [the founder specification](../DE_CROWN_FOUNDER_DECISIONS_ARCHITECTURE_SPEC.md) as the authority for product decisions.
- Reconcile live tables, objects, migration ledger, policies/grants, generated types, existing code and legacy payment flow.
- Plan verified backups, restore, production-like staging, inventory and RLS fixtures, and migration rollback.
- Confirm open booking eligibility/review requirements, exact application state behavior, support external-channel recording, audit details, document governance schedule, and legal requirements.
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
- Register each real individual room with agency-verified ID, room type, capacity and availability; reconcile physical inventory against legacy aggregate counts without fabricated backfill.
- Build landlord read-only oversight view with founder-approved property-level information and basic occupant information once available; no inventory controls.

**Exit:** approved prices only appear publicly; historical price snapshots can be reproduced; all bookable rooms are real individually verified rooms; permissions/audit tests pass.

## Phase 3 — Applications, progressive documents and support

- Allow multiple active applications for different options; preserve one-confirmed-accommodation-per-session invariant.
- Implement minimal registration and booking-stage information; collect later documents only for stated operational purposes.
- Add private document access, document-read audit, configurable retention metadata and confirmed minimum retention rule.
- Implement in-platform tenant support and agency assignment/responses/resolution; keep phone/WhatsApp/email as additional channels.
- Resolve whether any agency eligibility/review decision gates reservation/payment before implementing such a gate.

**Exit:** cross-tenant access denied; private documents inaccessible to landlords and other tenants; access audit works; support is tenant/agency scoped; required-state transition coverage passes.

## Phase 4 — Room reservation and hold lifecycle (pre-financial)

- Implement atomic individual-room reservation before checkout, single-applicant/no-group semantics, and conflict protection.
- Implement five-minute window to initiate payment; expire/release only an uninitiated hold after the window.
- Once payment starts, retain the room while status is processing/uncertain; model reconciliation and agency escalation paths.
- Implement release on conclusive failure/confirmed abandonment only after approved detailed retry/release rules.
- Test concurrency, duplicate requests, stale timers, and session renewals with simulated provider events—not production payments.

**Exit:** two applicants cannot hold/confirm the same room/session; pending/uncertain payment cannot lose the room; an uninitiated hold expires at the server-defined boundary; audit records initiator and outcome.

## Phase 5 — Annual payment, automatic confirmation and activation (blocked gate)

**Do not begin financial implementation until F-08 and F-09 are resolved**, including appropriate Nigerian legal/financial review, provider capabilities, settlement, refund/cancellation, chargeback/reversal, and operational handling.

After that approval:

- Preserve inspection-linked legacy payments and introduce a distinct full academic-session obligation/attempt path.
- Verify payment server-side and idempotently; derive the amount from the approved snapshot and reservation.
- On a successful verified payment for a valid reservation, automatically confirm that reserved room, activate the session accommodation, and issue the receipt. No routine post-payment agency approval.
- Preserve attempts and transaction/audit history. Do not implement monthly billing, instalments, or an unapproved split/settlement.

**Exit:** founder-approved financial requirements; provider verification and webhook replay tests pass; one full payment per session obligation; automatic activation only for the held room; no browser success authority; settlement/refund behavior is explicit and tested; ledger and history preserved.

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
    → session + approved pricing + real physical inventory
      → applications + progressive documents + support
        → atomic room reservation + five-minute pre-payment hold
          → [F-08/F-09 legal and business decisions]
            → full annual payment + server verification
              → automatic room confirmation and tenant activation
                → renewal/grace, maintenance and full operational readiness
```

Public browse and non-financial architecture can proceed independently. Payment launch cannot precede F-08/F-09 sign-off. Room reservation must precede checkout; individual physical-room inventory must exist before either booking or availability claims. Only authorized agency personnel manage inventory, while successful verified payment automatically confirms the valid tenant reservation.
