# 6. Project and File Structure

The structure is an incremental target, not a file-move instruction. `[existing]` marks current patterns/files; `[new]` marks proposals. Retain the current Next.js App Router, `src/lib/data`, Supabase REST/auth, and component conventions. Do not add a separate backend service.

```text
src/
  app/
    page.tsx                                  [existing] public home
    explore/page.tsx                          [existing] public browse
    properties/[slug]/page.tsx                [existing] public detail
    login/ signup/ auth/                      [existing] authentication
    tenant/
      (portal)/
        layout.tsx                            [new] student session gate and tenant shell
        page.tsx                              [new] contextual dashboard
        applications/[applicationId]/page.tsx [new] multiple own applications
        bookings/page.tsx                     [new] holds and confirmed bookings
        accommodation/page.tsx                [new] active session/room
        payments/page.tsx                     [new] full annual session payments/history
        support/page.tsx                      [new] support requests/messages
        maintenance/page.tsx                  [new] tenant issue reporting
    provider/(portal)/                        [existing] landlord property oversight
    agency/
      (portal)/
        layout.tsx                            [new] owner/trusted-admin gate
        page.tsx                              [new] agency operations
        sessions/page.tsx                     [new] university session dates
        pricing/page.tsx                      [new] landlord proposals and decisions
        rooms/page.tsx                        [new] individual physical-room inventory
        reservations/page.tsx                 [new] holds, pending and exception queue
        support/page.tsx                      [new] assignment/responses/resolution
        maintenance/page.tsx                  [new] agency coordination
    admin/                                     [existing] retain/moderate or migrate deliberately
    api/
      tenant/.../route.ts                     [new where API contracts need handlers]
      agency/.../route.ts                     [new where API contracts need handlers]
      webhooks/paystack/route.ts               [new after financial decisions]
  components/
    tenant/                                    [new] applications, room booking, sessions, support
    agency/                                    [new] pricing, inventory, reservation, operations
    landlord/                                  [new or existing provider components] read-only oversight
    portal/                                    [existing] shared portal primitives
    payments/                                  [existing] reuse only after F-08/F-09 approval
  lib/
    data/
      tenant-applications.ts                  [new]
      tenant-bookings.ts                      [new] room reservation and session status
      tenant-accommodation.ts                 [new]
      tenant-support.ts                       [new]
      academic-sessions.ts                    [new]
      approved-pricing.ts                     [new]
      physical-rooms.ts                       [new]
      agency-reservations.ts                  [new]
      landlord-oversight.ts                   [new] property scoped
      document-metadata.ts                    [new]
      audit-events.ts                         [new] controlled audit access
      accommodation-payments.ts               [existing legacy adapter]
      support.ts                              [existing code; live table absent per audit]
    services/
      applications.ts                         [new]
      academic-sessions.ts                    [new]
      pricing.ts                              [new]
      room-reservations.ts                    [new] atomic holds and expiry
      payment-verification.ts                 [new/evolve existing; blocked on F-08/F-09]
      booking-activation.ts                   [new] verified payment allocates exact held room/slot; idempotent recovery
      documents.ts                            [new] access/retention auditing
      audit.ts                                [new] transition and access events
      support.ts                              [new]
      maintenance.ts                          [new]
      renewals.ts                             [new]
      notifications.ts                        [new]
    payments/
      paystack.ts                            [existing]
      verification.ts                        [existing legacy flow; preserve until reconciled]
    supabase/
      auth-server.ts                         [existing]
      authenticated-rest.ts                  [existing]
      public-rest.ts                         [existing]
      secret-rest.ts                         [existing server-only]
  types/
    database.ts                              [existing generated; regenerate from verified schema]
    booking.ts                               [new domain types]
    agency.ts                                [new domain types]
supabase/
  migrations/                                [only after explicit approval and reconciliation]
  tests/                                     [new RLS, room contention, holds, payment idempotency]
docs/
  tenant-portal-architecture/                [ten-document architecture pack]
  DE_CROWN_FOUNDER_DECISIONS_ARCHITECTURE_SPEC.md [founder authority]
```

`(portal)` is a Next.js route group and does not appear in the URL. Routes shown here are logical targets; preserve existing deep links and avoid moving unrelated files.

## Dependency direction

```text
Page / Route Handler / Server Action
          ↓
Domain service (actor authorization + validation + transaction orchestration)
          ↓
Data module / Supabase client (user-scoped by default)
          ↓
Postgres constraints + RLS / private Storage policies
```

Presentation components do not query Supabase directly. Domain services do not depend on React. Payment integration is server-only. Exact-room reservation and automatic payment-confirmation allocation use a transaction/RPC so concurrent clients cannot exceed a private/shared room's session-overlapping capacity or create duplicate allocations.

## Naming and ownership boundaries

- `components/tenant`, `components/agency`, and `components/landlord` are presentation.
- `lib/data/*` owns typed reads/writes; `lib/services/*` owns state transitions and invariants.
- Keep current `lib/data` modules in place until new domain modules are justified; do not refactor unrelated code.
- Generated `database.ts` is regenerated only after verified, approved schema changes; never hand-edit it to simulate deployment.
- Audit-event writes are centralized and server-only; access-control rules prevent silent event edits.
- Every new module should link to the corresponding workflow, permission rule, and unresolved founder decision.
