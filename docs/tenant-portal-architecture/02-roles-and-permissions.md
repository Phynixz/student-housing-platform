# 2. Roles and Permissions

**Status:** target authorization model. The founder-confirmed landlord visibility and operational boundaries below supersede the earlier narrower/ambiguous matrix. Enforce permissions through verified server identity, scoped queries, database RLS/grants, private Storage rules, and audit—not hidden UI.

## Identity and roles

- Supabase Auth is identity source; the existing `profiles.id` links to `auth.users`.
- The live profile roles are `student`, `provider`, and `admin`. A tenant uses the existing student identity; do not create a second tenant identity.
- Landlords use provider relationships and can see only their own properties.
- The platform owner has full platform control. Trusted agency administrators perform broad MVP operations under the owner’s administration.
- MVP agency personnel are the platform owner and trusted agency administrators with broad operational permissions. The existing provider/agent relation is not agency membership.
- Design the authorization service so future agency memberships/capabilities and property/operational-area scope can be added without redesign.
- Future roles may include agency manager, property manager, application officer, finance/payment officer, maintenance officer, and support officer; these are not assumed to exist in the live database or MVP.

## Permission matrix

Legend: **R** read; **C** create/submit; **U** own allowed updates; **P** propose; **A** approve/operate; **V** verify; **—** no access. All access is scoped to the indicated user, property, case, or session.

| Capability / data | Guest | Tenant | Landlord | Trusted agency admin | Platform owner | Payment provider/backend |
|---|---:|---:|---:|---:|---:|---:|
| Browse public verified listings, approved prices and session-validated room availability | R | R | R | R | R | — |
| Own account/profile | — | C/R/U allowed fields | C/R/U allowed fields | R/U own profile | R/U own profile | — |
| Submit/multiple active applications | — | C/R own | — | R/A case operations | R/A | — |
| Choose one physical room and create own short reservation | — | C/R own, subject to server availability | — | R/exception handling | R/A exceptions | — |
| Read own payment history/receipt and booking status | — | R own | — | R where operationally needed | R | R processing only |
| Verify payment / change payment state | — | — | — | R/exception handling; no client override | A through trusted backend | V server-side, idempotent |
| Automatic allocation of exact held room after verified payment | — | R outcome | R property outcome | — for routine allocation; handle exceptions | — for routine allocation; supervise exceptions | Verified event triggers backend allocation |
| Exceptional/manual inventory action | — | — | Report correction only | A if explicitly authorized and audited | A | — |
| Create rooms/change operational availability | — | — | —; may provide info/report issue | A, agency-controlled | A | — |
| Property-level landlord oversight | — | — | R own property: status, room/occupancy counts, occupancy %, revenue/payments, outstanding settlements, maintenance expense/reports, verification updates, progress, announcements, operational reports | R all authorized operations | R all | — |
| Basic occupant information (name, assigned room, start/end, occupancy status) | — | R own stay | R only for own property | R case/operations scope | R | — |
| Private application/identity/education/guardian documents | — | R own | — | R only when responsibility requires it; each access logged | R when operationally necessary; logged | — |
| Internal agency discussions / credentials | — | — | — | R only within authorized operations | R | — |
| Propose annual rent/property fees | — | — | P own property | R/review | A | — |
| Approve pricing/effective dates | — | — | — | A | A | — |
| Maintenance request / support request | — | C/R own | R status/progress/expenditure; approve major work where an approved spending rule requires landlord financial authorization; no coordination | C/A/assign/resolve | C/A | — |
| Support messages and resolution | — | C/R own | — unless specifically authorized as support operator | R/C/U assigned/authorized | R/C/U | — |
| Manage notification preferences | — | R/U own | R/U own | R/U own | R/U own | — |
| Manage roles/access/provider verification | — | — | — | Scoped only if granted | A | — |

Landlord oversight is deliberately broader than the first draft: approved property-level financial reports and basic occupant information are permitted. It is not operational control. Landlords cannot access tenant documents, payment verification controls, inventory/availability controls, room allocation, maintenance coordination controls, passwords, or internal agency discussions.

## Reservation and activation authority

The tenant can request a reservation for an individually selected available room; the backend performs the atomic inventory operation and applies the five-minute pre-payment initiation hold to one student slot in that exact room. Private occupancy allows one student; shared occupancy allows up to the room's verified maximum. The tenant does not allocate or manipulate room inventory. After independent server-side payment verification, the system automatically allocates the reserved room/slot and activates the stay. This is not tenant-granted allocation authority and requires no routine post-payment agency action. Trusted agency administrators handle only exceptional inventory operations, with audit; they cannot silently substitute another room.

## Authorization requirements

1. Derive actor from a verified session and database role/relationship. Never accept a role or tenant/property ID as proof of authority.
2. Landlord reads are property-scoped. Expose the founder-approved oversight view without passing private application documents or internal agency notes.
3. Private document access is purpose- and case-scoped. Tenant accesses own documents; authorized agency staff only as necessary; platform owner as operationally necessary. Log read/download/replace/delete attempts and outcomes.
4. Payment initialization accepts a reservation/obligation selector and derives session, room, amount, and currency server-side. Clients cannot mark paid or edit verified records.
5. Room acquisition is atomic and server-enforced. Agency creates/changes room inventory and availability; landlord corrections are requests, not direct updates.
6. Webhooks verify signatures and provider transaction details. Duplicate/replayed events do not duplicate confirmation or payment.
7. Record every transaction and activity initiation by tenants, landlords, staff, and backend/provider events in a comprehensive audit trail. Log sensitive document access; denied sensitive access should also be considered for audit.
8. Use least privilege for each operation. The live audit found RLS on all 16 tables but broad grants for some API roles and no forced RLS; reconcile the complete effective policy/grant/function boundary before extending it.

## Deferred authorization design

Granular agency memberships, capability scopes, separation of finance duties, complete audit event taxonomy, retention, exports, and monitoring require further design. The MVP uses the founder-approved trusted-admin model; do not pretend those future roles already exist in Supabase.
