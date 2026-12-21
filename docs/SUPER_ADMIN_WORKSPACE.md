# Super-admin workspace

## Rollout

Apply the existing migration chain, including the following migrations in order, before deploying the updated routes. Test in staging with private Storage, PostgREST and the existing pg_cron installation enabled.

1. `202612200001_admin_operations.sql` adds private support and report resolutions and property-specific checkout reads.
2. `202612200002_agency_records.sql` adds audited operations, application metadata, inspection messages and staff notifications.
3. `202612200003_agency_queries.sql` adds directory search, reports, reservation monitoring, and the minute-by-minute hold deadline observer. This observer records notices only.
4. `202612200004_portal_foundation.sql` adds count queries, payout operator attribution and the shared sign-in limiter. Deploy the migration before updating sign-in. Five failed attempts for an email within fifteen minutes lock that account for fifteen minutes. When the database is unavailable, sign-in fails closed.
5. `202612200005_application_review.sql` adds a private application_documents bucket, required passport photos, evidence versions, document decisions and student notifications. Existing files in application-documents remain accessible through the logged handlers.
6. `202612200006_portal_operations.sql` adds the private agency-publications bucket, property and stay requests, verified-room oversight, approved cost reporting and agency publication records.

7. `202612200007_case_permissions.sql` gives the service role explicit case closure access.
8. `202612200008_agency_staff.sql` adds the private staff directory, session revocation and audit triggers.
9. `202612200009_scheduled_prices.sql` schedules approved price updates every five minutes.
10. `202612200010_finance_review.sql` adds financial reviews, draft terms, conditional checkout splits and settlement reporting.
11. `202612210001_activity_and_permissions.sql` adds staff attribution, audit protections, draft bands and booking restrictions. It connects the existing listing review guard to publication decisions where the trigger is missing.
12. `202612210002_financial_ledger.sql` adds the ledger, checkout evidence, signed delivery history and reconciliation functions.
13. `202612210003_audit_centre.sql` provides owner-only audit queries, the financial evidence projection, safe handling of telemetry failures and commission controls.
14. `202612210004_commission_schedule.sql` adds versioned annual rent bands, quote snapshots, test subaccounts and settlement evidence.
15. `202612210005_cancellation_reviews.sql` adds cancellation requests, owner decisions, notifications and refund liabilities.
16. `202612210006_financial_reporting.sql` adds statement and case reporting, published fee previews and reserve protections.
17. `202612210007_confirmed_check_in.sql` adds versioned agency evidence and blocks decisions until the booking date is verified.
18. `202612210008_portal_notifications.sql` adds record links, personal read states and event delivery.
19. `202612210009_property_operations.sql` adds agency draft intake, institution corrections and booking-specific landlord interventions.
20. `202612210010_booking_visibility.sql` adds account-scoped check-in and physical room counts.

Apply pending migrations in filename order to a disposable database before testing the updated application. Live checkout, reserve deductions and refund transfers stay disabled.

## Cross-portal operations

Use **Property register** to start a draft for a verified provider. The provider completes the property submission and uploads photographs. In **Property submissions**, check the details or request corrections with feedback. Details approval opens the approved submission for a separate publication decision. Confirm room names and occupancy limits before publishing. Save institution changes from **Sessions & rooms**. Existing property links and session IDs remain intact.

Students and providers open /notifications from their dashboards. Agency users open /admin/notifications. Read status is individual. Access to a linked record still requires the appropriate account and role. Security events are owner-only. Historical notifications without record identifiers retain their original text.

A confirmed allocation appears in the student booking history and landlord property oversight. The landlord can reference that stay in an intervention request. Agency staff respond under **Property requests**. Responses do not change reservations. The landlord dashboard counts verified physical rooms, with occupied rooms based on confirmed allocations for the booking period. Shared rooms with vacant slots may also be available.

## Staff access

For a fresh installation configure an owner with `ADMIN_LOGIN_EMAIL` and `ADMIN_LOGIN_PASSWORD` or supply a JSON array of email, password and role entries through `ADMIN_STAFF_JSON`. Bootstrap imports named identities with salted scrypt hashes only while the staff directory is empty. Each administrator needs a personal account. Never share owner credentials. Existing rows always take precedence, including disabled accounts. Environment changes do not override an existing password. After confirming named owner access, retire unused bootstrap credentials. Existing sessions must sign in again on upgrade.

An owner can open **Staff access** at `/admin/staff` to add a named staff member, change roles, suspend access or set a temporary password. Provide an explanation for every access change. Share the temporary password privately. The staff member selects **Use a temporary password** on the admin sign-in page and chooses a different password before signing in. No invite email is sent. Changes rotate the session version, which is checked on every authenticated request. An owner cannot change their own access. Use a second owner for recovery. The history link shows audit events without passwords or password hashes.

| Role | Workspace access |
| --- | --- |
| owner | All areas, agency overview, audit trail, aggregate CSV downloads |
| manager | Clients, students, property and provider reviews, inventory, applications, inspections, support, maintenance, reports |
| finance | Payment attempts, holds, reconciliation and payout setup |
| support | Inspections, support, property reports and maintenance |

All roles have their own notification inbox, limited to their queues. Server routes, actions and sensitive file handlers enforce access. The admin email identifies the operator in new audit events. Shared owner credentials can identify only the shared account.

## Operational workflows

- The property register and provider directory search across the database in pages of 12. The student tab exposes name, institution, join date and scoped booking history. It links to the student's applications. Contact and private document fields are excluded from student directory results.
- The property evidence view links to active reports, inspections and checkout attempts by property ID. Disabling a listing requires confirmation and a reason. It archives the published listing, checks the expected version, and records the decision atomically. Existing stays remain unchanged. There is no restore action.
- Applications are optional and independent of room holds and checkout. Students select a room type in an open institutional session. Agency reviewers can record eligibility, decline, or request evidence with feedback. Each new application requires a passport photo. The student can add or replace evidence until the application is decided. JPEG, PNG and WebP photos must be 300 to 4096 pixels per side, with width between 65% and 100% of height. Files are limited to 900,000 bytes. Enrollment letters and IDs may also be PDFs. The server checks image dimensions and removes image metadata. Approval requires a reviewed passport and approval of all current evidence. Students and authorized staff have logged access. No public object URLs, automated purges or retention deadlines are provided.
- Support staff can assign open cases and exchange messages with signed-in customers through /support. An internal note is required to resolve or dismiss a support case or report. History shows the latest 100 decisions and the staff member recorded in the audit log. A property filter limits decisions to that property's reports.
- Inspection changes create in-app notifications on both account dashboards. The inspection queues search up to 200 open and 200 closed records. No external messaging provider is used.
- Current tenants can report maintenance from the account dashboard. Operations staff record assessment, assignment, progress and completion. The tenant and associated provider see progress. This workflow does not authorize expenditure, release a slot or change inventory.
- The staff inbox shows the latest 100 unacknowledged events. Acknowledgment is per staff email and independent of case state. New events start at deployment. The owner audit view pages through recorded changes and can filter by record ID. It stores actor, event type, affected record, time and limited detail. Background actions may appear as service or system. No historical identities are inferred.
- Payments separates checkout attempts from reservations. Up to 500 active and 500 recent outcomes refresh every minute while the tab is visible. Retry history records agency verification requests and their outcomes going forward. A missed deadline for an uninitiated hold is a notice only. Pending and uncertain payments remain protected.
- Property reports count all inspections, active reports and allocated bookings. Review hours measure the latest submission to decision or current time. Missing historic dates stay blank. Session occupancy uses date overlaps and counts each slot once, prioritizing allocation, active claim, unavailable inventory, then free capacity. Free slots are subject to other booking rules. Owner CSVs contain aggregate columns only. Download events are logged.

## Property and stay requests

Providers can open an individual property to inspect verified room capacity, session occupancy, confirmed occupant names and stay dates, and maintenance updates. They can request corrections, pause or archival, media and name changes, and submit dated rent and fee proposals. The student Bookings section displays confirmed stays, requested renewals and transfers, and published PDFs. Operations staff can record previously approved maintenance expenditure without initiating a payment.

The property register shows pending requests. Open a property to record a decision, send feedback or publish a PDF to the property provider or a single confirmed stay. A price proposal names one room type or fee. Approved changes take effect on the specified Lagos date or immediately on late approval. For the same target the latest due date wins, followed by the latest review. Replaced or renamed targets require review. Earlier quotes remain unchanged. Transfers and renewals stay review-only. Publishing a PDF requires explicit recipient confirmation. Application evidence is kept in separate buckets and is never included in these downloads.

## Verification and open decisions

Run the SQL tests in a disposable migrated database. Verify staff access with each role, a student and a landlord before rollout. Check document upload, owner-only reads and staff logging with real Storage and confirm that the database gateway forwards the server-supplied agency actor header. Confirm the hold monitor is scheduled and exercise the existing payment-provider integration in test mode.

## Financial reviews

Students request cancellation and review the agency response under **Bookings**. Landlords can report an unavailable room through a property correction request. Owners and finance staff can open a failure case by booking ID or mark a student case under review. Only an owner can approve or reject. Approval cancels the reservation and releases the room immediately. The allocation and payment remain in history. A refund approval records a liability only. No transfer or processor refund is available.

The calculation uses the original request time, the verified payment time, and the check-in date in Lagos. Without a verified booking check-in date, calculations stay provisional. Confirm the date and record the evidence under Reservations or Cancellation requests before deciding. The system never uses the academic calendar as a substitute. Confirmed agency or landlord failure qualifies for the full student payment. Within 48 hours and at least seven days before arrival also qualifies for 100%. Otherwise the rates are 90% over 30 days, 75% for 15–30 days and 50% for 7–14 days. Late requests and documented serious claims after arrival require individual review. A change of mind after arrival has no refund. The provisional split of an approved amount is proportional to the original recipient shares, with rounding assigned to the agency. Missing historical split data stays unknown. Reconcile reversals and unresolved payments separately.

Open **Payments → Financial review → Commission bands and maintenance reserve**. Owners can create, change or disable bands effective today or later in Lagos. Lower bounds are inclusive and upper bounds exclusive. An empty upper bound has no ceiling. Overlaps are rejected. Gaps stop new quotes. Each revision records a reason. Existing quotes retain their amounts. Legacy quotes without an initialized checkout require agency review.

The student pays the De Crown Service Fee on annual accommodation rent. Required property charges go to the landlord with the full rent. De Crown pays Paystack processing charges. A test checkout requires the provider's verified test subaccount saved under **Provider payout setup**. Reconfirm older entries before use. Test receipts are simulations. Maintenance reserve percentages and terms are displayed as Coming Soon. No reserve entries or deductions are enabled.

**Payments → Reports and CSV exports** opens /admin/payments/reports. Select test or live history and a creation date range. Cases use the request date. Commission, charge and settlement reports show verified collections. The summary excludes reversals and keeps approved refunds separate. Compare expected amounts to independent recipient statements. A blank amount means evidence is unavailable. Landlord statements and downloads are scoped to the signed-in provider under /provider/reports.

## Financial ledger and settlement evidence

Open **Payments → Financial transactions and ledger** at /admin/payments/ledger as an owner or finance user. Search by name, reference or ID. Filter by dates in Lagos time, type, current status, property, provider, booking or mode. The CSV uses whole kobo. It contains different kinds of events, so adding all rows would double count the payment and its components.

Use **Payment and related entries** to inspect checkout, charges, split instructions and signed webhook evidence. Only selected delivery fields and a digest are retained. Earlier records reflect available evidence. Missing amounts and unconfirmed payouts remain unknown. Replayed events cannot create another settlement.

Record a review with a case reference and explanation. For settlement, verify a separate statement line for each recipient. A linked settlement needs a verified payment, an instructed split and the processing charge for the fee-bearing recipient. The difference equals the statement amount less the expected net amount. A confirmed live landlord receipt is also listed on the provider statement. Use a linked signed adjustment to correct an amount. Recording an outcome never transfers funds. Reserve deductions remain disabled.

## Audit & Activity

The sidebar omits login and activity history. Owners can filter /admin/activity by individual account, action, result, date, property, booking, transaction or record. Open a row for before and after values and the explanation. Historical entries without role snapshots remain unattributed where evidence is missing. Failed sign-ins use a digest of the attempted identifier. Session tags are one-way digests. Keep secrets out of explanations.

The server supplies identity and metadata. Configure AGENCY_TRUSTED_IP_HEADER only behind a trusted proxy that replaces the header on every request. Otherwise IP addresses remain unavailable. Verify header forwarding in staging. If an activity write fails, check the application error log and PostgreSQL warnings. Logging failures can leave gaps. Financial evidence, permission checks and required explanations remain mandatory.

The centre is restricted to owners. The five views at /admin/activity show the overview, staff actions, financial evidence, security events and system activity. Use the date range in Lagos time. The summary counts matching events across sources. Categories can overlap. A single payment can have multiple events, so use the ledger for monetary reconciliation. Scheduled runs are visible while the scheduler retains their metadata.

Use the export link for CSV across all matching pages. Exports include the selected event details and should be treated as confidential. Each export records the actor, section, format and filters. While the new database function is missing, the page can display recent records from the existing audit table. Full filtering and exports require the migration.

## Open policy decisions

Outstanding decisions include mid-session transfers and associated adjustments, maintenance spending thresholds, document purpose and retention schedules, audit retention and escalation rules, and financial workflows F-08 and F-09. Live split activation, automated refunds, payouts and reassignment remain pending.

## Documentation basis

- [Project README](../README.md), [founder decisions](DE_CROWN_FOUNDER_DECISIONS_ARCHITECTURE_SPEC.md), [target architecture](architecture/DE_CROWN_TARGET_ARCHITECTURE.md) and [architecture background](ARCHITECTURE.md)
- [Roles and permissions](tenant-portal-architecture/02-roles-and-permissions.md), [workflows](tenant-portal-architecture/03-business-workflows.md), [frontend](tenant-portal-architecture/04-frontend-architecture.md), [backend](tenant-portal-architecture/05-backend-architecture.md), [roadmap](tenant-portal-architecture/09-implementation-roadmap.md) and [open decisions](tenant-portal-architecture/10-decisions-and-open-questions.md)
- [Landlord portal](LANDLORD_PORTAL_DESIGN.md), [product specification](PRODUCT_SPEC.md), [user flows](UX_FLOWS.md), [decision log](DECISION_LOG.md), [design system](DESIGN_SYSTEM.md) and [design fidelity audit](design-fidelity-audit.md)

This assessment is based on repository code and documented contracts. Deployment and live data availability require separate verification.
