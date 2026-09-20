# UX Architecture Review

## Review scope

Reviewed directly against:

1. `PROJECT_CONTEXT_VivuGo.md`
2. `docs/design/VIVUGO_UI_UX_DESIGN_SYSTEM.md`
3. `docs/design/GOOGLE_STITCH_VIVUGO_PROMPT.md`
4. `docs/VivuGo_UX_ARCHITECTURE.md`

Review mode: architecture and UX only. No implementation code was written and
`docs/VivuGo_UX_ARCHITECTURE.md` was not modified.

## Executive verdict

# NOT READY FOR VISUAL DESIGN

The UX Architecture is substantially developed and is much closer to a real travel product than
a generic CRUD student app. It covers the main traveler, partner, admin and AI concepts, and it
contains strong trust rules and many edge states. However, there are several issues that should be
resolved before visual design starts because they affect screen count, navigation, transaction
safety and the meaning of the MVP.

The most important blockers are:

1. The source context requires Booking to be an independent section, while the UX Architecture
   makes Booking mainly a child of Profile/Trip/confirmation and explicitly refuses a Booking tab.
   This can be resolved without adding a sixth mobile bottom tab, but the independent destination
   and cross-platform IA must be made explicit.
2. The screen ID `AI-01` through `AI-12` is reused for both the Traveler AI Planner and the Admin
   AI Control Center. The P0 list is therefore ambiguous and the declared 120-screen count is not
   reliably traceable.
3. Cancellation is represented as P1 even though the source context defines cancellation states
   as a core booking state machine and the requested review explicitly includes cancel booking.
4. Partner customer management is not an explicit screen/module even though the source partner
   dashboard includes Customers.
5. Create Trip / publish-trip ownership and the post-trip completion-to-review flow are implied,
   but not defined as explicit screen-level flows.
6. Several high-impact transaction and integration states are listed generically, but not tied to
   exact screens and recovery destinations strongly enough for visual design.

The architecture should be revised or decisions should be explicitly accepted before Stitch/Figma
visual screens are produced.

---

## 1. Critical Issues

### C-01 — Booking independence is not resolved

**Evidence:**

- `PROJECT_CONTEXT_VivuGo.md` states in the Booking section that Booking “phải là section độc lập”.
- The UX Architecture says mobile has exactly five bottom tabs and that “Booking is not a sixth
  bottom tab”; it places Bookings inside Profile, Trip detail and confirmation.
- The Design System also says bookings live inside Profile and Trip detail.

**Why this matters:**

These statements can coexist only if “independent section” means an independent route/workspace,
not necessarily a bottom tab. The current document does not make that distinction explicit. A
visual designer could produce either:

- no Booking section at all, only a Profile subpage; or
- a sixth mobile tab, violating the intended five-tab navigation.

This affects traveler IA, booking history, deep links, notification destinations and desktop web
navigation.

**Recommended resolution:**

Keep five mobile tabs, but define Booking as an independent first-class route/workspace:

```text
Profile → Bookings
Trips/Confirmation/Notification → Booking detail
Web primary/secondary account navigation → /bookings
Mobile route → /bookings and /bookings/:bookingId
```

Do not add a sixth bottom tab. Add a persistent Booking shortcut in Profile and relevant contexts.
Mark the decision explicitly in the architecture.

**Severity:** Critical.

### C-02 — Traveler AI IDs and Admin AI IDs collide

**Evidence:**

The inventory uses `AI-01` through `AI-14` for Traveler AI Planner screens and then reuses
`AI-01` through `AI-12` for Admin AI Control Center screens. The document later claims 120 screens,
but the IDs are not globally unique. The P0 section also lists `AI-01` through `AI-11` for Traveler
screens and then lists `AI-01`, `AI-02`, etc. for Admin screens.

**Why this matters:**

- Screen count cannot be audited reliably.
- Visual design files and Stitch frames can receive duplicate names.
- Route, analytics event, test case and Figma component references can point to the wrong surface.
- P0/P1 decisions become ambiguous.

**Recommended resolution:**

Use globally unique prefixes:

```text
TP-01 ... TP-14  Traveler Planner
AC-01 ... AC-12  Admin AI Control Center
```

Update all P0/P1 references and the count after renaming.

**Severity:** Critical.

### C-03 — Cancel booking is not MVP-aligned

**Evidence:**

- The requested review specifically includes Cancel booking.
- The source context defines `CANCEL_REQUESTED → CANCELLED`.
- The architecture includes `BK-13` and `BK-14`, but assigns both P1.
- The P0 booking success path does not define cancellation recovery.

**Why this matters:**

Cancellation is not only a later enhancement; it is a defined booking state and affects policies,
refund expectations, support and partner operations. A visual booking system without a cancellation
path is incomplete and can mislead users after confirmation.

**Recommended resolution:**

At minimum move these into P0:

- Booking detail with cancellation eligibility
- Cancellation policy and refund estimate
- Cancel request confirmation
- Cancellation pending/result
- Partner/admin visibility of the cancellation state

If actual refunds are deferred, explicitly design “Cancellation requested / refund pending” rather
than hiding the function.

**Severity:** Critical for booking MVP; High if demo does not claim cancellation support.

### C-04 — Partner Customers module is missing

**Evidence:**

`PROJECT_CONTEXT_VivuGo.md` lists `Customers` in the Partner Dashboard. The UX Architecture
contains Partner Bookings and Partner Booking Detail with customer details, but no explicit
Customers screen/module.

**Why this matters:**

A booking detail is not equivalent to customer management. Partners may need to search a returning
guest, see permitted booking history or contact context without searching bookings one by one.
The omission makes the Partner Dashboard incomplete relative to the source context.

**Recommended resolution:**

Add:

```text
PA-20 Partner Customers
PA-21 Customer detail / permitted booking history
```

Define privacy limits: partner sees only customers associated with its own approved accommodation,
with no unrestricted platform-wide user access.

**Severity:** High.

### C-05 — Create Trip and publish ownership are implicit, not explicit

**Evidence:**

The source success criteria include:

```text
AI creates trip → user edits → user completes trip → review → share Community Trip
```

The architecture has Planner, Itinerary Editor and Trips, but no explicit Create Trip screen/action
or explicit Publish Trip review/visibility flow. `CM-02` mentions create trip as a secondary action,
but its destination is not defined. `AI-09` saves to a saved trip, while sharing is handled later.

**Why this matters:**

Saving a private itinerary, marking a trip completed and publishing a community trip are different
states and permissions. If visual design merges them, users may accidentally publish private plans
or believe a draft is already a community trip.

**Recommended resolution:**

Define separate actions and screens:

```text
Create Trip entry → Draft trip
Save privately → Saved trip
Mark trip completed → Completion evidence/status
Publish/share review → privacy, content, photos, destination, derived/original status
Published trip → Community detail
```

**Severity:** High.

### C-06 — Post-trip completion and review eligibility are under-specified

**Evidence:**

The source context and success criteria include trip completion and review. The architecture has
`CM-08 Review/rating composer`, but the entry is only “Completed booking/trip” and there is no
explicit completion screen/state flow or evidence source.

**Why this matters:**

The Verified Trip rule depends on booking/check-in/completion signals. Without a defined completion
flow, the UI cannot consistently determine when a review or Verified Trip badge is eligible.

**Recommended resolution:**

Define:

```text
Upcoming trip → In progress → Mark complete / booking completion signal
→ Completion summary → Eligible review → Share/publish
```

Clarify whether user self-completion is only a signal, or whether verification requires booking,
check-in or another backend signal.

**Severity:** High.

---

## 2. Missing Screens

### 2.1 Missing or insufficient traveler screens

| Missing screen | Why needed | Suggested priority |
|---|---|---|
| Independent Bookings hub/history | Required by source context; must not be only an incidental Profile child | P0 |
| Create Trip entry | `Trips` says create trip but no explicit destination/action | P0 |
| Publish Trip review | Separates private save from public community publishing | P1, P0 if sharing is MVP |
| Trip completion summary | Connects completed trip to review, verification and sharing | P1 |
| Booking cancellation eligibility/policy | Required for cancel flow and state machine | P0 |
| Cancellation result/refund status | Makes `CANCEL_REQUESTED` and `CANCELLED` understandable | P0/P1 depending demo payment |
| Notification preferences detail | Notifications are mentioned but preference editing is only implicit in settings | P1 |
| Location/manual location selector | Permission denied has a fallback, but no explicit screen inventory item | P0 |
| Route unavailable/manual directions state | Mentioned in map strategy but not a named screen/state in inventory | P0 state |
| AI grounding/source detail | AI shows summary, but users need a dedicated explanation for critical facts | P1 |
| AI no-grounded-result state | “Unknown/unavailable” is a rule but lacks an explicit recovery destination | P0 state |
| Shared trip privacy selector | Public/unlisted/private is mentioned but has no screen or CTA destination | P1 |

### 2.2 Missing or insufficient Partner screens

| Missing screen | Why needed | Suggested priority |
|---|---|---|
| Partner Customers list | Explicitly present in source Partner Dashboard | P1 |
| Partner Customer detail/history | Needed for customer operations with scoped privacy | P1 |
| Partner claim duplicate/conflict resolution view | Source defines disputes; current architecture only says admin sees evidence | P1 |
| Partner listing activation readiness | Listing must not become bookable until profile, rooms, prices and inventory are valid | P0 state/screen |
| Partner booking cancellation response | Partner must see cancellation request/result without confirming payment | P0/P1 |

### 2.3 Missing or insufficient Admin screens

The Admin navigation is broad and covers most source modules. The following are still under-specified:

| Missing screen | Why needed | Suggested priority |
|---|---|---|
| Reports queue as a distinct view or explicit moderation filter | Source lists reports separately; current document hides it inside community moderation | P1 |
| Accommodation activation/readiness review | Bookability depends on active accommodation plus valid inventory | P0 |
| Payment detail | AD-15 says “payment detail” as destination but does not inventory a payment detail screen | P0 |
| Notification delivery detail | Delivery logs are mentioned, but a retry/detail destination is not explicit | P1 |
| Integration detail per provider | AD-22 says integration detail but only lists the collection page | P0/P1 |
| AI prompt task detail/version history | Prompt editor exists, but prompt detail/approval lifecycle is not clearly inventoried | P0/P1 |
| AI validation failure detail | Required to diagnose structured JSON/grounding failures | P1 |

### 2.4 State screens missing from inventory

The architecture has a good shared state matrix, but the inventory should tie these states to
specific routes:

- No Internet during payment return or webhook polling
- Session expiry during booking/claim/prompt editing
- Provider unavailable during AI generation
- Inventory changed after room selection
- Price changed before payment
- Booking cancellation not allowed by policy
- Payment succeeds but webhook is delayed
- Payment succeeds but booking confirmation fails
- Notification delivery fails while booking remains confirmed
- Map provider quota/error
- Weather stale versus weather unavailable
- Upload virus/type/size rejection for partner evidence/media
- Duplicate Place ID or claim conflict
- AI output passes JSON schema but fails grounding validation

These should be listed under the relevant screen rather than only in a global matrix.

---

## 3. Missing User Flows

### F-01 — Independent Booking History flow

Current coverage has Booking List and Booking Detail, but the architecture does not make the
independent Booking section a first-class cross-platform flow.

Recommended:

```text
Profile / Booking shortcut / confirmation / notification
→ Bookings hub
→ Upcoming | Pending | Completed | Cancelled
→ Booking detail
→ Map / support / cancel / add to trip
```

### F-02 — Create Trip flow

Recommended:

```text
Trips → Create trip
→ blank trip or AI Planner
→ Draft itinerary
→ Save privately
→ complete/edit
→ publish/share review
```

### F-03 — Complete Trip flow

Recommended:

```text
Upcoming trip
→ In-progress trip
→ Completion signal
→ Completion summary
→ Review eligibility
→ Share/publish community trip
```

### F-04 — Payment success but booking confirmation delayed

The source explicitly relies on webhook verification. The flow needs a branch:

```text
Payment provider says success
→ webhook not yet verified
→ Payment received / booking confirmation pending
→ poll/reconcile
→ confirmed OR manual support/recovery
```

The UI must not show a misleading generic “payment failed”.

### F-05 — Inventory or price changes after selection

The architecture mentions unavailability and price change states, but not the full decision flow:

```text
Selected room
→ availability/price recheck
→ unchanged → continue
→ changed → show difference and re-confirm
→ unavailable → alternatives/date change/cancel
```

### F-06 — Partner listing activation flow

Needed to connect partner setup to the booking rule:

```text
Approved claim
→ complete profile
→ add rooms
→ add prices
→ add inventory
→ pass readiness validation
→ Activate bookable listing
```

### F-07 — AI output rejected after generation

Recommended:

```text
AI generation
→ structured JSON validation
→ grounding/fact validation
→ pass → itinerary result
→ fail → show safe failure, retain inputs, retry/fallback/support
```

### F-08 — Community publish moderation flow

Recommended:

```text
Private trip
→ publish review
→ privacy/content check
→ pending moderation OR published
→ rejected/needs edits → edit and resubmit
```

### F-09 — Claim conflict/dispute flow

Source context defines disputes and evidence. Add:

```text
Claim conflict
→ admin review
→ request evidence
→ approve/reject/retain existing ownership
→ notify partner(s)
```

### F-10 — Review eligibility flow

Define separate rules for:

- completed booking review;
- completed trip review;
- review pending moderation;
- review rejected/edited;
- user has no eligible verified signal.

---

## 4. Business Logic Issues

No direct violation of the main non-partner, partner, claim, AI grounding, clone-trip or Verified
Trip rules was found. The architecture reflects these rules correctly in principle.

The following business-UX gaps remain:

### BL-01 — “Partner” versus “bookable” needs stronger separation

The document correctly says partner status alone is insufficient. However, screen inventory badges
mostly use `Bookable on VivuGo`, `Partner verified` and `Discovery only`, without defining the exact
truth table for combinations.

Recommended truth table:

| Partner verified | Active listing | Valid inventory | UX state |
|---|---|---|---|
| No | No | No | Discovery only |
| Yes | No | No | Verified partner, not bookable |
| Yes | Yes | No | Temporarily unavailable |
| Yes | Yes | Yes | Bookable on VivuGo |
| No | Yes | No | Discovery only; no VivuGo booking |

### BL-02 — AI tool data and freshness need a user-facing contract

The architecture says AI shows grounding and freshness, but it does not define what happens when
different tools return conflicting or stale data. Add a rule for:

- source precedence;
- timestamp display;
- conflict warning;
- stale threshold;
- conservative fallback.

### BL-03 — “Add to itinerary” for discovery-only content needs a stronger rule

The architecture allows adding discovery-only content if data is sufficiently grounded. This is
reasonable, but the user must see that it is a planning reference, not a confirmed booking or
availability item. Define a “reference-only itinerary item” state.

### BL-04 — Verified Trip evidence hierarchy is incomplete

The architecture correctly prevents self-labeling, but should distinguish:

```text
User marked complete = weak signal
Booking confirmed = stronger signal
Check-in = strong signal
Backend completion evidence = strong signal
```

The badge threshold must be defined before visual treatment.

### BL-05 — Cancellation/refund ownership is unresolved

The source has cancellation states but not final provider/refund policy. The review should not
invent the policy, but the visual architecture must include a placeholder for:

- eligible/not eligible;
- refund estimate/unknown;
- partner notification;
- admin approval if required;
- pending refund.

---

## 5. Edge Cases

### Coverage that is already good

The architecture explicitly covers:

- loading;
- empty;
- error;
- success;
- no internet;
- permission denied;
- no result;
- unavailable;
- payment pending;
- payment failed;
- booking pending;
- booking failed;
- session expired;
- stale data;
- partial failure;
- unauthorized;
- destructive confirmation.

It also contains good recovery rules: preserve query/filter, retain last valid itinerary, retain
payment reference where possible and separate notification failure from booking failure.

### Edge cases that need explicit route-level treatment

1. Payment provider reports success but backend webhook is delayed.
2. Room inventory changes between selection and payment.
3. Price changes between selection and payment.
4. Booking is created but email/push notification fails.
5. Cancellation is requested but refund is pending.
6. Cancellation is disallowed by accommodation policy.
7. AI produces valid JSON but a place, price or opening hour fails grounding.
8. AI provider timeout with no fallback provider.
9. AI provider succeeds but a backend tool fails partially.
10. Weather is stale and conflicts with user’s date.
11. Google Place result is ambiguous or duplicate.
12. Partner claim conflicts with another approved claim.
13. Partner evidence upload is rejected by type, size or moderation.
14. User loses auth session while editing an itinerary or completing a booking.
15. Map quota/provider error while a booking or itinerary is still usable.
16. User attempts to review without a valid completion/booking signal.
17. Community trip is unpublished after another user derived a trip from it.
18. Original trip owner edits a trip after derived trips exist.
19. User attempts to delete a trip that contains a booking.
20. Network reconnects after an optimistic like/comment/cancel action.

These do not all require new screens, but each needs a named state, owner and recovery destination.

---

## 6. Navigation Issues

### N-01 — Booking route ambiguity

As described in C-01, Booking must be independent as a route even if it is not a mobile bottom tab.
Current wording risks an inconsistent implementation.

### N-02 — Public web “Lưu trú” and `/explore/accommodations` duplicate meaning

The web header has `Lưu trú`; the route tree has `/explore/accommodations`. This can be valid,
but the canonical route and breadcrumb behavior are not stated. Choose one canonical URL and use
aliases only for entry convenience.

### N-03 — “Trips” mixes personal and community content

The mobile Trips tab contains saved/upcoming/completed/shared trips, while Community is accessed
through Trips/Home. This is workable, but the tab needs an explicit internal segmentation:

```text
My trips | Community
```

Otherwise users may not know whether they are viewing private plans or public social content.

### N-04 — Profile is overloaded

Profile currently contains account, bookings, favorites, notifications, preferences, settings and
partner entry. This is acceptable as a hub, but Booking and Favorites must be first-class visible
shortcuts, not buried settings rows.

### N-05 — Admin navigation is complete but some modules are too broad

`Places & content`, `Trips & community`, and `Notifications & email` combine multiple governance
responsibilities. For visual design, use grouped sub-navigation and direct routes so users do not
lose the distinction between catalog, moderation and communication.

### N-06 — Admin and AI screen IDs are not route-safe

The duplicate AI IDs create navigation and design handoff ambiguity. Rename before visual design.

### N-07 — Partner pending/approved navigation needs explicit permission behavior

The document says pending partners cannot access certain actions, but it does not specify whether
those items are hidden, disabled with explanation or visible as locked steps. Choose one pattern.
Recommended: keep required next steps visible; hide unrelated operational data; show locked reasons
for gated features.

### N-08 — Mobile web versus Flutter navigation needs a clear difference

The architecture says public web is responsive and mobile app has five bottom tabs, but it does not
state whether mobile web uses bottom navigation or compact header navigation. The Design System
suggests mobile web bottom navigation, but this should be made explicit before visual design.

---

## 7. UX Improvements

### 7.1 Make the product feel like a real travel platform

The current architecture already avoids a simple CRUD structure through:

- discovery and source freshness;
- map/list exploration;
- real availability and booking states;
- AI tool grounding;
- route/weather constraints;
- trip cloning and fingerprints;
- community ranking modes;
- partner verification;
- admin auditability.

To strengthen this further:

1. Add a clear “trip lifecycle”: draft → planned → upcoming → in progress → completed → shared.
2. Add a “booking lifecycle” timeline visible to traveler, partner and admin with role-specific detail.
3. Add reference-only itinerary items for discovery-only places.
4. Add source/freshness affordances consistently, not only on AI screens.
5. Add booking support/recovery as a first-class user goal.
6. Define what the user can do when no valid hotel inventory exists.
7. Separate personal trips from Community in the Trips IA.
8. Define cancellation and refund behavior before styling the Booking Detail page.

### 7.2 Improve AI trust

Add to the AI result and AI Control Center architecture:

- source list per itinerary item;
- “last checked” timestamp;
- unknown/unverified fact treatment;
- tool failure summary;
- validation result before publish/save;
- last valid itinerary recovery;
- prompt/provider version shown to AI operator, not ordinary traveler;
- user-facing explanation without exposing sensitive prompts.

### 7.3 Improve admin operability

Admin should have explicit queues, not only catalogs:

- claims queue;
- payment/webhook anomaly queue;
- moderation/report queue;
- stale-data queue;
- AI validation failure queue;
- integration outage queue.

Each queue needs owner, severity, status, SLA placeholder and resolution history.

### 7.4 Improve partner activation

Add a visible listing readiness checklist:

```text
Claim approved
→ profile complete
→ media ready
→ room type created
→ price configured
→ inventory configured
→ policies configured
→ listing ready
→ activate bookable status
```

This makes the business rule “Partner status does not equal bookable” understandable.

---

## 8. Recommended Changes

Do not apply these automatically. They are proposed changes for confirmation.

### Required before visual design

1. Clarify Booking as a first-class route while keeping five mobile tabs.
2. Rename duplicate AI screen IDs to globally unique prefixes.
3. Move cancellation eligibility/request/result into P0 or explicitly remove cancellation from the
   MVP promise and document that decision.
4. Add Partner Customers module and scoped customer detail.
5. Add explicit Create Trip, Publish Trip and Trip Completion flows.
6. Add payment-success/webhook-delay and inventory/price-recheck branches.
7. Add explicit booking/payment detail routes to the inventory.
8. Add canonical public web route rules for Lưu trú/accommodations.
9. Define My Trips versus Community segmentation.
10. Define mobile web navigation separately from Flutter navigation.

### Recommended before or during visual design

11. Add listing readiness and activation flow for partners.
12. Add AI grounding conflict/stale-data behavior.
13. Add reference-only itinerary item state.
14. Add review eligibility and Verified Trip evidence hierarchy.
15. Add explicit admin queues for reports, payment anomalies, stale data and AI failures.
16. Add privacy/publish moderation flow for community trips.
17. Add role-specific visibility for pending partner and AI operator.
18. Add per-route state mapping for critical transaction edge cases.

### Suggested decision record

Before approving visual design, record decisions for:

- public web scope;
- auth gates;
- payment/cancellation/refund behavior;
- map provider and map priority;
- weather provider and stale threshold;
- first AI provider/model;
- AI operator permission model;
- evidence requirements;
- community privacy defaults;
- trip fingerprint visibility;
- notification channels;
- language and theme scope;
- first visual pass scope.

---

## 9. Ready for Visual Design?

# NOT READY FOR VISUAL DESIGN

The architecture is strong enough to proceed toward a second UX architecture revision, but not yet
safe to hand to visual design because the following decisions can materially change the screens and
navigation:

- Booking independence;
- unique screen IDs and reliable screen count;
- cancellation priority and refund states;
- Partner Customers;
- Create Trip / Publish / Completion lifecycle;
- webhook-delay and inventory/price-recheck flows;
- public web/mobile-web navigation distinction.

Once these are resolved, the architecture can become **READY FOR VISUAL DESIGN** without changing the
core business logic. The current work should not yet be sent to Stitch as the final screen contract;
Stitch may be used only for exploratory references until the blockers are accepted or corrected.
