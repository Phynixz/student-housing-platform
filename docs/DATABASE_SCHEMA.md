# Database Schema

> **Reconciliation warning:** This file mixes checked-in migration intent and historic deployed-schema notes. A read-only live audit found migration-ledger drift and differences, including an absent live `support_requests` table, a profile-update policy mismatch, a storage-policy mismatch, and a non-null live `verification_events.admin_user_id`. Do not apply migrations or use this file alone as a live schema snapshot. See [08 — Database Reconciliation](./tenant-portal-architecture/08-database-reconciliation.md) and [01 — Database Architecture](./tenant-portal-architecture/01-database-architecture.md) for audited baseline and target schema.

This document summarizes the first production migration and earlier marketplace schema notes. The
lower sections describe legacy marketplace behavior or checked-in intent, not the approved tenant
booking target. For that target, see the [database architecture](./tenant-portal-architecture/01-database-architecture.md),
[business workflows](./tenant-portal-architecture/03-business-workflows.md), and
[permissions](./tenant-portal-architecture/02-roles-and-permissions.md).

Migration file:

`supabase/migrations/20261025075850_initial_student_housing_schema.sql`

The checked-in migrations also include the marketplace inventory and property-draft RPC contract in
`supabase/migrations/202611030001_align_marketplace_backend.sql`. This migration adds total room
counts and inspection group sizes, then aligns property create/edit RPCs with the server actions and
generated database types.

Support requests and their row-level security policies are defined in
`supabase/migrations/202611040001_add_support_requests.sql`.

Student profile updates and role protection are defined in
`supabase/migrations/202611060001_allow_student_profile_updates.sql`.

The deployed Supabase project also contains tables that are **not** represented by a checked-in
migration in this repository, including `accommodation_payments`, `provider_payment_accounts`, and
`property_agent_assignments`. They are documented here from the generated TypeScript types and the
application queries. This phase deliberately adds no migrations; the application works against the
deployed schema only.

## Why the schema is relational

The product contains relationships that should be enforced by the database:

- one university has many properties
- one provider can manage many properties
- one property has many room types
- one room type can have many required fees
- students can save many properties
- a property can be saved by many students
- students create inspection requests for properties
- providers receive requests for properties they manage
- admins create verification/audit events

Postgres gives us foreign keys, constraints, transactions, indexes, and Row Level Security for these relationships.

## Core tables

### universities

Public lookup table for supported institutions.

Initial seeded institution:

- Kwara State University (KWASU)
- Malete, Kwara, Nigeria

### profiles

Application profile linked one-to-one to `auth.users`.

Important rule:

New users always start as `student`. A browser must never be able to sign itself up as an admin.
The checked-in profile-update migration permits students to update their own name, phone, and
university while protecting profile ID and role; the live audit did not find the matching own-profile
update policy, so this is migration intent and must not be assumed to work in the live database.

### providers

Represents a landlord, agent, or property manager in the existing marketplace.
Provider capabilities described in this section and the mutation-guard notes
below are legacy marketplace behavior, not the approved De Crown target
landlord permissions. See the target
[role matrix](./tenant-portal-architecture/02-roles-and-permissions.md).

A provider starts `unverified`.

Verification is intentionally separate from the normal profile so we can review provider legitimacy independently.

### properties

The main accommodation/listing record.

Important states:

- publication: draft, pending review, published, rejected, archived
- verification: unverified, pending, verified, rejected

Public users can read only `published` properties.

### room_types

Represents the actual type of room being offered. A property may have many rows (for example
single rooms, self-contained rooms, and shared rooms), each with its own rent, capacity, and
availability.

Fields include:

- annual rent
- capacity
- total room count
- available room count
- availability update timestamp

Room type names are unique per property (`unique(property_id, name)`). The public marketplace uses
the cheapest room type as the card's "from" price and filter value while still exposing every room
type on the details page.

We keep room data separate from the property because one lodge may offer multiple room categories.

### property_fees

Stores rent-related fees separately.

This supports the product promise that mandatory costs should be visible and not hidden in vague text.

### property_images

Stores references to files in Supabase Storage.

The live database has a public `property-images` bucket limited to JPEG, PNG, and WebP files up to
4 MiB. The live owner policies differ from the checked-in migration's property-state and path-depth
restrictions. Treat the live bucket as listing-photo-only and reconcile its policies before changing
them. Tenant application documents require a separate private bucket and policy boundary.

Identity/verification evidence must eventually use a private bucket separate from public property photography.

### amenities / property_amenities

Normalized amenity list and the many-to-many relationship between properties and amenities.

### saved_properties

Many-to-many link between signed-in students and properties.

This will replace the current temporary `useState` Save button.

### inspection_requests

Persists student inspection requests. Each request records the room type the student wants to
inspect so the provider knows which availability to check.

Current planned status flow:

`requested → confirmed → completed`

or:

`requested → declined/cancelled`

### property_agent_assignments — existing marketplace behavior

Links a property to a provider agent. One property has at most one active assignment
(`property_id` is unique). Existing policy behavior lets owners manage assignments and assigned
agents access some operational information. For the tenant-portal target, this relationship alone
must not grant De Crown Agency application-review, tenant-document, payment-verification, or
room-allocation rights.

### provider_payment_accounts

Legacy marketplace structure: stores the Paystack subaccount an admin configures for a provider,
one row per provider. Do not assume it governs the target booking payment or settlement model;
F-08 remains deferred.

### accommodation_payments — existing legacy marketplace behavior

Records Paystack checkout attempts linked to completed inspections in the existing marketplace
workflow. This is legacy behavior, not the target annual-obligation workflow. Separate
`reservations`, `tenancies`, `leases`, `deposits`, or annual-obligation tables do not exist in the
audited live schema.

Key fields include `student_user_id`, `inspection_request_id`, `property_id`, `room_type_id`,
`provider_id`, `reference`, `amount_kobo`, `status`, `checkout_url`, `paid_at`, and `verified_at`.

When a payment is first verified, the application decrements the selected `room_types.available_count`
once and updates `availability_updated_at`. The decrement is guarded by a `status=neq.paid` update so
webhook retries and duplicate verification cannot double-count a payment.

The description above is the existing inspection-linked application workflow, not the target tenant
booking model. The target reserves an individual physical room before checkout, uses a five-minute
pre-payment initiation window, and automatically confirms that reserved room after verified
payment. Preserve legacy rows and do not infer new target tables are deployed.

### reports

Student/user reports about suspicious or inaccurate listings.

### support_requests (checked-in migration only)

The checked-in migration and generated types define authenticated student/provider questions for
the support queue. The live audit found no `support_requests` table, so the described functionality
must not be treated as deployed until reconciled and authorized.

### verification_events

Admin audit history for provider/property verification actions.

## Security model

Every user-facing table has Row Level Security enabled.

### Anonymous users

Can read:

- universities
- amenities
- published properties
- room/fee/image/amenity information belonging to published properties

Cannot:

- create or edit properties
- save properties
- submit authenticated inspection requests
- view private user data

### Students/authenticated users

The permissions below describe the legacy marketplace model. Tenant target permissions are defined
in the linked target matrix above.

Can:

- read their own profile
- save/remove published properties
- read their own saved properties
- create inspection requests for published properties
- read their own inspection requests
- start and read their own accommodation payments after a completed inspection
- submit reports

### Providers

Can additionally:

- create a provider application/profile for themselves
- read their own provider record
- create draft properties
- manage child room/fee/image/amenity records for properties they own
- read/update inspection requests for properties they manage
- read accommodation payments for their own properties
- read their own payout account summary

`accommodation_payments` and `provider_payment_accounts` are not readable by anonymous users.

### Admins

Can:

- manage listing publication/verification
- manage reports
- manage inspection requests
- write verification audit events
- inspect protected operational records

## Important security rule

Authentication answers:

**Who is the user?**

RLS answers:

**Which rows may that user read or modify?**

The UI is not a security boundary.

Hiding an Admin button does not prevent a malicious request. Database policies must enforce the rule.

## Security-definer functions

The migration uses helper functions in a non-exposed `private` schema for admin/provider checks.

Every security-definer helper:

- sets `search_path = ''`
- schema-qualifies relations
- has execution revoked from roles that do not need it

This follows Supabase guidance for safer security-definer functions.

## What is not implemented yet

The live audit found no target tenant booking structures, including:

- academic-session configuration
- landlord pricing proposal/agency approval history
- individual physical-room inventory and reservation/hold history
- tenant applications, confirmed stays, or session payment obligations
- tenant support requests (the checked-in migration exists, but live table is absent)
- comprehensive tenant/landlord/agency audit-event records and access logs

The existing verified inspection-linked payment remains a legacy marketplace record, not the
target room-booking truth. Any new structures require the reconciliation and implementation gates
in [08 — Database Reconciliation](./tenant-portal-architecture/08-database-reconciliation.md).


## Mutation guards

RLS controls which rows a user can reach, but some rows contain sensitive workflow fields that need an additional rule.

### Property review fields

The following describes legacy marketplace policy behavior only. For the De
Crown target, landlords may propose pricing but do not create/edit physical
rooms, independently change availability, allocate tenants, or publish
unapproved prices/fees; De Crown Agency controls those operations. See the
[target workflows](./tenant-portal-architecture/03-business-workflows.md).

Legacy providers may edit content on properties they own, but they cannot arbitrarily change:

- `provider_id`
- `verification_status`
- `publication_status`
- `published_at`

A database trigger allows only the defined provider transition into review:

`draft/rejected → pending_review`

with:

`unverified/rejected → pending`

Final verification/publication remains an admin responsibility.

### Inspection request identity

A provider can update the workflow status of an inspection request for a property they manage.

A provider cannot rewrite:

- the student user
- the property
- the selected room type
- preferred date
- phone number
- occupant group size
- note

This prevents a provider from changing the meaning of a student's original request.

Students can reschedule or cancel only their own active requests. Providers may confirm or decline
requested inspections, then complete or decline confirmed inspections. These transitions are
enforced by the database trigger as well as the application actions.


## Atomic property draft creation

The live database exposes `public.create_property_draft(...)` for authenticated providers.

The function is:

- `SECURITY INVOKER`
- executable by `authenticated`
- not executable by `anon`
- protected by the existing table RLS policies

It creates, in one Postgres transaction:

1. a draft property
2. its first room type
3. required fee rows
4. selected property amenities

If one insert fails, the transaction fails instead of leaving a partially created listing.

The provider ID is derived from the authenticated user through the protected provider lookup; it is not trusted from browser input.
