# UX Flows

> This file records current marketplace flows and target tenant UX. The tenant/agency target in the
> [architecture pack](./tenant-portal-architecture/03-business-workflows.md) takes precedence over
> legacy marketplace-payment behavior below.

## Student discovery

Home → search → Explore results → refine filters → property details → understand pricing and availability → optionally save, inspect, or begin an application. Browsing remains public; identity is requested only for an action that needs it.

### Current marketplace implementation

1. The homepage hero submits search values as URL search parameters.
2. `/explore` reads the search state on the server and loads published properties from Supabase.
3. The result set is filtered by university/location, budget, and any matching room type.
4. If nothing matches, the user gets a useful empty state and a clear way to reset filters.
5. Property details show current listing data, every room type with its own rent and fee
   breakdown, and let students save a home, compare it later, or request an inspection for a
   specific room type.
6. Students can track, reschedule, or cancel eligible inspection requests from their account.
7. The existing marketplace payment implementation can start a Paystack checkout after a completed
   inspection; this is legacy inspection-linked behavior, not the target tenant annual-obligation
   workflow.
8. The current student account stores profile, saved-home, inspection, and legacy payment activity.

### Tenant target flow

Inspection remains a distinct, optional enquiry. It is not a booking/payment prerequisite, room hold,
or allocation. The target workflow is: browse publicly → register with minimal details when ready →
select an individual physical room → atomically reserve it → initiate one full academic-session
payment within five minutes → retain the reservation while payment is processing/uncertain →
automatically confirm that room and activate accommodation after server-side verified success.
No routine agency approval follows payment. The five-minute timer does not expire an initiated or
uncertain payment reservation. The founder spec does not decide whether a manual eligibility gate
precedes reservation; do not assume one. Agreement signing/upload is excluded from MVP and is not a
payment prerequisite. See [03 — Business Workflows](./tenant-portal-architecture/03-business-workflows.md).

## Landlord monitoring and agency-managed operations

Landlord workspace → view owned properties, listing status, agency activity and approved operational
summaries. Landlords see property-level room/occupancy counts, occupancy percentage, revenue/payment
and outstanding-settlement reporting, maintenance expenditure/progress, verification updates,
announcements/reports, and basic occupant name/room/session dates/status. De Crown Agency manages
tenant operations and physical inventory.

- Existing provider tools may continue to manage listing drafts under current behavior. Target tenant
  operations must not expose direct room allocation or tenant-document access to landlords.
- Landlords do not access private tenant documents, credentials, internal agency discussion,
  payment verification, availability controls, room allocation, or maintenance coordination.

## Account recovery

Login → forgot password → email link → recovery session → choose a new password → return to account.
The recovery callback removes the one-time token fragment from the browser URL before storing the
verified session in HTTP-only cookies.

## Sign in and sign up

Sign in and sign up have separate routes and focused forms. Signup lets the user choose Tenant or
Landlord, then collects account details. A tenant uses the existing `student` profile role; a landlord
uses the existing provider onboarding flow. Tenant sign-in routes to the tenant/student portal;
Landlord sign-in resumes landlord setup until a landlord workspace record exists, then routes to that workspace. Landlord
setup adds a profile to the existing login; it does not create another authentication account.
Agents do not self-register and are managed by the platform team. The database role remains the
authorization source. The account menu identifies the signed-in role with a matching icon and portal
link. Account actions return validation errors to the matching form and preserve valid intended
destinations. Both pages provide pending feedback, accessible focus states, and reduced-motion-aware
loading and entrance effects.

## Support and policies

Tenant dashboard → submit a categorized private support request → agency assigns, responds, tracks,
and resolves it → tenant receives status/response updates. Phone, WhatsApp, and email remain
additional channels. The in-platform support flow is confirmed as a target, but the live audit found
no `support_requests` table; persistence is not verified. Terms and Privacy pages are available as
clearly labeled drafts pending operator and legal review.

## Existing provider listing (marketplace baseline)

Provider entry → sign in or create a Landlord login → finish the landlord profile on that same login → property details → photos/facilities/pricing → location → submit for review → admin decision → publish. This records the current marketplace workflow; target annual rent/fee changes are landlord proposals that require De Crown Agency approval and an effective date. Agents are managed by the platform team, not through public signup. Listing forms are not available to guests; public listing information remains viewable without an account.

## Admin verification

Review queue → inspect provider/property evidence → approve, request changes, or reject → verification state → audit record.

## Existing marketplace payout setup (legacy)

Admin reviews verified property providers → searches by provider or subaccount → filters by account status → configures or updates the Paystack subaccount → receives an in-form pending state and a confirmation message.

## Existing provider workspace feedback (marketplace baseline)

Providers and assigned agents scan linked workspace counts → jump to inspection requests or properties → submit updates with visible pending feedback. This is existing marketplace behavior; it does not grant landlord controls over target tenant inventory, room allocation, payment verification, or maintenance. Workspace and payout screens use content-shaped loading skeletons; entry motion and skeleton shimmer are disabled for reduced-motion preferences.

## Anti-bot

Do not put CAPTCHA in front of the entire website.

Use bot protection on abuse-prone actions such as:

- account creation
- repeated enquiry submission
- password recovery
- suspicious traffic patterns

## Required interface states

For asynchronous features, consider:

- loading
- empty
- error
- success
- disabled
- stale/unconfirmed data

## UX principle

Do not force account creation before a student can understand the value of a property. Browsing should remain open; authentication should appear when an action genuinely needs identity or saved state.
