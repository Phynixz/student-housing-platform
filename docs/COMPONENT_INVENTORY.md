# Component Inventory

This inventory describes existing marketplace UI and provider components; it
does not define the approved De Crown target landlord permissions. In the
target, De Crown Agency controls physical-room inventory, availability, and
allocation, while landlords have property-level oversight and may propose
pricing for agency approval.

| Component | Responsibility | Initial page | States |
|---|---|---|---|
| SiteHeader | Brand, desktop navigation, auth actions | Multiple | desktop |
| MobileMenu | Mobile navigation toggle and links | Multiple | open/closed |
| HeroV2 | Primary product promise, search entry, trust cues, provider path | Home | default |
| TrustStrip | Short trust differentiators | Home | default |
| FeaturedProperties | Maps demo property data into cards | Home | default |
| PropertyCard | Comparable property summary, from-price, and per-room list | Home/Explore | available/limited/occupied |
| SavePropertyButton | Interactive save toggle | Home/Explore/Details | saved/not saved |
| HowItWorks | Explains the student journey | Home | default |
| TrustAndSafety | Explains trust principles and limitations | Home | default |
| ProviderCTA | Introduces provider value and planned tools | Home | default |
| SiteFooter | Secondary navigation and product context | Multiple | default |
| ExploreContent | Request-dependent Explore results | Explore | filtered/empty |
| ExploreFilters | GET-based location, budget, and room filters | Explore | populated/default |
| InspectionRequestForm | Captures inspection intent for a selected room type | Property details | idle/submitting/success/fully occupied |
| VerificationBadge | Verification state | Multiple | verified/pending/unverified |
| PriceBreakdown | Per-room rent, required fees, and total | Property details | normal |
| FacilityList | Amenities/utilities | Property details | available/unavailable/unknown |
| EmptyState | No-data guidance | Multiple | contextual |
| Notice/Toast | Action feedback | Multiple | success/error/info |
| PropertyDraftForm | Creates a live provider-owned property draft with repeatable room types and per-room fees | Provider new property | dynamic room/fee rows |
| NewPropertyContent | Loads provider, universities, amenities, and draft form | Provider new property | default/error |
| PropertyEditForm | Edits draft, rejected, or published listings including room types, fees, and amenities | Provider edit property | draft/rejected/published |
| PropertyImageManager | Uploads photos and reorders the cover | Provider property images | draft/rejected editable; published cover-only |
| ProviderWorkspaceContent | Provider/agent workspace with inspections, room availability, readiness, analytics, payments, and agent assignment | Provider workspace | empty/list/review states, inspection filters |
| ProviderSettingsPage | Provider contact editing plus read-only verification and payout status | Provider settings | default/updated/error |

## Component rule

A component should represent a reusable UI responsibility, not simply exist to make files smaller.

## Client boundary rule

Keep components server-rendered by default. Add `"use client"` only where browser interaction or React client hooks are actually required.

Current Client Components:

- `SavePropertyButton` — owns the temporary saved/not-saved state.
- `MobileMenu` — owns the mobile navigation open/closed state.
- `InspectionRequestForm` — owns the pending/success/error state for the inspection Server Action and filters occupied room types.
- `PropertyDraftForm` — owns repeatable room-type and per-room fee rows before submitting the server action.
- `PropertyEditForm` — owns the editable room/fee/amenity rows for existing listings.
- `PropertyImageManager` — owns file selection, upload progress, and cover-reorder state.

The Explore page keeps the static page shell outside a `Suspense` boundary and streams `ExploreContent`, because `searchParams` is request-time data when Cache Components are enabled.
