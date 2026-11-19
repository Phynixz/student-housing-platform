# Product Specification

> **Tenant portal target:** The [founder specification](./DE_CROWN_FOUNDER_DECISIONS_ARCHITECTURE_SPEC.md) is authoritative for confirmed decisions; the [architecture pack](./tenant-portal-architecture/01-database-architecture.md) translates them into a target design. Existing marketplace milestones below describe legacy implementation, not target booking/payment behavior.

## Vision

Build a trusted student-accommodation marketplace and management platform that helps students discover legitimate housing near universities, understand total costs, request inspections, and communicate with property providers.

## Working promise

**Find a student home you can trust — with clear prices, real availability, and useful property information.**

## Initial market

- Begin with KWASU / Malete.
- Keep the product architecture ready for more universities and cities later.
- Never imply university endorsement without formal approval.

## Core users

### Students

Need to compare accommodation by price, location, room type, facilities, availability, and trust signals.

### Tenants

Students use the tenant portal to manage multiple applications, reserve an individual physical room,
pay once for an academic session, view verified receipts, request support, and see their active
accommodation. Successful server verification automatically confirms the reserved room and
activates the session stay. Property discovery remains public and does not require registration.

### Landlords / property providers

Landlords receive property-level performance, financial reporting and basic occupant oversight, but
not operational controls. De Crown Agency centrally manages inventory and operations; provider-agent
relationships do not independently grant agency authority.

### Platform administrators

Need to review listings, manage verification states, handle reports, and keep marketplace information useful.

## MVP scope

- Home page
- Explore/search properties
- Property details
- Inspection/interest request
- Authentication
- Provider onboarding
- List a property
- Provider management
- Admin verification
- Terms and privacy
- Report/support flow
- Multiple tenant applications and an open pre-payment eligibility-gate decision
- Academic-session pricing, full payment history, and individual-room reservation/automatic confirmation
- Agency-managed physical inventory and landlord property-level oversight
- Tenant support and progressive document collection

Agreement signing and agreement upload are excluded from the tenant MVP and are not prerequisites
for annual payment. Accommodation charges are one full payment per academic session; do not introduce
monthly billing or instalments. F-08 settlement and F-09 cancellation/refund remain deferred and block
financial implementation.

## What the MVP must prove

1. Students are willing to discover and compare accommodation digitally.
2. Clear pricing, facilities, location, and availability improve decision-making.
3. Providers are willing to submit accurate property information and maintain availability.
4. Inspection or interest requests can create a measurable conversion funnel.
5. The platform can create a realistic path toward revenue after user value is proven.

## Build roadmap

### M0 — Foundation
**Status: implemented**

- product docs
- design system
- Next.js/TypeScript project shell
- CI quality checks

### M1 — Homepage
**Status: implemented**

- search entry
- trust messaging
- featured property cards
- responsive/sticky navigation
- provider CTA

### M2 — Explore/search
**Status: implemented with live published-property data**

- location filter
- budget filter
- room-type filter
- URL-based search state
- empty-results state

### M3 — Property details
**Status: implemented with live published-property data**

- dynamic `/properties/[slug]` route
- property overview
- facilities/utilities
- required fee breakdown
- availability timestamp
- trust-status explanation
- Suspense boundary for request-time route data

### M4 — Backend/data foundation
**Status: implemented**

- live Supabase project
- Postgres schema and migrations
- RLS and least-privilege grants
- generated database TypeScript types
- public university lookup from Supabase
- security advisor: zero findings after schema/auth migrations

### M5 — Authentication and provider identity
**Status: implemented foundation**

- email/password sign-up
- email/password sign-in
- password recovery and reset
- HTTP-only session cookies
- protected provider routes
- refresh-token flow for protected routes
- provider onboarding
- automatic student → provider role sync
- provider workspace

### M6 — Real property submission
**Status: implemented foundation**

- authenticated draft property form
- atomic property + first room type creation
- additional room types with independent rent, capacity, availability, and fees
- required fee entry per room type
- amenities
- room availability per room type
- provider draft list
- live-listing editing for details, rooms, fees, and amenities
- submit property for review with readiness validation

These are existing marketplace capabilities. In the target landlord oversight model, annual rent
and applicable property-fee changes are proposals that De Crown Agency must approve with an
effective date; tenant bookings use an immutable snapshot of approved pricing.

### M7 — Real marketplace data + inspection requests (existing marketplace baseline)
**Status: implemented in application code; verify against the deployed database**

- public Explore and property details use published Postgres properties
- every room type is shown with its own rent, capacity, availability, and fees
- inspection requests persist, reference the chosen room type, and have student/provider status flows
- student saved homes persist and can be compared
- student portal profile, saved-home, and inspection activity
- legacy marketplace payment checkout is inspection-linked; it is not the target room-reservation and academic-session booking workflow
- provider workspace shows verified payments, pending checkouts, and payout readiness
- the live schema has no target session, individual-room reservation, or tenant booking structures;
  verified legacy payments are not the target booking truth

### M8 — Verification and moderation
**Status: implemented foundation; requires workflow testing**

- admin roles
- provider/property review
- publish/reject actions
- reporting
- audit history
- admin operations overview with linked moderation, support, and payout queues

### Supporting pages and requests
**Status: UI/code exists; live support persistence is unverified**

- Support request form and admin queue code; live `support_requests` table is absent
- Terms and privacy draft pages (not final legal documents)
- Footer links to support, terms, and privacy

### Tenant portal target roadmap

The target sequence is: schema reconciliation → guest browse/identity → per-university sessions,
approved pricing and verified physical inventory → applications/progressive documents/support →
atomic five-minute room reservation → (after F-08/F-09 approval) full-session payment and server
verification → automatic room confirmation/activation → renewal and operations. See
[09 — Implementation Roadmap](./tenant-portal-architecture/09-implementation-roadmap.md).

### Existing marketplace launch checklist

- dedicated reservation/tenancy records and room holds if the product needs them
- property photo Storage buckets and policies for live listings
- analytics
- performance
- accessibility review
- security review
- monitoring
- deployment
- real pilot with Malete properties

Before public launch, confirm the operator/legal identity, applicable privacy law,
retention/deletion practices, payment/refund terms, email delivery, storage policies,
and production monitoring. The legal pages must be reviewed and finalized first.
