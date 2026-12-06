# 3. Business Workflows

These target workflows implement the founder-confirmed decisions. The live marketplace still has an inspection-linked legacy payment path; preserve it separately until reconciled. It is not the new booking workflow.

## A. Guest discovery and progressive onboarding

1. Anyone can browse listings, approved prices, and property information without registering. Show physical-room availability only when calculated for an identified session at the property's institution; it is advisory until a database hold succeeds.
2. Account registration collects only full name, email, phone, and password.
3. At booking, derive the university from the selected property, validate/select an eligible academic session, and collect only the basic accommodation information necessary for that booking.
4. Collect student ID, matriculation number, photo, government ID, guardian details, or other documents only after booking or when a defined operational need exists. Explain purpose and stage; do not make the entire document set a registration gate.

## B. Applications and multiple choices

1. A tenant can maintain multiple active applications for different accommodation options.
2. Inspection is optional and separate. It does not gate application, booking, payment, reservation, or room availability. Any inspection fee is separate from the annual accommodation payment.
3. The founder spec does not define whether an agency decision is required before a tenant can reserve/payment. Routine booking is intended to be self-service and must not require manual agency approval after successful payment. Until the pre-payment gate is decided, keep the target flow free of an assumed mandatory review state; raise that policy as an open question.
4. When a booking is confirmed for a session, the tenant can have no other confirmed accommodation for that academic session. Competing applications for the same session become non-confirmable through a recorded transition; exact closure timing/UX remains to be specified.

## C. Approved price and session setup

1. De Crown Agency configures explicit start/end dates for each university’s academic session.
2. Landlords propose annual room rent and applicable property fees for their own property.
3. De Crown Agency approves or rejects the proposal and sets an effective date. Tenants see only approved effective prices.
4. The annual/session booking obligation includes annual room rent and **all listed property fees applicable to that accommodation/property**. Fee definitions must be reviewed so “applicable” can be determined; do not silently omit listed fees. A future inspection fee is separate.
5. At reservation/obligation creation, snapshot the approved rent, applicable fee lines, session boundaries, and amount. Later price changes cannot silently change an existing reservation/confirmed tenant obligation.

## D. Room reservation and payment

1. Tenant chooses an individual available physical room—not a separately managed bedspace. The room has a private/shared arrangement and maximum occupancy; each booking consumes one student slot in that exact room. Group bookings, co-applicants, invitations, and split payments are deferred.
2. The backend atomically reserves one slot in that specific room for the tenant/session before presenting payment. It serializes competing room holds, checks all overlapping session allocations and active reservations, and enforces the room's effective capacity.
3. The tenant has **five minutes** from reservation to initiate payment. If no payment is initiated in that window, the system may expire the hold and release the room.
4. Once payment is initiated, the initial five-minute timer no longer controls release. While payment is processing or uncertain, retain the reservation and reconcile through provider verification/webhooks. Do not create another charge while an earlier attempt is uncertain.
5. The tenant pays the entire session obligation in one transaction. Retry only after a prior failure is conclusive and retry rules permit; a retry is not an instalment and does not create a new obligation.
6. A browser redirect or client success state is not proof. Verify amount, currency, unique server-generated reference, reservation, and provider state server-side; process webhook/reconciliation idempotently.
7. On successful independently verified payment for a valid reservation, automatically allocate the exact held room/slot and activate the tenant’s stay for that session. Booking, allocation, and audit state commit consistently. No room substitution or additional routine agency allocation is required. The tenant sees confirmation only when an allocation exists.
8. Conclusive failure or confirmed abandonment may permit reservation release through an explicit transition. Uncertain cases must be reconciled and escalated to agency operations rather than held indefinitely. Detailed timeouts/retry handling must not conflict with deferred cancellation/refund policies.

The ordinary “paid but no room” case is prevented by reservation before checkout. Exceptional inability to honour a confirmed booking still needs a remedy; do not leave a tenant without an outcome or invent a refund policy.

## E. Renewal, expiry, and transfer

1. Before the current session ends, the tenant receives an opportunity to renew the current physical room for the next academic session or choose another property/room for that next session.
2. A tenant can hold at most one confirmed accommodation for a given session. A next-session reservation does not end the current accommodation early.
3. Securing another room for the next session means the previous room is not renewed for that next session.
4. Non-renewal triggers reminders. A configurable grace period protects the existing room after session end but does not create a paid entitlement or silently extend the paid session. If no renewal is completed by grace-period end, the stay expires and the room may be released.
5. Mid-session transfers require agency review in the MVP. De Crown coordinates availability and financial adjustments; do not charge twice for overlapping accommodation without an approved adjustment process.
6. Reminder schedule, exact grace-period duration, hold/renewal timelines, and transfer financial treatment remain open/deferred as listed in the founder spec.

## F. Landlord oversight and agency operations

- De Crown Agency centrally registers rooms, sets availability, reserves/manages inventory, handles exceptions, and coordinates operations.
- Landlords may provide information or report corrections but do not create rooms, change availability, allocate, verify payments, coordinate maintenance, or access private documents.
- Landlords see only their own property’s status, total/occupied/available rooms, occupancy percentage, accommodation revenue/payments, outstanding settlements, maintenance expenditure/reports, property verification updates, maintenance progress, announcements, agency reports, and basic occupant details (name, assigned room, start/end dates, occupancy status).
- No access to tenant private application documents, identity/education/guardian records, credentials, internal agency discussions, payment controls, room/inventory controls, or maintenance-management controls.
- Settlement/revenue visibility is property-level reporting only. F-08 does not authorize or define a payment split/settlement flow.

## G. Maintenance and support

**Maintenance:** tenant submits an issue to De Crown; agency assesses, assigns a technician/provider, coordinates work, and tracks completion. Landlord monitors progress and expenditure, not routine coordination. Spending must distinguish agreed routine limits, major work needing landlord financial authorization, and emergencies within pre-agreed limits; thresholds and approvals remain open.

An optional landlord-funded maintenance reserve may be recorded separately from accommodation proceeds and De Crown commission. De Crown coordinates maintenance even without a reserve and obtains necessary authorization/funding before non-emergency work. Any escrow-like legal/account arrangement is not finalized.

**Support:** tenant submits and tracks an in-platform support request; agency receives, assigns, responds, tracks, and resolves it with categories, status, messages/responses, resolution history, and notifications. Phone, WhatsApp, and email remain additional channels. Scope tenant access to own requests and agency staff to assigned/authorized requests. Decide later how external-channel cases are represented.

## Deferred financial workflows

F-08 merchant of record, split settlement, commission calculation/settlement timing, reserves custody, and regulatory treatment are deferred. F-09 cancellation windows, refunds, post-session cancellation, chargebacks, reversals, exceptions, and landlord recovery are deferred. The founder’s provisional 48-hour cooling-off/full-refund direction and later partial-refund direction are **not a finalized tenant policy** and must not be implemented or published as such.

## State and audit guardrails

Represent at minimum the application/eligibility state (if applicable), exact-room slot hold, payment attempt, allocation/confirmed stay, renewal, support, maintenance, and agency actions as distinct, auditable transitions. A hold expires only before payment initiation; payment uncertainty retains the exact slot. Verified payment automatically allocates the held room. Allocation failure remains an explicit recovery state with durable retry/escalation; it is never presented as successful accommodation. Every transaction and activity initiated by tenants, landlords, staff, or trusted integrations is attributed and timestamped; sensitive document access is logged. Detailed audit event taxonomy and retention are deferred.
