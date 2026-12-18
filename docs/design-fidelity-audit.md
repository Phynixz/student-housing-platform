# Phase 1 Design-Fidelity Audit

## Scope and method

This audit compares the `de-crown-cottage` prototype with the live Next.js
application across route hierarchy, navigation, student journey, layouts, and
interactions. The prototype specifies the intended experience; its localStorage
state, seeded records, demo sign-in controls, and simulated payment actions are
not production behavior.

The current homepage was opened in the running application. Other comparisons
below are based on the live route/component markup and the corresponding
prototype source. The prototype could not be started because its Vite package
dependencies are not installed; no dependencies were installed and the
reference project was left unchanged.

## Baseline discrepancy matrix

| Surface | Reference design | Live application before remaining corrections | Finding and safe boundary |
|---|---|---|---|
| Shared public header | Compact wordmark, four links with active underline, role-aware action, and a mobile navigation drawer. | Brand and links are present, but links have no active-route state; mobile public links are nested inside the account-control menu rather than a dedicated navigation drawer. | Partial match. Add active and mobile navigation while retaining the existing authenticated account controls. |
| Shared public footer | Dark editorial directory with discovery, support, role, and standards links. | Dark footer and useful links are present, but the design differs in hierarchy and omits the prototype's unverified office locations/hours and role shortcuts. | Partial match. Improve the directory layout, but keep only real routes, verified contact details, and accurate operational claims. |
| Design tokens | Fraunces/Geist pairing; navy `#102A56`, orange `#E8622C`, paper `#F7F4EC`, sand `#F1E9DC`. | These values are scoped for several experiences, while root tokens and the existing design-system document still describe the earlier green/gold palette. | Partial match. Make the current design system consistent without changing semantic status colors or contrast requirements. |
| Home (`/`) | Split editorial/photo hero; two-field institution and area search; four trust notes; featured property cards; four-step explanation beside campus discovery. | Hero has a three-field form and benefit list. The trust notes are replaced by a separate safety section, and booking guidance has three steps with no campus-discovery panel. | Major visual mismatch. Reuse real university/listing data and search parameters; do not claim checkout, allocation, or guarantees that are not available. |
| Explore (`/explore`) | Filter rail and mobile filter drawer with a two-column property-card result grid. | Filters and mobile disclosure exist, but results render as a single column of horizontal cards. | Partial match. Restore the reference card density while retaining every live filter and server-backed result. |
| Property detail (`/properties/[slug]`) | Photo gallery, property facts, exact-room cards, sticky annual-cost panel, and inspection request. | The same major information groups and sticky panel exist, with live session and inventory checks. | Close structural match. Refine card/surface styling only; retain warnings, session-specific capacity checks, and server-side hold validation. |
| Booking (`/book`) | Three visually grouped stages with room selection, student details, and review/hold. | The live flow exposes six logical substeps and uses a dark banner/progress strip. | Partial visual match; the additional live steps are valid. Group them into the reference's three visual stages only if the underlying step/query behavior remains unchanged. |
| Booking status (`/book/status/...`) | Clear state summary and next action; prototype also simulates payment/allocation states. | Live status shows authoritative booking state and a hold timer, without a real exact-room checkout. | Intentional behavior divergence. Match the status-page hierarchy, but do not add simulated payment, allocation, or success states. |
| Authentication (`/login`, `/signup`, recovery) | Form-led two-column layout with a dark supporting panel. The prototype panel offers demo role sign-in. | Real authentication is present in a two-column shell, but the dark story panel and form are reversed from the reference. | Partial match. Align the composition and replace demo shortcuts with accurate help/discovery links; preserve Supabase auth and role boundaries. |
| Student account (`/account`) | Dedicated portal shell with a sidebar, account header, and route-specific workspace content. | Public header/footer surround one long dashboard with anchor navigation. | Major visual mismatch. Use a student portal shell for the existing account sections only; do not add prototype-only application/payment screens or alter account actions. |
| Landlord portal (`/provider/...`) | Light sidebar, grouped navigation, top bar, and focused workspace. | A fully functional portal shell exists with a dark sidebar and mobile drawer. | Partial visual mismatch. Align the shell to the light reference while retaining current routes, read-only boundaries, and sign-out. |
| Agency workspace (`/admin/...`) | Dark sidebar and top bar for agency operations. Prototype includes overview, applications, and operations screens. | A horizontal header exposes reviews, inventory, and payout setup. There is no live `/admin` overview, `/admin/applications`, or `/admin/operations` page. | Major shell mismatch plus route gaps. Restyle only the three live workspaces and their real review anchors. Record absent prototype pages; do not create fake admin capabilities. |
| Support and FAQ (`/support`, `/faq`) | Clear contact form and grouped help content. | Support uses the real server action, verified support email, privacy guidance, and authenticated submission; FAQ uses grouped expandable answers. | Functional content should prevail. Refine the layout to the reference hierarchy without copying local-storage tickets or unsupported contact claims. |

## Non-portable prototype behavior

- The prototype's seeded users, listings, room counts, and local-storage records
  are not application data.
- Its quick-role sign-in buttons and state-reset controls are demo-only.
- Its payment, automatic-allocation, and simulated failure controls do not
  represent the live exact-room booking flow.
- Layout and visual treatments may be adapted, but authentication, data access,
  permissions, routes, server actions, and truthful status copy remain owned by
  the Next.js application.

## Resolution tracking

This matrix records the pre-correction baseline. The implementation outcome is:

| Surface | Outcome |
|---|---|
| Shared public header/footer, home, and Explore | Updated in the live app with active/mobile navigation, truthful copy, real links, and denser property cards. |
| Design tokens | Root tokens and this document now use the De Crown Cottage navy, orange, sand, paper, and slate palette. Semantic status colors remain distinct. |
| Booking | The live selection still uses real institution, session, property, and physical-room inventory. The student-details gate now sits between exact-room selection and review, with a profile-institution check; the three-stage indicator follows that sequence. No mock application, payment, or allocation behavior was added. |
| Authentication | The live form now leads the desktop and mobile composition, with the supporting story panel alongside it on desktop. Supabase flows and role boundaries are unchanged. |
| Student account | `/account` now uses a responsive portal shell with route-specific workspaces for bookings, application status, payments, saved/compare, inspections, and profile/support. Navigation matches the reference sections without a duplicate Support destination; existing account queries, actions, and role redirects are preserved. Application uploads remain unavailable because there is no persisted application or secure document-storage integration. |
| Landlord portal | The responsive light sidebar now follows the reference's six primary destinations. Performance links to the existing live reports route; other real routes remain available without expanding the designed primary navigation. The read-only boundary and sign-out remain unchanged. |
| Admin workspaces | The responsive dark sidebar now follows the reference hierarchy. `/admin` summarizes live review, inventory, and support data; `/admin/operations` uses existing report/support queues and their existing server actions. `/admin/applications` explains that student application records and secure document review are not connected, without sample data or simulated actions. `/admin/payments` remains payout setup only; booking/payment verification and room allocation are not added to the admin workspace. |
| Property detail, booking status, support, and FAQ | Existing live behavior remains authoritative; no prototype-only checkout, allocation, or contact claims were introduced. |

Desktop sign-in and the mobile booking stage layout were visually checked in the
live app. The account, landlord, and admin shells require authenticated
sessions, so their visual behavior was not verified in-browser during this
pass.
