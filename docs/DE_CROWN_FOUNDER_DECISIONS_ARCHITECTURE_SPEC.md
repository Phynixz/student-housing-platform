# De Crown Cottage

# Founder Decisions & Architecture Specification

**Document status:** Founder decision baseline --- consolidated for
architecture planning\
**Prepared:** 19 November 2026\
**Scope:** Product, business workflow, operational ownership, data
governance and architecture decisions\
**Implementation status:** Planning only. This document does not
authorize code changes, database changes, migrations, commits, pushes or
deployments.

------------------------------------------------------------------------

## 1. Purpose and authority of this document

This document consolidates the founder decisions and related procedures
discussed for De Crown Cottage. It is intended to be the single
reference used when reconciling and updating the platform's architecture
documentation.

It distinguishes between:

-   **Confirmed:** explicitly selected or approved by the founder.
-   **Provisional:** a preferred direction discussed, but not fully
    finalized.
-   **Deferred:** deliberately postponed for a later review.
-   **Open:** requires a further decision, specification or
    legal/operational validation.

Do not turn a proposal into an implementation requirement merely because
it appears in this document. In particular, payment settlement and
cancellation/refund procedures remain deferred.

### 1.1 Core product model

De Crown Cottage is a centralized accommodation platform operated by
**De Crown Agency**.

The intended relationship is:

-   **De Crown Agency** centrally manages platform and accommodation
    operations.
-   **Landlords** provide properties, receive the agreed financial
    benefit and monitor property performance and agency activities.
-   **Tenants** discover accommodation, register, apply/book, pay and
    manage their accommodation through self-service workflows.

The operating philosophy is that landlords should not carry the
day-to-day operational burden. De Crown Agency is responsible for the
operational work, subject to agreed landlord financial approvals and
contractual responsibilities.

### 1.2 Product principles

1.  Tenants should be able to browse public property listings without
    first registering.
2.  Normal tenant onboarding should be self-service; routine bookings
    should not require manual agency approval after payment.
3.  The MVP is based on individual physical-room bookings, not bedspace
    sales or group bookings.
4.  Accommodation is paid in one full payment for an academic session;
    no monthly rent or instalments.
5.  The agency centrally controls inventory and operational workflows.
6.  Landlords receive property-level oversight, not unrestricted
    operational authority.
7.  Collect only personal information needed for a defined purpose and
    protect private documents.
8.  Critical payment, booking, inventory and authorization rules must be
    enforced server-side and, where possible, by database constraints.
9.  Maintain a comprehensive audit trail of transactions and activity
    initiation by tenants, landlords and staff.
10. Preserve the existing production database and records. Any future
    schema evolution must be based on verified live-schema
    reconciliation and an approved, tested migration plan.

------------------------------------------------------------------------

## 2. Original founder decision tracker: F-01 to F-14

### F-01 --- Accommodation period

**Status: CONFIRMED --- Option A, academic session.**

-   An accommodation payment covers one academic session.
-   De Crown Agency configures the actual start and end dates for each
    university/session.
-   The platform must store explicit period boundaries rather than
    assume that all universities share one calendar.
-   The academic session is the reference period for accommodation
    entitlement, renewal and expiry.

### F-02 --- Charges included in the accommodation payment

**Status: CONFIRMED --- Option C, all listed property fees.**

-   The annual accommodation obligation includes the annual room rent
    and all listed property fees applicable to that
    accommodation/property.
-   A future inspection fee is separate from the annual accommodation
    payment and is not part of the accommodation obligation.
-   The existing `property_fees` data model may not adequately describe
    fee frequency or semantics. Before implementation, fee definitions
    must be reviewed so that the system can identify which listed fees
    apply to the accommodation charge.
-   Do not silently narrow the founder's decision to include all listed
    property fees. Any proposed exception must be brought back for
    approval.

### F-03 --- Full or partial accommodation payments

**Status: CONFIRMED --- Option A, one full payment.**

-   The entire annual accommodation obligation must be paid in one full
    transaction.
-   No monthly accommodation payments, recurring monthly rent or
    instalment plan in the MVP.
-   A failed payment may be retried once its failure is conclusive and
    the retry rules permit it.
-   Payment retries are not instalments; the obligation remains one full
    amount.

### F-04 --- Preventing a paid tenant from having no room

**Status: CONFIRMED --- prevent the conflict through reservation before
checkout.**

The agreed direction is to avoid taking an accommodation payment for a
room that is no longer available.

-   A tenant selects an individual available physical room.
-   The platform atomically reserves that exact room or one student
    occupancy slot before enabling payment.
-   Availability is enforced across overlapping session dates. A private
    room permits one student; a shared room permits separate student
    bookings only up to its defined maximum occupancy. Concurrent holds
    must not exceed the applicable capacity.
-   Payment is initiated only against the room reservation.
-   Successful server-side payment verification confirms the reserved
    room and activates the tenant automatically.
-   Payment success must allocate the exact physical room/slot selected
    and held before checkout. The system must not silently substitute
    another room or require routine agency allocation.
-   If payment has not been initiated before the initial hold expires,
    release the room.
-   If payment is processing or its result is uncertain, do not release
    the room solely because the initial hold timer elapsed. Reconcile
    the payment first.

This is intended to eliminate the normal "paid but no room" scenario.
The exceptional case where the platform cannot honour a confirmed
booking still requires a documented remedy and is not permission to
leave a tenant without an outcome.

### F-05 --- Agency hold while payment is pending

**Status: CONFIRMED --- five-minute payment-initiation window, followed
by payment-state reconciliation.**

-   The initial room hold is **five minutes**.
-   The tenant has five minutes to initiate payment.
-   If payment is not initiated in that window, the hold can expire and
    the room can be released.
-   Once payment has been initiated, the five-minute deadline no longer
    governs the reservation.
-   Do not release a room while a payment is processing or has an
    uncertain outcome.
-   Use gateway verification, webhooks and reconciliation to determine
    the conclusive result.
-   A conclusive failure or confirmed abandonment can permit release
    under the defined workflow.
-   Unresolved cases should be automatically reconciled and escalated to
    agency operations rather than held indefinitely.

### F-06 --- Agency staff authentication and permissions

**Status: CONFIRMED --- Option C, start simple and expand gradually.**

MVP direction:

-   The platform owner has full platform control.
-   Trusted agency administrators can perform the broad operational work
    required for the MVP.
-   The architecture should be designed so that agency membership and
    granular role/capability permissions can be added without
    redesigning the application.

Potential future roles include platform owner, agency manager, property
manager, application officer, finance/payment officer, maintenance
officer and support officer.

Future authorization should support property or operational-area
scoping. Do not assume that an existing `provider` role means a person
is agency staff. Existing provider/landlord/agent concepts must be
reconciled with the actual live schema.

### F-07 --- Landlord visibility

**Status: CONFIRMED --- Option A with basic information from Option B.**

This model is called **Property-Level Oversight**.

Landlords can monitor their own properties, including:

-   Property list and property status.
-   Total rooms, occupied rooms and available rooms.
-   Occupancy percentage.
-   Accommodation revenue and payments received.
-   Outstanding financial settlements.
-   Maintenance expenditure and financial reports.
-   Basic occupant information: tenant names, assigned room numbers,
    occupancy start dates, expected end dates and current occupancy
    status.
-   Property verification updates, maintenance progress, important
    announcements and operational reports from the agency.

Landlords do not receive:

-   Private tenant application documents.
-   Identity, educational or guardian documents.
-   Passwords or authentication information.
-   Internal agency discussions.
-   Payment verification controls.
-   Room allocation or availability controls.
-   Maintenance coordination/management controls.

The landlord dashboard is for visibility and oversight, not day-to-day
operational control. Access must be scoped to the landlord's own
properties.

### F-08 --- Merchant of record and payment settlement

**Status: DEFERRED --- intended direction discussed, not finalized.**

The founder's intended direction is a split-settlement model:

-   Tenant pays through the payment provider.
-   De Crown's commission is deducted.
-   The landlord receives the remaining settlement.

The founder has also proposed an optional maintenance reserve,
potentially held through an escrow-like arrangement. This maintenance
money must remain distinct from accommodation proceeds and De Crown
commission.

The following are not finalized:

-   Legal merchant of record and contractual seller/service-provider
    roles.
-   Whether and how split settlement is supported by the selected
    payment provider.
-   Settlement timing, reserves and holdbacks.
-   Responsibility for refunds after landlord settlement.
-   Chargeback, reversal and negative-balance recovery.
-   Custody and legal form of any maintenance reserve or escrow
    arrangement.
-   Whether De Crown is permitted to hold, control or disburse the
    relevant funds under applicable Nigerian requirements.

Do not implement a final financial flow until F-08 is revisited with the
refund model, payment provider capabilities and appropriate Nigerian
legal/financial advice.

### F-09 --- Cancellation, expiry, refunds, chargebacks and reversals

**Status: DEFERRED --- revisit the complete policy and procedures.**

The following discussion is preserved as provisional, not as a finalized
tenant policy:

-   A time-based cancellation approach (Option D) was selected as the
    preferred direction.
-   Both the successful payment timestamp and academic session start
    date should inform refund eligibility.
-   A **48-hour** initial cooling-off period was selected for a full
    refund, provided the session has not started and the tenant has not
    commenced occupancy.
-   Cancellation after that period but before the academic session
    begins was set in the direction of a partial refund, with the
    deduction amount/percentage unresolved.
-   Treatment of cancellation after the session begins remains
    undecided.
-   Refund calculation, processing deadlines and exceptions remain
    undecided.
-   The founder raised the question of how to refund a tenant after
    funds have already been settled to the landlord.
-   The discussion considered reserves/holdbacks, landlord recovery,
    replacement-tenant payments and a hybrid approach. None of those
    funding/recovery mechanisms has been finalized.
-   A replacement tenant's payment should not simply be treated as the
    previous tenant's refund source without proper accounting and
    contractual treatment.
-   Duplicate successful payments should be detected and handled as a
    separate refund/reconciliation event; exact process remains to be
    specified.
-   Failed payments, chargebacks, reversals, death/hospitalisation
    exceptions, landlord non-performance and statutory consumer rights
    require further policy and legal review.

The founder explicitly requested that all procedures be preserved for
later review. Do not treat the examples, assistant recommendations or
provisional choices above as authority to implement or publish a refund
policy.

### F-10 --- Application documents, access and retention

**Status: CONFIRMED at policy level; exact retention durations and legal
schedule remain open.**

#### F-10.1 --- Progressive document collection

**CONFIRMED --- Option A, minimal information with progressive
collection.**

Do not require every document during initial registration.

-   **Account registration:** full name, email address, phone number and
    password.
-   **Booking stage:** university/institution and the basic
    accommodation information needed for the booking.
-   **After booking / when operationally necessary:** student ID,
    matriculation number, passport photograph, government-issued
    identification where necessary, parent/guardian information where
    necessary, and other documents with a defined operational purpose.

The system should not demand a document unless its purpose and
collection stage are clear.

#### F-10.2 --- Document access

**CONFIRMED --- restricted access.**

-   Tenants can access their own documents.
-   The platform owner has full access when operationally necessary.
-   Authorized agency staff can access only documents required for their
    responsibilities.
-   Landlords cannot access private tenant documents.
-   Other tenants cannot access another tenant's documents.

Document access should be logged in the platform audit trail, including
the actor, document, action and timestamp. Use private storage for
tenant documents; the public property-image bucket must not be reused
for private records.

#### F-10.3 --- Retention

**CONFIRMED --- hybrid purpose-based retention with minimum periods for
expiring documents.**

-   Different document categories have defined retention purposes and
    deadlines.
-   Retention periods should be documented and configurable where
    appropriate.
-   Additional files/documents that have an expiry date must be retained
    for a **minimum of two years after the tenant completes their
    academic programme**.
-   This is not a universal rule that every record is deleted exactly
    two years after programme completion. Category-specific periods may
    be longer where legally, financially or operationally necessary.
-   When the applicable retention purpose and period expire, securely
    delete or dispose of the information unless a legitimate legal
    obligation, dispute, investigation or other approved hold requires
    continued retention.
-   Exact durations for each category remain subject to the later
    data-governance and legal review.

### F-11 --- Multiple concurrent accommodation applications

**Status: CONFIRMED --- Option B.**

-   Tenants may maintain multiple active applications for different
    properties/accommodation options.
-   A tenant may have only one confirmed accommodation for a given
    academic session.
-   The platform must prevent a tenant from confirming two overlapping
    accommodations for the same session.
-   Once an accommodation is confirmed, competing applications for that
    same session should be closed, withdrawn or otherwise made
    non-confirmable through a defined state transition.
-   The detailed application status model and exact automatic closure
    rules can be specified in the business workflow design.

### F-12 --- Inspection prerequisite

**Status: CONFIRMED --- inspection is optional and separate.**

-   Tenants may request an inspection.
-   Inspection is not a prerequisite for applying, booking or paying for
    accommodation.
-   An inspection request does not reserve inventory, change room
    availability, create an annual accommodation obligation or guarantee
    accommodation.
-   Any future inspection fee is separate from the annual accommodation
    payment.
-   Inspection and accommodation booking must remain distinct workflows.

### F-13 --- Physical room inventory responsibility

**Status: CONFIRMED --- De Crown Agency centrally manages inventory.**

-   The platform manages individual physical rooms, not independently
    bookable bedspaces in the MVP.
-   A room's capacity describes how many occupants the room can
    accommodate; it does not create multiple separately bookable
    inventory units.
-   Record physical-room features separately from occupancy arrangement.
    Features include self-contained, furnished, private bathroom, and
    other room attributes. Occupancy arrangement is either private or
    shared; a self-contained room may use either arrangement.
-   Every physical room has a defined maximum occupancy. Private
    occupancy permits one student for an overlapping session. Shared
    occupancy permits separate student bookings up to the room's
    maximum occupancy.
-   De Crown Agency is responsible for registering rooms, maintaining
    room information, controlling availability, and coordinating
    inventory operations. Successful payment automatically allocates the
    exact held room/slot; agency staff oversee exceptions rather than
    routinely assigning rooms after payment.
-   Landlords may provide information or report corrections/issues, but
    do not independently create rooms, change availability or allocate
    tenants.
-   Landlords monitor property and occupancy performance through the
    oversight dashboard.
-   MVP booking is for one applicant at a time. Group bookings,
    co-applicants, invitations and split payments are deferred, though
    the design should not prevent future expansion.

### F-14 --- Tenant support requests

**Status: CONFIRMED --- Option C, in-platform and external support.**

-   Tenants can submit support requests through their dashboard.
-   Phone, WhatsApp and email remain available as additional support
    channels.
-   De Crown Agency receives, assigns, tracks and resolves in-platform
    support requests.
-   The support workflow should eventually include categories, status,
    assignment, messages/responses, resolution history and
    notifications.
-   A support request must be scoped so that tenants can see their own
    requests and authorized agency staff can handle assigned/authorized
    requests.

------------------------------------------------------------------------

## 3. Additional approved product and operational decisions

These decisions were made during the same founder-architecture
discussions but do not map neatly to one original F-01 to F-14 question.

### 3.1 Tenant activation after successful payment

**Status: CONFIRMED.**

-   After successful server-side payment verification, the system
    automatically confirms the room already reserved for the tenant.
-   The tenant's accommodation/tenancy becomes active for the relevant
    academic session.
-   The tenant receives access to the active accommodation dashboard and
    a receipt/transaction record.
-   No additional routine agency approval is required after successful
    payment.
-   The allocation is of the exact held physical room/slot. A verified
    payment that cannot be allocated is an explicit recovery exception;
    it must not be shown as successful accommodation, silently assigned
    another room, or lost. Retry and escalation are idempotent.
-   Agency personnel retain operational oversight and authority over
    exceptional inventory operations. Automatic allocation of a valid
    held room does not grant tenants or landlords general allocation
    authority.

### 3.2 Renewal and next-session accommodation

**Status: CONFIRMED --- existing tenants receive a renewal
opportunity.**

-   Existing tenants receive an opportunity to renew before the current
    academic session ends.
-   They may retain their current room for the next session.
-   They may also browse and select another property for the upcoming
    session.
-   A tenant may have at most one confirmed accommodation for a given
    academic session.
-   A next-session transfer can be arranged while the existing tenancy
    continues through its current agreed end date.
-   If the tenant secures a different property for the next session, the
    previous room is not renewed for that next period.
-   Mid-session transfers require agency review in the MVP. De Crown
    coordinates room availability and financial adjustments; do not
    charge the tenant twice for the same overlapping accommodation
    period without an approved adjustment process.

### 3.3 Non-renewal and grace period

**Status: CONFIRMED --- configurable grace period.**

-   When a tenant does not renew, the system sends reminders.
-   A configurable grace period follows the academic session end.
-   The room remains protected during that grace period.
-   If no renewal is completed by the end of the grace period, the
    tenancy expires and the room can become available for the next
    period.
-   The grace period does not itself create a new paid accommodation
    entitlement or silently extend the paid session.

### 3.4 Pricing governance

**Status: CONFIRMED --- Option C, landlord proposal with agency
approval.**

-   Landlords propose annual rent and applicable property fees.
-   De Crown Agency reviews the proposal and approves or rejects it.
-   Approved pricing has an effective date.
-   Tenants see the approved price.
-   When an annual obligation/reservation is created, the applicable
    rent and fees must be snapshotted.
-   A later landlord price change must not silently change an
    already-confirmed tenant obligation.

### 3.5 Maintenance operations

**Status: CONFIRMED --- agency-managed maintenance.**

-   Tenants report maintenance issues to De Crown.
-   Agency staff assess the issue, assign a technician/service provider,
    coordinate work and track completion.
-   Landlords monitor progress and expenditure; they do not coordinate
    routine maintenance themselves.
-   Spending controls should distinguish routine work within agreed
    limits, major work requiring landlord financial authorization and
    emergencies within pre-agreed limits. Exact thresholds and approval
    rules remain to be specified.

### 3.6 Optional maintenance reserve

**Status: CONFIRMED --- optional, not compulsory for MVP.**

-   Landlords may choose to prefund a maintenance reserve.
-   De Crown manages the reserve for authorized maintenance and records
    deposits, expenses, withdrawals, balances and history.
-   Without a prefunded reserve, the agency still coordinates
    maintenance and obtains necessary funding/authorization before
    non-emergency work, subject to agreed emergency limits.
-   The founder proposed an escrow account for maintenance funds.
-   The legal form, custody, account structure, authorizations, release
    rules and regulatory treatment of this arrangement are **not
    finalized**. Do not describe a separate account as legally valid
    escrow without professional validation.
-   Maintenance reserve funds must remain distinct from accommodation
    proceeds and De Crown commission.

### 3.7 Financial separation and auditability

**Status: PRINCIPLE CONFIRMED; detailed financial design deferred.**

The discussions identified the need to keep separate accounting records
for:

1.  Accommodation payments and landlord settlements.
2.  De Crown Agency commission/revenue.
3.  Optional landlord-funded maintenance reserves.
4.  Refund liabilities and refund transactions, once F-09 is finalized.

The founder requires a comprehensive audit trail of every transaction
and activity initiation on the platform. Detailed event taxonomy,
immutable history, actor attribution, retention, access and reporting
architecture will be designed later.

------------------------------------------------------------------------

## 4. Payment and booking safeguards to carry into the target architecture

These are architectural safeguards discussed as necessary to support the
confirmed business rules. Exact payment-provider configuration and the
F-08 settlement model remain deferred.

1.  **Server-side payment verification:** Never treat a browser redirect
    or client-side success message as proof of payment.
2.  **Unique transaction references:** Generate references server-side
    and enforce uniqueness.
3.  **Idempotent initiation:** Repeated clicks or network retries should
    return the existing valid checkout/attempt where appropriate, not
    create duplicate charges.
4.  **Uncertain payment state:** Do not create another charge while a
    prior attempt is still processing or uncertain.
5.  **Webhook idempotency:** Store/process gateway events so webhook
    replay cannot settle the same obligation twice.
6.  **One successful settlement per annual obligation:** Enforce this in
    the database, not only in frontend logic.
7.  **Room allocation uniqueness:** Enforce that one physical room
    cannot be confirmed for two overlapping bookings/periods.
8.  **Price snapshot:** Preserve the rent and fee calculation used for
    the tenant's obligation.
9.  **Payment history:** Preserve attempts, verification outcomes,
    references, settlement events and refunds as linked records; do not
    erase the original payment when a refund occurs.
10. **Audit trail:** Record who initiated, approved, changed or
    processed each significant booking, payment, allocation and
    operational action.
11. **No monthly billing:** Do not introduce monthly recurring rent or
    accommodation instalments.
12. **Legacy compatibility:** Existing inspection-linked payment records
    must be preserved and distinguished from the target annual
    accommodation obligations.

A duplicate successful charge should be detected and reconciled as a
separate transaction. The exact automatic refund trigger, funding source
and workflow remain part of the deferred payment/refund design.

------------------------------------------------------------------------

## 5. Data protection and access principles

1.  Public property listing information and listing images are distinct
    from private tenant documents.
2.  Tenant application documents must be stored in private storage with
    server-side authorization and least-privilege access.
3.  Landlord visibility is limited to the agreed property-level
    oversight information.
4.  Tenant documents must not be exposed through public URLs or broad
    storage policies.
5.  Access to sensitive documents and sensitive administrative actions
    should be auditable.
6.  Collect information progressively and only where a defined
    operational purpose exists.
7.  Retention must follow the approved hybrid purpose-based policy,
    including the minimum two-year post-programme-completion retention
    for additional files/documents with expiry dates.
8.  Exact retention periods, legal bases, privacy notices, deletion
    workflows and any required exceptions remain subject to a later
    data-governance/legal review.

------------------------------------------------------------------------

## 6. Existing production database: preservation constraints

The prior read-only audit recorded 16 live public tables:

-   `profiles`
-   `providers`
-   `universities`
-   `properties`
-   `room_types`
-   `property_fees`
-   `property_images`
-   `amenities`
-   `property_amenities`
-   `property_agent_assignments`
-   `inspection_requests`
-   `saved_properties`
-   `accommodation_payments`
-   `provider_payment_accounts`
-   `reports`
-   `verification_events`

The audit also recorded that the live schema does not yet contain
several target workflow structures, including physical room inventory,
accommodation applications, annual obligations, tenancy records,
maintenance records and notifications. A `support_requests` table was
absent from the live database despite references in some project
artifacts.

Other audit observations included:

-   Existing room inventory is aggregate by room type and does not
    identify individual physical rooms.
-   Existing payment records are tied to a legacy inspection-related
    flow rather than a complete academic-session annual-obligation
    model.
-   The live schema, generated types, checked-in migrations and remote
    migration ledger have drifted.
-   The live storage bucket for property images is public and must not
    be reused for private tenant documents.
-   RLS/storage policies and some live constraints differ from
    checked-in migration assumptions.
-   The audit identified a property-image metadata/object count
    discrepancy that must be investigated without deleting data.

These are prior audit findings, not a substitute for a fresh
verification before any future database work.

### 6.1 Mandatory preservation rules

-   Treat the existing database as production.
-   Preserve all existing tables, keys, rows, payment references,
    statuses and storage objects.
-   Do not blindly run pending migrations or repair the migration ledger
    without proving the live state.
-   Do not drop, rename, reset or destructively backfill existing
    structures as a shortcut.
-   Reconcile the live catalog, migration files, remote ledger,
    generated types, RLS and storage policies before proposing DDL.
-   Prefer additive, backward-compatible changes and test them on a
    production-like staging copy.
-   Take and verify backups and a restore procedure before any
    authorized production migration.
-   Test existing marketplace and legacy payment behavior after any
    approved change.

------------------------------------------------------------------------

## 7. Deferred decision register

The following must be revisited before the corresponding implementation
is approved.

  -----------------------------------------------------------------------
  Topic                               Deferred work
  ----------------------------------- -----------------------------------
  F-08 settlement                     Merchant of record, Paystack split
                                      settlement, commission, landlord
                                      settlement timing, reserves,
                                      refunds after settlement, reversals
                                      and regulatory treatment

  F-09 cancellation/refunds           Final cancellation windows, exact
                                      refund calculations, deductions,
                                      post-commencement cancellation,
                                      processing timelines, replacement
                                      occupancy, landlord recovery,
                                      chargebacks and exceptions

  Maintenance escrow                  Legal/account structure, custody,
                                      funding, approval, disbursement,
                                      reconciliation and exit/return of
                                      balances

  Audit architecture                  Event taxonomy, immutable records,
                                      actor/subject attribution,
                                      retention, access, exports and
                                      monitoring

  Document governance                 Exact retention schedule by
                                      category, privacy notice, lawful
                                      purpose, deletion/hold process and
                                      compliance review

  Inventory edge cases                Exceptional paid-but-unallocatable
                                      scenarios, room
                                      withdrawal/maintenance during a
                                      hold, relocation and agency
                                      exception handling

  Renewal details                     Reminder schedule, renewal
                                      deadlines, grace-period
                                      duration/configuration and room
                                      protection rules

  Mid-session transfer                Eligibility, approval,
                                      proration/financial adjustments,
                                      old-room release and new-room
                                      confirmation

  Fee semantics                       Classification and applicability of
                                      every existing property fee,
                                      without contradicting the approved
                                      inclusion of all listed applicable
                                      property fees

  Staff authorization                 Future granular roles,
                                      capabilities, property scopes and
                                      separation of finance/operational
                                      duties

  Support operations                  Categories, service levels,
                                      escalation, attachments, privacy
                                      and external-channel case recording

  Legal review                        Nigerian consumer, tenancy,
                                      data-protection and
                                      payment/financial-services
                                      obligations for each operating
                                      jurisdiction and payment
                                      arrangement
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 8. Required architecture documentation alignment

When updating the ten-document architecture pack, all documents must
reflect this specification consistently:

1.  **Product Architecture:** centralized agency model, public browse,
    self-service tenant journey, landlord oversight.
2.  **Database Architecture:** academic-session obligations, physical
    rooms, applications, tenancy, payment attempts, private documents,
    maintenance, support and audit records; preserve legacy tables.
3.  **Role and Permission Matrix:** tenant, landlord, platform owner and
    agency staff; landlord oversight without operational controls;
    restricted document access.
4.  **Business Workflows:** applications, room reservation, five-minute
    initiation window, payment verification, activation, renewal,
    expiry, inspection, maintenance and support.
5.  **Frontend Architecture:** public discovery, tenant dashboard,
    landlord oversight and agency operational interfaces.
6.  **Backend Architecture:** server-side authorization, transactional
    inventory, Paystack verification/webhooks, idempotency and audit
    events.
7.  **Codebase Structure:** modules and boundaries consistent with the
    approved workflows; do not introduce unapproved payment/refund
    behavior.
8.  **Team Development Guidelines:** preserve existing production data,
    test permissions and invariants, require review for financial and
    security-sensitive changes.
9.  **Implementation Roadmap:** founder decisions and live-schema
    reconciliation precede implementation; deferred payment/refund
    architecture must be resolved before financial implementation.
10. **Decisions and Open Questions:** preserve this decision register
    and distinguish confirmed from provisional/deferred items.

If any existing architecture document conflicts with this specification,
record the conflict and resolve it before implementation. Do not
silently retain an older workflow that contradicts a later founder
decision.

------------------------------------------------------------------------

## 9. Approval and implementation boundary

This document is a consolidated founder decision and planning baseline.
It is not a production implementation authorization.

The founder has approved the decisions marked **CONFIRMED** in this
document. The items marked **PROVISIONAL**, **DEFERRED** or **OPEN**
must not be treated as finalized.

No code, database, storage, migration, commit, push or deployment action
is authorized by this document. Those actions require separate explicit
authorization after the relevant architecture and operational details
have been reviewed.

**End of specification.**
