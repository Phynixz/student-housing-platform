# Student Housing Platform Documentation

This folder is the project's living source of truth.

Read in this order for the existing marketplace baseline:

1. `PRODUCT_SPEC.md`
2. `ARCHITECTURE.md`
3. `LEARNING_GUIDE.md`
4. `UX_FLOWS.md`
5. `DESIGN_SYSTEM.md`
6. `CONTENT_LIBRARY.md`
7. `ASSET_REGISTER.md`
8. `COMPONENT_INVENTORY.md`
9. `DECISION_LOG.md`

## De Crown tenant architecture

The ten-document target architecture lives in `tenant-portal-architecture/`; use it together with
the authoritative [Founder Decisions & Architecture Specification](./DE_CROWN_FOUNDER_DECISIONS_ARCHITECTURE_SPEC.md).
The founder specification takes precedence for confirmed business decisions. The architecture pack
distinguishes confirmed requirements from provisional, deferred, and open items.

1. [Database Architecture](./tenant-portal-architecture/01-database-architecture.md)
2. [Roles and Permissions](./tenant-portal-architecture/02-roles-and-permissions.md)
3. [Business Workflows](./tenant-portal-architecture/03-business-workflows.md)
4. [Frontend Architecture](./tenant-portal-architecture/04-frontend-architecture.md)
5. [Backend Architecture](./tenant-portal-architecture/05-backend-architecture.md)
6. [Project and File Structure](./tenant-portal-architecture/06-project-structure.md)
7. [Founder and Co-founder Ownership](./tenant-portal-architecture/07-team-ownership.md)
8. [Database Reconciliation](./tenant-portal-architecture/08-database-reconciliation.md)
9. [Implementation Roadmap](./tenant-portal-architecture/09-implementation-roadmap.md)
10. [Decisions and Open Questions](./tenant-portal-architecture/10-decisions-and-open-questions.md)

The architecture documents define the **target**, not deployed behavior. Existing general docs
record marketplace implementation and legacy inspection-linked payments. The target uses academic
sessions, pre-payment physical-room reservation, server-verified payment, automatic confirmation and
activation, and centralized agency operations. Never infer that a proposed table, migration, or
feature is live. F-08 settlement and F-09 cancellation/refund remain deferred and block financial
implementation. No implementation or production changes are authorized by this documentation.

## Working rule

When UI, copy, assets, architecture, or product behavior changes, update the relevant document during the same work session.

## Current build stage

The project has moved beyond a static landing page.

Implemented flows now include:

- homepage
- property search entry
- Explore filtering
- property cards
- dynamic property details
- transparent fee breakdown
- save-button state
- responsive mobile menu
- inspection-request UI
- password recovery and reset
- support-request form and admin queue code (live `support_requests` table is absent per the audit)
- draft Terms and Privacy pages

The public marketplace and student/provider actions are connected to Supabase. Before future
database work, reconcile the live catalog and migration ledger; do not apply the unchecked-in
migration set as a chain. Storage policies and legal documents also require review before launch.
