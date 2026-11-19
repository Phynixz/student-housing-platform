# Landlord / Provider Portal — Structural Design

Status: historical marketplace/provider-portal design. Its information
architecture, visual design, and descriptions of existing provider features
are retained for reference. It is not the approved De Crown target landlord
permission model. The founder decisions and
`docs/tenant-portal-architecture/02-roles-and-permissions.md`,
`03-business-workflows.md`, and `04-frontend-architecture.md` are authoritative
for target behavior.

Scope of the historical design: the authenticated provider product (landlord,
property manager, agent) as built/proposed for the existing marketplace. The
target De Crown landlord portal is property-level oversight; De Crown Agency
centrally manages inventory and operations.

> **Target supersession:** Landlords may propose annual rent and applicable
> property fees, but De Crown Agency controls approval and effective dates.
> Landlords do not create or edit individual physical rooms, independently
> change room availability, allocate rooms, or publish unapproved fee/pricing
> changes. They may monitor approved property-level performance and report
> corrections/issues to the agency. Existing marketplace screens and actions
> below are historical implementation/design, not authorization for target
> landlord controls.

Payment initialization, verification, webhooks, settlement, and automatic
financial processing in the target are blocked until F-08 (settlement) and
F-09 (cancellation/refunds) are resolved and separately approved. The payment
screens below describe only existing marketplace records unless clearly
labelled otherwise.

---

## 1. Why the current portal needs restructuring

The current product is a single authenticated page at `/list-property`
(`ProviderWorkspaceContent.tsx`, ~900 lines) plus separate edit/media routes.

Concrete problems:

1. **Acquisition and product share one URL.** Guests, students, admins and
   providers all hit `/list-property`; the page switches identity at runtime.
   There is no stable portal home to link to, no shareable deep link, and no
   way to build a persistent shell around it.
2. **Everything is one scroll.** KPIs, portfolio, payments, inspections and
   listings are stacked sections with `#anchor` navigation. Filters are query
   params on the same page, so state and content are coupled.
3. **The listing has no home.** A listing's state is split between the
   workspace card, `/provider/properties/[id]/edit`, and
   `/provider/properties/[id]/images`. Answering "is this listing ready?"
   requires visiting three places.
4. **Readiness is invisible where the work happens.** The checklist is computed
   inside the workspace, but not shown in the editor, so the provider discovers
   missing items only after returning to the dashboard.
5. **Statuses are labels, not a system.** `draft`, `pending_review`,
   `published`, `rejected`, `archived` are rendered as text pills with no
   defined next action, owner, or explanation.
6. **Blocked actions are silently absent.** Pause/unpublish/archive, published
   media changes, and display-name edits are impossible under current policies,
   but the UI gives no explanation or path forward.
7. **Payments overclaim.** "Settled to your Paystack subaccount" is inferred
   from `accommodation_payments`; there is no settlement ledger to support it.
8. **Mobile is a long page.** No persistent navigation, no per-section
   loading, no pagination.
9. **No agent surface.** Agents get the same page with data filtered, rather
   than a scoped workspace that explains what they can and cannot do.

The restructure fixes the information architecture first, then the UI.

---

## 2. Historical provider-portal information architecture

### 2.1 Public / entry routes

| Route | Audience | Job |
|---|---|---|
| `/list-property` | Guest | Marketing entry: why list, what providers get, CTA to sign up / log in. Authenticated providers redirect to `/provider`. |
| `/provider/onboarding` | Signed-in user without a provider row | Create the provider profile (type, display name, contact). |

`/list-property` stops rendering the workspace. This is the single most
important structural change: acquisition stays public, product lives behind
`/provider`.

### 2.2 Portal routes (historical marketplace provider role)

| Route | Job | Phase |
|---|---|---|
| `/provider` | Overview: what needs attention now | 1 |
| `/provider/listings` | All listings, filterable and sortable | 1 |
| `/provider/listings/[id]` | Listing home with tabs | 2 |
| `/provider/listings/[id]/edit` | Edit listing content | 3 |
| `/provider/listings/[id]/rooms` | Existing marketplace room-type/rent/fee/aggregate-availability screen; target landlord view is read-only oversight and pricing proposal | 2 |
| `/provider/listings/[id]/media` | Photos and cover order | 3 |
| `/provider/listings/[id]/preview` | Public preview before/after publish | 3 |
| `/provider/listings/new` | Create listing (3-step wizard) | 3 |
| `/provider/inspections` | Inspection inbox | 2 |
| `/provider/inspections/[id]` | Request detail and actions | 2 (optional) |
| `/provider/payments` | Legacy marketplace payment records; target financial processing is blocked pending F-08/F-09 | 4 |
| `/provider/agents` | Agent directory and per-listing assignments | 4 |
| `/provider/settings` | Profile, contact, payout, verification | 4 |

Legacy routes to keep as redirects (not delete):

- `/provider/properties/new` → `/provider/listings/new`
- `/provider/properties/[id]/edit` → `/provider/listings/[id]/edit`
- `/provider/properties/[id]/images` → `/provider/listings/[id]/media`

### 2.3 Navigation model (historical provider workspace)

Desktop (≥1024px): fixed left sidebar, 240px.

```
Overview
Listings            (badge: drafts / needs changes)
Inspections         (badge: new requests)
Payments
Agents
─────────
Settings
```

Mobile: top bar with page title + account, bottom tab bar for Overview,
Listings, Inspections, More. "More" opens a sheet with Payments, Agents,
Settings.

Agents (`provider_type = 'agent'`) see: Overview, Assigned listings,
Inspections, Settings. Payments and Agents are hidden, not disabled, because
they are not part of the agent's job.

Every nav item is a real route. No hash links. `aria-current="page"` on the
active item.

---

## 3. Roles and permissions — existing marketplace behavior only

The matrix below records the prior provider portal's assumed/current marketplace
capabilities. It is **superseded for the De Crown target** wherever a row
conflicts with centralized agency operations. Do not use it as the target
authorization matrix; use
`docs/tenant-portal-architecture/02-roles-and-permissions.md`.

| Capability | Landlord / property manager | Agent | Platform admin |
|---|---|---|---|
| View own listings | Yes | Assigned only | All |
| Create listing | Existing marketplace behavior; target onboarding/operational role requires agency workflow confirmation | No | Yes |
| Edit content, rooms, fees | Existing marketplace behavior; **room/fee edits superseded for target**; pricing changes must be proposals for agency approval | Assigned listings (legacy only) | Yes |
| Update availability | Existing aggregate-count behavior; **independent landlord/agent changes superseded for target**; agency controls physical-room availability | Assigned listings (legacy only) | Yes |
| Upload/delete photos | Yes, until published | No | Yes |
| Submit for review | Yes | No | Yes |
| Pause / unpublish / archive | **Blocked** (policy) | No | Yes |
| Assign agent | Yes | No | Yes |
| Handle inspections | Own + assigned | Assigned only | Yes |
| View payments | Existing legacy records only; target permits approved property-level financial oversight, not payment processing | No | Yes |
| Create physical rooms | Aggregate room-type editing in legacy UI only; **target room registration is agency-controlled** | No | Yes |
| Allocate a physical room | No target authority; agency-controlled | No target authority | Authorized agency personnel only |
| Edit display name | **Blocked** (admin-only) | **Blocked** | Yes |
| Edit payout account | **Blocked** (admin-managed) | No | Yes |

UI rule: a blocked capability is shown as a disabled control with a one-line
reason and a "Contact support" link, not omitted. Omission looks like a bug;
explanation builds trust.

---

## 4. Existing marketplace domain model and status system

### 4.1 Objects

- **Provider** (`providers`) — the account. `provider_type` is `landlord`,
  `agent`, or `property_manager`. Verification is provider-level.
- **Listing** (`properties`) — the unit of work. Has one university, one area,
  many room types, many photos, many fees per room type.
- **Room type** (`room_types`) — name, annual rent, capacity, total count,
  available count, availability timestamp.
- **Fee** (`property_fees`) — label, amount, required flag, attached to a room
  type.
- **Inspection request** (`inspection_requests`) — a student's request to view a
  specific room type.
- **Accommodation payment** (`accommodation_payments`) — the record created
  after a completed inspection. A verified payment decrements availability.
- **Agent assignment** (`property_agent_assignments`) — one agent per listing.
- **Verification event** (`verification_events`) — platform review actions.

There is no reservation, tenancy, lease, deposit, payout, notification, or
audit table. The design must not pretend otherwise (§9).

### 4.2 Listing lifecycle

```
draft ──submit──▶ pending_review ──approve──▶ published
  ▲                    │                         │
  │                    │ reject                  │ (pause/unpublish: BLOCKED)
  └──── edit ◀── rejected                        ▼
                                             archived (admin only)
```

Two independent axes, never merged in the UI:

- `publication_status` — where the listing is in the review/publish process.
- `verification_status` — whether the listing passed verification. Public
  visibility requires `published` **and** `verified`.

Status presentation contract:

| Status | Tone | Label | Primary action | Owner |
|---|---|---|---|---|
| `draft` | neutral | Draft | Continue editing | Provider |
| `pending_review` | amber | In review | View submitted details | Platform |
| `published` + `verified` | green | Live | View public page | — |
| `published` + not verified | amber | Live, unverified | Await verification | Platform |
| `rejected` | red | Needs changes | Fix and resubmit | Provider |
| `archived` | gray | Archived | Contact support | Platform |

The badge always shows the publication state; verification is a separate
inline indicator. Do not create a combined "Verified Live" badge that hides
which axis failed.

### 4.3 Attention model (historical provider workspace)

Overview is driven by a derived queue, not a raw count:

| Signal | Condition | Action |
|---|---|---|
| Draft incomplete | `draft` and readiness < 100% | Resume draft |
| Rejected | `rejected` | Read notes, fix, resubmit |
| In review too long | `pending_review` > 5 days | View status / contact |
| New enquiry | inspection `requested` | Confirm or decline |
| Confirmed inspection due | `confirmed` and `preferred_date` ≤ 2 days | Prepare / mark completed |
| Stale availability | `published` and `availability_updated_at` > 14 days | Existing UI says “Update rooms”; target should let the landlord report a correction/request for agency review, not change availability |
| Payment pending | payment `pending` > 24h | View record |

Cap the queue at 5 items with "View all". Each item links to the exact screen
and tab, not a dashboard anchor.

---

## 5. Screen specifications

### 5.1 Portal shell

**Layout**

- Desktop: sidebar + content column (max 1200px) + optional right rail on
  detail screens.
- Top bar: breadcrumb (`Listings / Sunlit self-contained`), global search
  (listings and references), account menu.
- Page header pattern: eyebrow (section), H1, supporting line, primary action
  on the right. One primary action per screen.
- Mobile: top bar, content, bottom tabs. No horizontal scroll.

**Behavior**

- Server-rendered data with route-level `loading.tsx` skeletons.
- Toasts for action results; inline field errors for forms; never a full-page
  redirect just to show a message.
- Destructive or irreversible actions use a confirmation dialog with the
  consequence spelled out.

### 5.2 Overview — `/provider`

**Purpose:** answer "what needs me now?" in under five seconds.

**Sections**

1. **Header** — greeting, provider type, verification badge. If unverified:
   amber banner explaining what verification unlocks and the current state.
2. **Needs attention** — the queue from §4.3, max 5 rows. Each row: icon,
   listing/request name, reason, age, single action button.
3. **KPIs** — four cards: Live listings, Rooms available / total, New
   enquiries, Verified payments (count + amount). Agents see Assigned listings
   and New enquiries only.
4. **Portfolio** — top 5 listings: thumbnail, name, area/university, status,
   available/total, rent from, updated. Link to all listings.
5. **Recent activity** — composed from existing timestamps (verification
   events, inspection requests, payments). No unified audit log in phase 1;
   label it "Recent activity", not "Audit history".

**Empty state (new provider):** three steps — add listing, complete rooms and
fees, submit for review — with a single "Add your first listing" CTA.

**Data:** `getProviderProperties`, `getProviderInspectionRequests`,
`getProviderPayments`, `getLatestPropertyReviewFeedback`, assignments.

### 5.3 Listings — `/provider/listings`

**Purpose:** answer "what do I have and what state is each in?"

**Toolbar:** search (name/area), status segmented control with counts (All,
Draft, In review, Live, Needs changes, Archived), university select, sort
(updated, rent, availability).

**Desktop table columns:** Listing (thumb, name, area, university), Status,
Rooms (available/total), Rent from, Active enquiries, Updated, Actions.

**Mobile:** cards with the same fields; status and rooms first.

**Row menu:** View, Edit, Rooms & fees, Photos, Preview, Submit for review.
Pause/Archive appear disabled with the policy reason.

**Rules**

- Default sort: needs-attention first, then `updated_at` desc.
- Status filter and search live in the URL (`?status=rejected&q=...`).
- Empty filter state is distinct from empty account state.
- Agents see "Assigned listings" and no create button.

### 5.4 Listing home — `/provider/listings/[id]` (historical screen design)

**Header:** cover thumbnail, name, area/university, status badge,
verification indicator, public link when live, primary next action, overflow
menu.

**Status banner:** one contextual sentence plus action.

- Draft: "3 of 6 checks complete. Finish the checklist to submit."
- In review: "Submitted 2 days ago. Review usually takes 3–5 working days."
- Rejected: reviewer notes in a quote block + "Fix and resubmit".
- Live: "Availability last confirmed 9 days ago" + "Update rooms".
- Archived: "This listing is archived. Contact support to restore it."

**Tabs** (URL-addressable: `?tab=rooms`):

1. **Overview** — readiness checklist, rent range, room summary, fee summary,
   enquiry count (30 days), inspections completed, verified payments, agent
   assigned.
2. **Rooms & fees** — the editable room-type, fee, and aggregate availability
   controls described here are existing marketplace UI only and are
   **superseded for the target**. The target landlord view is read-only
   property/room oversight plus a pricing-proposal flow; De Crown Agency
   approves pricing and controls physical-room inventory and availability.
   Cheapest approved price may remain labelled "Primary price shown in
   search".
3. **Photos** — grid, cover badge, reorder. Upload/delete disabled when
   published, with explanation and support link.
4. **Enquiries** — inspection requests for this listing only.
5. **History** — `verification_events` timeline plus derived status changes.

**Right rail (desktop):** listing facts (university, area, distance label,
created, updated), agent card, quick links (public page, preview, support).

### 5.5 Create listing — `/provider/listings/new` (historical marketplace flow)

Three steps, one route with `?step=` so refresh and back work.

1. **Basics** — name, university, area, distance label, description (min 20
   chars with counter), amenities.
2. **Rooms & fees** — this historical form permits providers to enter room
   types, counts, availability, and fees. For the target, room registration
   and availability are managed by De Crown Agency. Landlords may propose
   annual rent and applicable property fees, but those changes require agency
   approval and an effective date before tenants see them.
3. **Photos & review** — upload, choose cover, readiness checklist, submit.

**Persistence:** "Save draft" after each step using existing create/update
actions. Drafts are resumable from Listings. Submit is enabled only at 100%
readiness.

**Existing published-listing behavior:** the marketplace wizard allows edits
to room types, fees, and amenities. These landlord room/availability and
unapproved fee/pricing controls are **superseded for the target**. Target
pricing changes are proposals pending agency approval; physical rooms and
availability remain agency-controlled. Retain the wizard details as
implementation history, not target authority.

### 5.6 Inspections — `/provider/inspections`

**Tabs with counts:** New, Confirmed, Completed, Closed.

**Row/card:** listing + room, student group size, preferred date, requested
age, contact phone, status, actions.

**Detail (page or side panel):** full note, phone as `tel:` link, preferred
date, occupancy, requested timestamp, status history we can derive, actions:

- Requested → Confirm, Decline.
- Confirmed → Mark completed, Decline.
- Completed → read-only, link to payment if one exists.

**Rules**

- Overdue highlight when `requested` is older than 48 hours.
- Decline requires a reason in phase 1 UI even if the action cannot persist it
  yet; if it cannot persist, do not collect it — see §9.
- No implied messaging channel: the only contact detail available is
  `contact_phone`.

### 5.7 Payments — `/provider/payments` (existing marketplace records only)

**Summary cards:** verified total, pending count, verified count, payout
account status.

**Table:** reference, listing/room, amount, status, created, paid, verified.
Filter by status; search by reference.

**Payout account card:** processor, masked subaccount, status, updated date.
Copy explains that payout details are managed by the platform and links to
support. No "withdraw" button until a payout ledger exists.

**Language:** "Payment verified" and "Room availability reduced", never
"funds settled" or "you have earned" unless a payout record exists.

This section documents the legacy marketplace payment view, not the target
payment workflow. Do not implement or enable target payment initialization,
verification, webhooks, settlement, or other automatic financial processing
until F-08 and F-09 are resolved and separately approved.

### 5.8 Agents — `/provider/agents`

Two panels:

1. **Assignments** — table of listings with assigned agent and assign/remove
   action. Assignment is per listing, one agent at a time.
2. **Verified agents** — searchable directory (name only, as exposed today).

Explanation block: what an agent can do on an assigned listing and what stays
with the owner. Assignment history is not stored; do not show a fake timeline.

### 5.9 Settings — `/provider/settings`

Sections:

1. **Provider profile** — display name (read-only, with "request a change"
   path), provider type, verification status and what it means.
2. **Contact** — phone/WhatsApp used for enquiries.
3. **Payout account** — read-only summary, platform-managed.
4. **Account** — email, password reset, sign out.

No danger zone until account deactivation is supported.

---

## 6. Core UX flows

### 6.1 First listing

```
/list-property → signup → /provider/onboarding → /provider (empty)
→ Add listing → step 1 → step 2 → step 3 → Submit
→ pending_review → (approve) → published
```

Success criteria: a provider can go from onboarding to submitted in one
sitting, with no dead ends and no lost draft.

### 6.2 Rejection loop

```
Reviewer rejects → verification_event(property_rejected, notes)
→ Overview "Needs changes" → Listing banner with notes
→ Edit → readiness 100% → Resubmit → pending_review
```

The notes must be visible next to the fields they refer to where possible;
otherwise at the top of the edit screen, never only on the dashboard.

### 6.3 Availability update — legacy flow, superseded for target

```
Legacy marketplace: Overview stale flag / listing rooms tab → edit aggregate
available count → updateRoomAvailability → availability_updated_at refreshed.
```

This landlord/agent-controlled count change is not the target workflow. De
Crown Agency registers physical rooms and controls availability; landlords
may report a correction/request. The old aggregate-count guard remains
relevant only to the legacy marketplace implementation and must not be used
to authorize target inventory changes.

### 6.4 Inspection to payment — legacy marketplace flow only

```
Student requests → provider confirms → inspection completed
→ student pays → payment verified → availability decremented
→ provider sees payment record
```

This inspection-linked flow is not the target booking workflow. Target
inspection is optional and separate. The target reserves an individual
physical room before payment, then automatically confirms that reservation
and activates the tenant after verified success. Target payment
initialization, verification, webhooks, and automatic financial processing
remain blocked pending resolution and separate approval of F-08/F-09.

### 6.5 Agent assignment — existing marketplace behavior only

```
Owner opens listing → Agents tab → select verified agent → assign
→ agent sees listing under Assigned listings
→ agent handles enquiries and (legacy only) availability
→ owner still sees the listing and its payments
```

Existing `property_agent_assignments` do not make a provider agent De Crown
Agency staff. Target room registration, availability, and allocation remain
agency-controlled; an assignment alone grants no such permissions.

---

## 7. UI system

### 7.1 Relationship to the landing page

The landing page is editorial: Fraunces display serif, navy `#102A56`, orange
`#E8622C`, warm paper `#FBF8F2`, sand `#F1E9DC`. The portal should feel like
the same brand in work clothes, not a different product:

- **Surfaces:** warm paper page background, white cards, sand for secondary
  panels. No cool-gray dashboard.
- **Type:** Fraunces only for page H1s and empty-state headlines. All UI,
  tables, labels and numbers use Geist. Numbers are tabular.
- **Color:** navy for primary structure, orange reserved for the single
  primary action and attention markers. Green for live, amber for review, red
  for needs changes. Never color alone — always label + icon.
- **Shape:** 12–16px controls, 16–20px cards. Borders over shadows; shadows
  only for overlays and the active row.
- **Motion:** 150–200ms, respect `prefers-reduced-motion`.

The portal must not reuse the landing's `.landing-page` scoped palette
overrides. Introduce portal tokens in `globals.css` (`--portal-*`) so the two
surfaces can diverge without fighting.

### 7.2 Component inventory

New:

| Component | Purpose |
|---|---|
| `PortalShell` | Sidebar + top bar + content frame, role-aware nav |
| `SidebarNav` / `MobileTabBar` | Navigation with badges |
| `PageHeader` | Eyebrow, title, description, primary action |
| `StatusBadge` | Publication + verification status contract |
| `AttentionList` | Derived queue with single actions |
| `StatCard` | KPI with label, value, delta/detail |
| `DataTable` | Desktop table with mobile card fallback |
| `EmptyState` | Icon, headline, explanation, one CTA |
| `ReadinessChecklist` | Checks with links to the exact fix |
| `ListingStatusBanner` | Contextual status + next action |
| `RoomTypeEditor` | Existing marketplace room/fee editing; target landlord use is superseded |
| `AvailabilityControl` | Existing aggregate-count update; target availability controls are agency-only |
| `InspectionCard` | Request summary + status actions |
| `PaymentTable` | Records with status filters |
| `AgentAssignPanel` | Directory + assignment |
| `ConfirmDialog` | Consequence-explicit confirmation |
| `Toast` | Action feedback |

Extracted from the current monolith:

- `src/lib/provider/listing-status.ts` — status labels, tones, next actions.
- `src/lib/provider/readiness.ts` — pure readiness checks (unit-testable).
- `src/lib/provider/attention.ts` — derived attention queue.
- `src/lib/provider/format.ts` — currency, dates, relative age.

Reused: `PropertyDraftForm` (split into step components),
`PropertyEditForm`, `PropertyImageManager`, `ActionSubmitButton`,
`UniversitySearchSelect`.

Retired after parity: `ProviderWorkspaceContent.tsx`.

---

## 8. Historical provider-portal delivery proposal

The phases and metrics below were written for the existing marketplace
provider redesign. They are retained as implementation history and are not
the approved De Crown tenant/landlord implementation roadmap. Target landlord
permissions and the F-08/F-09 financial gate take precedence.

**Recommendation: neither globally. Use a contract-first approach delivered as
vertical slices, with backend/policy leading only where the database cannot
currently support the action.**

Reasoning:

- The data contract for roughly 80% of the portal already exists and is
  proven by the current workspace. Building a separate backend layer first
  would be speculative work against screens that do not exist yet.
- Pure frontend-first fails for the blocked workflows: pause/unpublish/archive,
  published media changes, display-name edits, notifications, reservations,
  payouts. Those screens would ship as dead UI, which is worse than no UI.
- The unit that reduces risk is a **vertical slice**: route + loader + action +
  UI states + validation, shipped together. Each slice is independently
  demoable and reversible.

### Decision rule

> If the action changes state the database will not accept, stop and specify
> the migration/policy first. Otherwise build the slice front-to-back.

### Phase plan

| Phase | Scope | Backend need | Lead |
|---|---|---|---|
| 0 | This design, status model, route map, types | None | Design |
| 1 | Portal shell, Overview, Listings read | None (existing queries) | Frontend |
| 2 | Listing home, Rooms & fees, Inspections | None (existing actions) | Vertical |
| 3 | Create/edit wizard, media, readiness, preview | None; handle photo lock | Vertical |
| 4 | Legacy payment records, Agents, Settings | None; target financial processing blocked by F-08/F-09 | Vertical |
| 5 | Pause/archive, published media, notifications, reservations, payouts, audit | Migrations + policies; payment initialization/verification/webhooks/automatic financial processing additionally require F-08/F-09 resolution and separate approval | Backend first |

Phase 1 is the point of no return for the structure: once the shell and routes
exist, every later screen has a home. It requires **zero schema changes**.

### Success metrics

- Time from onboarding to submitted listing.
- % of drafts completed within 7 days.
- Median time to respond to a new inspection request.
- % of published listings with availability updated in the last 14 days.
- Support requests about "why can't I edit/pause my listing" (should trend to
  zero once explanations ship).

---

## 9. Historical marketplace schema and policy questions

These questions were raised for the former provider-portal proposal. They do
not reopen or override the approved target decisions; F-08 and F-09 remain
deferred and must be resolved and separately approved before target financial
processing is implemented.

These are the only items that need database control. Each is a decision, not
an implementation detail.

1. **Lifecycle transitions.** Add `paused` to `publication_status`, or allow
   providers to move `published → draft/archived`? Define whether unpublishing
   preserves verification and what happens to active inspections. Current
   `protect_property_review_fields()` blocks provider writes to
   `publication_status`.
2. **Published media.** Allow add/delete on published listings (storage policy
   + whether it triggers re-review), or require an unpublish-first flow.
3. **Display name.** Allow provider self-edit with audit, or keep admin-only
   and build a request flow through `support_requests`.
4. **Reservations/tenancies.** Add `reservations` (or `tenancies`) with room,
   student, deposit, move-in, status, and payment link. Without it, "room
   secured" language is not supportable.
5. **Payout ledger.** Add `provider_payouts` (period, gross, fees, net, status,
   processor reference) so payments can show settlement truth.
6. **Notifications.** Add `notifications` plus email triggers for review
   outcomes, new inspections, confirmed inspections, verified payments.
7. **Audit/activity.** Add `provider_activity` or extend `verification_events`
   to cover provider-side actions (availability changes, edits, assignments).
8. **Verification documents.** Add a private storage bucket and
   `provider_documents` table for ID/CAC uploads; verification currently has
   no document trail.
9. **Inspection contact data.** Decide whether providers may see student name
   and email (currently only phone + group size). This is a privacy/RLS
   decision, not a UI one.
10. **Payment reversal.** Define what happens to availability and payout when a
    verified payment is refunded or reversed; the current decrement is
    one-way.

Until these are decided, the portal shows the capability as unavailable with a
reason, and the docs say so.

---

## 10. Historical migration proposal for the marketplace provider portal

This sequence is preserved as implementation history only. It does not
authorize target landlord room/availability controls or financial processing.

1. Add the shell and `/provider` routes; leave `/list-property` rendering the
   old workspace behind a temporary flag.
2. Move readiness, status and attention logic out of
   `ProviderWorkspaceContent.tsx` into `src/lib/provider/*` with tests.
3. Build Overview and Listings from the new loaders; point `/list-property`
   authenticated traffic at `/provider`.
4. Build listing home and rooms/fees; redirect legacy edit/media routes.
5. Build the wizard; retire the old workspace component.
6. Build inspections, payments, agents, settings.
7. Delete dead code and hash navigation; update
   `docs/PRODUCT_SPEC.md`, `docs/UX_FLOWS.md`, `docs/COMPONENT_INVENTORY.md`,
   `docs/IMPLEMENTATION_CHANGELOG.md`.

Each step keeps the app buildable and the other agent's uncommitted homepage
work untouched.
