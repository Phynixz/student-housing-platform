# Implementation changelog

This log records the student and admin portal improvements in the order they
were implemented and committed.

## Atomic listing review

- Added `202612130001_atomic_listing_review.sql` to record provider verification
  and listing approval/rejection with their audit events in one database
  transaction. It narrowly permits the review operation through the existing
  property-update guard.
- Connected the admin actions to the new operation. They require the migration;
  deploy the database change before deploying these actions.
- Ran 23 rollback-only database checks covering permissions, review rules, and
  audit failures against the confirmed development project
  `vucekwajkvrlcxzpqolc`. Applied and recorded only this migration there.
  The database tool labels this project production; the owner identified it as
  development and explicitly approved the migration.

No existing listings were approved or published. Other environments still
require separate authorization, schema reconciliation, and testing before
applying the migration. Do not apply an unreconciled migration chain.

## 1. Student portal foundation

- Added authenticated student profile editing for name, phone number, and
  university; email remains read-only.
- Added server-side validation and a database policy that limits profile
  updates to the signed-in user. A trigger protects profile identity and role,
  and the database grant is limited to the editable columns.
- Updated the portal to focus on profile details, saved homes, and inspection
  activity. Payment checkout and payment history are not presented in this
  portal flow.
- Clarified that an inspection is not a confirmed tenancy or room reservation.
- Added a more descriptive loading state and updated the student dashboard
  data query and product documentation.

The profile migration has not been applied to a Supabase database. The
reservation and gateway-payment workflows remain deferred.

## 2. Admin operations workspace

- Reframed the review queue as the admin operations home and added linked queue
  summaries for provider verification, property review, reports, and support.
- Added shared navigation between review queues and payout setup, including
  direct links to each moderation lane.
- Added pending-state feedback to moderation and support actions, accessible
  loading feedback for the admin review page, and separate error alerts for
  rejected or stale review actions.
- Clarified that provider payout setup does not mean student checkout or room
  reservations are available.
- Updated the product roadmap to reflect the admin workspace foundation.

Payout configuration remains separate from reservation checkout. No payment
gateway or reservation behavior was implemented in this work.

## 3. Signup email confirmation hardening

- Confirmation and recovery links now fall back to the request origin when
  `NEXT_PUBLIC_SITE_URL` is not configured, so preview deployments do not build
  links to an unrelated host.
- Auth hashes that arrive on the app root are forwarded to `/auth/confirm` or
  `/auth/recover` instead of being ignored. This recovers the flow when Supabase
  falls back to the project Site URL.
- The confirmation endpoint now reports the account type, so a link without a
  `next` destination still routes landlords to onboarding and tenants to their
  account.
- Signup checks the Supabase auth settings before creating an account and
  refuses to continue when signups are disabled or email auto-confirmation is
  on, preventing unverified accounts from being created.
- Local Supabase config now requires email confirmation and allow-lists the
  localhost app origins.

The hosted Supabase project still needs its **Site URL** and **Redirect URLs**
updated in the dashboard. That setting cannot be changed from the repository.

## 4. Landlord multi-room platform and accommodation payments

- Replaced the single-room provider draft flow with repeatable room types. Each room type has its
  own name, annual rent, capacity, total count, available count, and fee list.
- Added a full provider editor for draft, rejected, and published listings. Content, rooms, fees,
  and amenities can be edited live; photo upload/removal stays locked on published listings while
  cover reordering remains available.
- Added submit-for-review readiness validation covering ownership, description length, room count,
  rent/capacity/availability, fees, and photos.
- Added provider workspace analytics: portfolio room totals, availability, occupancy, listing
  readiness, and inspection status filters.
- Added verified platform agent assignment and removal per property, with agent-scoped workspaces.
- Added provider settings for contact name and phone. Public provider name, verification, and
  Paystack subaccount setup remain admin-controlled.
- Added student accommodation payments after a completed inspection. Starting checkout requires an
  available room and an active provider payout account; verification records the Paystack reference
  and decrements the room type's availability once.
- Added student payment history, resume-checkout, and verified-payment states, plus a provider
  payments/payouts summary.
- Updated the public marketplace to show every room type, a from-price card, per-room fee breakdowns,
  room-type inspection selection, and a fully-occupied state.
- Documented that the deployed schema has no reservation/tenancy/lease tables; a verified
  `accommodation_payments` record is the current room-securing record.
- No database migrations were added in this phase.

## 5. Agency property detail review

- Extended the agency review dashboard to filter submitted applications by
  pending, approved, changes-requested, and rejected status, with paging through
  older submissions.
- Added review-decision history with reviewer, timestamp, and feedback, while
  retaining the current decision and approved-photo publication retry.
- Kept staged photographs private and served them only through the
  authenticated agency photo route; unapproved files are not published.
- Reused the existing property-detail submission migration and review-event
  table. The migration remains unapplied and requires the documented isolated
  testing and policy reconciliation before production use.

## 6. Landlord submission form restoration

- Restored the original grouped amenity checklist, individual checkboxes, and
  select-all/clear-all control without changing amenity catalogue records or
  IDs.
- Restored room-type, proposed annual rent, and required-fee inputs as
  agency-reviewed proposals. Landlords do not enter room counts, availability,
  or allocation.
- New property registration now saves its initial details, amenity selection,
  and pricing proposals atomically into the existing detail-review workflow.
  Draft editing and resubmission preserve the same selected amenity IDs and
  proposals.
- Added an additive migration for proposal fields and secure save functions;
  it has not been applied. Agency approval continues applying selected
  amenities to the property catalogue used by public listings.

## Validation

- `npm run lint`
- `npx tsc --noEmit`
- `npm run build`
- `git diff --check`

The full test suite remains deferred.
