# Design System

## Direction

Editorial, grounded, and student-friendly. Use the De Crown Cottage palette
consistently across public pages and portal shells.

Avoid:

- generic luxury-real-estate styling
- institutional school-portal styling
- decorative UI that hides important information

## Core palette

| Token | Value | Use |
|---|---|---|
| Navy (`--forest`) | `#102A56` | Primary brand, headings, navigation, buttons |
| Blue (`--emerald`) | `#2F5F96` | Secondary emphasis |
| Orange (`--gold`) | `#E8622C` | Calls to action and restrained highlights |
| Yellow | `#F2C572` | Limited emphasis on dark surfaces |
| Sand (`--cream`) | `#F1E9DC` | Warm secondary surfaces |
| Paper (`--paper`) | `#F7F4EC` | Main page background |
| Ink (`--ink`) | `#102A56` | Main text |
| Slate (`--muted`) | `#5C6A7D` | Secondary text |
| Danger (`--danger`) | `#B42318` | Errors and destructive states |
| Border (`--border`) | `#E2DCCF` | Dividers and controls |

Use semantic green, amber, and red status styles for actual status meaning;
brand blue and orange are not substitutes for status colors.

## Principles

- Mobile first.
- Price and availability stay visible.
- Verification labels must correspond to a real verification process.
- Pair Fraunces display headings with Geist interface and body text.
- Every control must be keyboard usable.
- Important text must have sufficient contrast.
- Build reusable components before duplicating page-specific markup.

## Shape

- Prefer compact, clear panels with subtle borders and restrained corner
  rounding; reserve larger radii for image-led cards where they improve
  grouping.
- Keep navigation and action controls easy to identify and keyboard-focusable.
- Prefer whitespace, hierarchy, and typography before decorative effects.

## Student portal and booking

The marketplace opens with an image-led search for university and location.
Explore uses one filter form and shows active filters beside the live results.
The listing filters sit beside the results on desktop and can filter by a
recorded facility. Keep the Save and Compare icons together on the photo,
including when saved status cannot be loaded.
Budget filters and cost sorting use rent plus required fees on the same room
type that matched the search. Residence pages lead with property identity,
photos, and the lowest required annual total. The applicable academic session
is assigned automatically from the property's institution; students do not
select it. Optional fees and visits remain visible on the residence page.

The tenant overview leads with the confirmed stay or the latest relevant room
hold. It links to booking history, saved homes, visits and the tenant's own
support history. Exact-room confirmation requires a matching allocation.

The landlord overview leads with the listing work queue and a separate
summary of listing and details reviews. The registration page tells the
landlord what happens after saving. Agency-managed inventory and pricing
approval remain scoped to the agency workflow.

- Keep student workspaces on explicit routes: overview, bookings, application,
  payments, saved/compare, inspections, and profile/support.
- Keep portal navigation aligned to the reference hierarchy; do not promote
  unrelated legacy routes into primary navigation. When a represented workflow
  lacks a live data service, show the limitation plainly rather than inventing
  records or controls.
- Present booking in this order: choose a real physical room, confirm the
  signed-in student profile and institution, then review the selection.
- Give booking a dedicated progress area and keep occupancy filters in the
  booking journey. Session dates and activation remain in the agency's session
  management tools; students do not choose a session during booking.
- Do not imply that inspection payments confirm room allocation. Preserve
  server-verified room availability and booking status as the source of truth.
- Do not display application or document-upload controls until persistent
  application storage and secure upload handling exist.
