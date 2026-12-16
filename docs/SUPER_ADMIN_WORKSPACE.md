# Super-admin workspace

The agency dashboard links to open decisions and exceptions. The property register covers publication and verification across property records. Listing reviews handle provider verification, publication decisions and property detail submissions. Sessions and rooms share the inventory workspace. Support cases, reported listings and moderation events share Operations. Checkout attempts, exact allocations and provider account setup share Payments.

Approving property details does not publish the listing. The landlord must submit the listing separately, with a description of at least 20 characters and at least one listing photo, for the agency's publication review. Approved detail photos awaiting publication must be completed by the agency.

The listing review checks those description and photo requirements again before publication. If either is missing, return the listing with feedback for correction. A published listing without a room type is not discoverable by students; physical room availability remains a separate agency-managed step.

The property register opens the evidence for a published listing. Its Disable listing control is unavailable until the agency backend supports an audited published-to-unpublished transition. The existing atomic review operation accepts decisions on pending listings.

## Implemented surfaces

| Area | What the application supports | Data boundary |
| --- | --- | --- |
| Property register and listing reviews | Search property, area, institution and named provider. Filter the register by publication state. Inspect individual listing evidence, verify providers, publish or reject a listing, and approve, return or reject proposed property details. | The listing row shows its last update because the listing record has no dedicated submission timestamp. Detail submissions have a submitted date and their own decision history. A published state alone does not establish bookability. The register shows up to 1,000 results and discloses when more exist. |
| Sessions and rooms | Per-university sessions, dates and status. Physical room registration, occupancy arrangement, maximum occupancy, features, verification and operational status. | Verified capacity is a limit. Actual session occupancy depends on holds and allocations. |
| Students and landlords | Checkout evidence links a student to a room and academic session. The property register links providers to properties. Provider verification and payout-account setup use their existing controls. | Separate student and landlord directories, private applications and operational document access require purpose-specific reads and access policy. The application route remains owned by the application workflow. |
| Bookings and payments | The existing exact-room checkout queue shows pending and failed attempts, verified outcomes, booking state and the matched automatic allocation. Exceptions lead to the existing reconciliation action. | The queue includes checkouts. A reservation that never starts checkout needs a separate read. Allocation remains automatic and bound to the original room and slot. Verified payment and confirmed allocation remain distinct. |
| Support and property reports | Active queues with search, status filters and expandable case details. Existing actions move cases into review or progress, resolve them or dismiss them. | Current support rows do not expose an assigned staff member, message thread or resolution history. Availability depends on the configured support table. |
| Moderation history | Operations shows the latest 20 recorded provider and listing verification events. The property-detail reviewer shows per-submission review history and feedback. | The existing events cover specific moderation actions. Legacy environment-admin records may lack an attributable staff identity. |

## Follow-up assessment

| Capability | Assessment and dependency |
| --- | --- |
| Administrative audit trail | Existing moderation events are usable today. Agency-wide coverage needs an authorized event read model, consistent actor attribution and decisions on access, taxonomy and retention. |
| Advanced property, landlord and student search | Property and provider-name filters work on the loaded register and active queues. Indexed, server-side search and independent account directories need scoped reads and rules for sensitive fields. |
| Property performance reports | Existing listing state and room records support counts. Performance reporting needs agreed measures and an authorized aggregate data source. |
| Room occupancy reports | Capacity and exact allocations exist. A complete report needs room-slot totals by session and a read that separates held, occupied and unavailable slots. |
| Operational exception monitoring | Open reports, support, capacity checks and checkout exceptions are visible. Continuous monitoring needs coverage for pre-checkout holds, retry history and approved escalation rules. |
| Payment reconciliation visibility | Available through the existing exact-room read and retry. Reversal, settlement and refunds remain subject to founder decisions F-08 and F-09. |
| Exportable reports | Needs approved columns, access controls, redaction, audit and retention rules. |
| Notification centre | Dashboard queues show outstanding work. Persisted notifications need a delivery and acknowledgment model with agreed recipients and triggers. |
| Administrative activity history | Implemented for moderation events and property detail decisions. Session, room, support, payment and administrative access history require the broader attributed audit read. |
| Review turnaround monitoring | Detail submission and review timestamps can support elapsed-time reporting. Listing turnaround needs a reliable submission timestamp. Team targets and escalation thresholds require an operating decision. |

## Documentation basis

- [Project README](../README.md), [founder decisions](DE_CROWN_FOUNDER_DECISIONS_ARCHITECTURE_SPEC.md), [target architecture](architecture/DE_CROWN_TARGET_ARCHITECTURE.md) and [architecture background](ARCHITECTURE.md)
- [Roles and permissions](tenant-portal-architecture/02-roles-and-permissions.md), [workflows](tenant-portal-architecture/03-business-workflows.md), [frontend](tenant-portal-architecture/04-frontend-architecture.md), [backend](tenant-portal-architecture/05-backend-architecture.md), [roadmap](tenant-portal-architecture/09-implementation-roadmap.md) and [open decisions](tenant-portal-architecture/10-decisions-and-open-questions.md)
- [Landlord portal](LANDLORD_PORTAL_DESIGN.md), [product specification](PRODUCT_SPEC.md), [user flows](UX_FLOWS.md), [decision log](DECISION_LOG.md), [design system](DESIGN_SYSTEM.md) and [design fidelity audit](design-fidelity-audit.md)

This assessment is based on repository code and documented contracts. Deployment and live data availability require separate verification.
