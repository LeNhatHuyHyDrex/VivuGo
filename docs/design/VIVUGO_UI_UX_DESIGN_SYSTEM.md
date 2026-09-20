# VivuGo — Product UI/UX Design Direction

> Design brief and system foundation derived from `PROJECT_CONTEXT_VivuGo.md`.
> This is a design specification, not implementation code.

## 1. Product understanding

VivuGo is a Vietnam-first travel platform combining:

- destination, place and restaurant discovery;
- hotel, homestay and villa discovery with bookable inventory;
- an AI travel planner that creates and re-optimizes itineraries;
- maps, routes and weather intelligence;
- saved and shared community trips;
- booking, payment, notification and review flows;
- partner operations and a full admin console.

The MVP is a demo-scale modular monolith, but the experience must feel like a trustworthy,
production-quality product. The core promise is:

> Discover a place that fits you, shape a realistic trip around it, and move from inspiration
to an actionable plan without losing trust in what is real.

## 2. Users and jobs

### Traveler / user

- Wants inspiration quickly, then needs reliable facts.
- Searches by destination, mood, activity, location, price and date.
- Needs to distinguish discovery-only listings from bookable VivuGo inventory.
- Uses AI for a plan, but must see that recommendations are AI-generated and grounded in backend data.
- Edits the plan, saves it, books accommodation, completes the trip, reviews and shares it.

### Partner

- Starts with an existing Google Place / business result, never a free-form ownership claim.
- Submits evidence, waits for admin approval, then manages accommodation, rooms, inventory,
  prices, policies, bookings and reviews.
- Needs a calm operational dashboard with clear business status, not a consumer-style moodboard.

### Admin

- Manages users, roles, partner claims, verification evidence, accommodations, places,
  restaurants, trips, reviews, comments, reports, bookings, payments, notifications, content,
  system settings, external integrations, audit logs and AI configuration.
- Needs explainable status, batch actions, filters, risk flags and a complete audit trail.

### AI operator / admin role

- Configures AI provider connection without exposing secrets.
- Chooses active provider/model, sets base URL and model metadata, manages encrypted key status,
  tool permissions, prompts, versions, rollout, rate limits, cost budgets, safety rules, test cases,
  output schema, validation failures, latency and usage.
- The UI must make clear that the AI cannot directly access the database and cannot invent price,
  availability, rating, address, weather, distance or opening hours.

## 3. Experience architecture

### Consumer navigation: web

Primary nav: **Khám phá · Lưu trú · Nhà hàng · Trips · AI Planner**.
Secondary: search, location, weather, notifications, profile, bookings.

On desktop, use a compact top navigation with a persistent AI Planner entry. On mobile web,
use a bottom navigation with at most five destinations: Home, Explore, Planner, Trips, Profile.
Bookings live inside Profile and Trip detail, with a prominent shortcut after purchase.

### Consumer navigation: Flutter mobile

Bottom tabs:

1. Home
2. Explore
3. AI Planner
4. Trips
5. Profile

Use a floating or inline contextual action for "Book now" only where inventory is confirmed.
Do not make Booking a sixth bottom-tab item.

### Partner navigation

Overview · Accommodation · Rooms & inventory · Prices · Bookings · Reviews · Promotions ·
Policies · Verification · Profile.

### Admin navigation

Overview · Users & roles · Partners · Claims & verification · Places & content ·
Accommodations · Rooms & inventory · Bookings · Payments · Trips & community · Reviews & moderation ·
AI control center · Integrations · Notifications & email · Analytics · System settings · Audit logs.

## 4. Visual direction: "Living Atlas of Vietnam"

The design should feel like a contemporary travel journal merged with a precise trip-planning tool.
Do not use a generic SaaS dashboard aesthetic for the consumer product. Use the visual language of
Vietnamese geography: jade water, indigo twilight, warm sunlight, terracotta roofs, misty highlands,
and coastal sky — abstracted into a disciplined digital system.

The memorable element is **the route ribbon**: a thin indigo-to-sky route line that appears in trip
cards, itinerary timelines and map overlays. It visually connects discovery, itinerary and booking.
It is not a decoration everywhere; use it only where there is an actual journey or sequence.

Use large, authentic destination photography with a consistent editorial crop. Prefer imagery that
shows Vietnamese landscapes, architecture, food and human-scale travel moments. Never use random
stock images or put text over busy imagery without a readable scrim.

Do not use excessive glassmorphism, floating gradients, neon, or identical rounded cards everywhere.
Cards express hierarchy: hero cards are generous and image-led; content cards are quiet; admin cards
are dense and functional.

## 5. Design tokens

### Primitive palette

- Ink: `#102238`
- Ink soft: `#31445B`
- Paper: `#F6F8F7`
- White: `#FFFFFF`
- Jade: `#0E8175`
- Jade deep: `#08645E`
- Sky: `#4EA8DE`
- Indigo: `#4436A8`
- Indigo deep: `#2B236F`
- Sun: `#F4B942`
- Terracotta: `#D97455`
- Coral: `#E76F51`
- Success: `#16805B`
- Warning: `#B77700`
- Danger: `#C63D42`

### Semantic colors

- `surface.canvas`: Paper in light mode; `#0D1724` in dark mode.
- `surface.raised`: White in light mode; `#162536` in dark mode.
- `surface.inverse`: Ink; use for high-contrast hero and admin navigation surfaces.
- `content.primary`: Ink; never use pure black.
- `content.secondary`: Ink soft.
- `content.onAccent`: White for Jade/Indigo deep backgrounds.
- `action.primary`: Jade deep; hover Jade.
- `action.ai`: Indigo; use only for AI actions and explainable AI states.
- `action.sun`: Sun for discovery highlights, not body text.
- `border.subtle`: `#DCE5E6`.
- `focus.ring`: Sky with a 2px visible outline.

### Gradient rules

Use at most three gradients:

1. **Dawn route:** Indigo → Sky, for AI Planner hero and active route ribbon.
2. **Coastal wash:** Jade → Sky, for selected discovery moments.
3. **Sunset accent:** Terracotta → Sun, only for trip completion or celebratory success.

Gradients must not carry essential text contrast, must not be used on every card, and must disappear
or flatten under reduced-motion / low-power presentation when appropriate.

### Typography

- Display and headings: **Be Vietnam Pro**, 600–700.
- Body and UI: **Noto Sans**, 400–600.
- Numbers and operational metrics: Noto Sans with tabular numerals, not decorative mono by default.
- Use sentence case, not all-caps labels.
- Base body size 16px web / 16sp mobile. Minimum secondary text 13px with sufficient contrast.
- Use a restrained scale: 12, 14, 16, 20, 24, 32, 44/48 only for major hero headings.

### Shape, spacing and depth

- 4px base unit; most spacing values 8, 12, 16, 24, 32, 48, 64.
- Consumer hero cards: 24px radius. Standard cards: 16px radius. Controls: 12px radius.
- Admin controls: 8–12px radius; reduce decorative rounding for information density.
- Soft tinted shadows, never heavy pure-black shadows.
- Minimum interactive target: 44×44px/pt.

## 6. Shared component language

Create a component inventory before screens:

- App shell and responsive navigation
- Search field with recent/popular states
- Location selector and date/guest picker
- Destination chip / category chip
- Photo card and horizontal recommendation rail
- Accommodation card with rating, price, partner/bookable badge and Discovery Score
- Place/restaurant card with open status and distance
- Map panel with route ribbon and bottom sheet
- Weather strip with source freshness
- AI badge, AI explanation drawer and feedback controls
- Itinerary day timeline with reorder, remove, replace and optimize actions
- Booking summary, price breakdown and verified payment status
- Review composer and community trip card
- Partner verification stepper
- Admin data table, filter bar, bulk action toolbar, status badge, audit timeline
- Metric card, line/bar chart, empty/error/loading states
- Provider form with secret status, test connection action and no raw secret display
- Prompt editor with version history, diff view, test playground, publish/rollback controls
- Tool permission matrix and AI output schema viewer

Every component needs default, hover/focus, active, disabled, loading, empty, error and success states.

## 7. Consumer screens

### Home / web and mobile

- Editorial hero: destination photo, search field, short promise: "Lên kế hoạch cho chuyến đi đáng nhớ."
- Primary AI entry: "Lập chuyến đi với AI" with visible AI label.
- Suggested destinations based on verified content and user preference.
- Nearby strip with distance, weather and open-now status.
- Accommodation, restaurant and place rails.
- Community trips section with Use This Trip.
- Do not overwhelm with every category at once; prioritize one discovery action and one AI action.

### Explore

- Search results with map/list split on desktop; list plus expandable map on mobile.
- Filters: Hotel, Homestay, Villa, Restaurant, Places, price, rating, distance, open now,
  bookable only.
- Explicit result states: Bookable on VivuGo, Discovery only, Partner verified, data freshness.
- Explain Discovery Score in a small drawer; never call it Google ranking.

### Detail pages

- Image gallery, place facts, rating source, address, hours, weather, map and nearby options.
- Accommodation: room types, dates, guests, amenities, policies, availability, price breakdown,
  book-now CTA only when inventory exists.
- Non-partner discovery: replace Book Now with Open source / View on map.

### AI Planner

A calm, conversational wizard with a visible progress rail:

1. Destination
2. Dates and travelers
3. Budget
4. Travel style and interests
5. Transport and weather preference
6. Review constraints

During generation show a transparent progress state: validating places → checking hours → checking
weather → calculating route → balancing budget. Never pretend the model is a human. Show "AI-generated,
checked against VivuGo data" and a timestamp/freshness note.

### Itinerary editor

- Day tabs and route ribbon.
- Timeline cards with time, duration, source, travel mode and open-hours warning.
- Actions: remove, replace, favorite, reorder, ask AI to optimize, change budget/time.
- On replace, explain why the alternative was chosen.
- Save as original trip or derived trip; never silently mutate the original community trip.

### Booking

Search → detail → room → dates → guests → price → payment/demo payment → confirmation.
Use a clear state machine and server-confirmed status. Payment UI must say "Payment pending" until
backend/webhook confirmation; never render success from a frontend flag alone.

### Trips and community

- Saved, upcoming, completed and shared tabs.
- Trip detail with itinerary, budget, photos, likes, comments, follows, rating and Use This Trip.
- Labels: Original trip, Derived trip, Verified trip only when verification logic supports it.
- Filters: Trending, Most liked, Highest rated, Most used, Most followed, Newest.

## 8. Partner screens

Design a separate operational shell using the same tokens but denser surfaces:

- Overview: booking count, occupancy/inventory health, revenue placeholder, pending actions.
- Find and claim existing place: search Google Place → select exact Place ID → claim → evidence upload →
  submit → under review → approved/rejected/need more info.
- Accommodation editor: gallery, description, amenities, address, room types, price calendar,
  inventory, policies.
- Booking inbox with verified payment status and customer details.
- Reviews and response workflow.
- No partner action may bypass ownership, verification or payment authority rules.

## 9. Admin screens and AI control center

### Admin shell

Desktop-first but responsive. Left rail with grouped navigation, command/search shortcut,
notifications, environment indicator and admin profile. Keep dense tables readable with sticky headers,
column visibility and a mobile card fallback.

### Admin overview

- KPI row: active users, bookings, payment states, pending claims, moderation queue, AI spend/latency.
- Operational timeline: latest claims, failed payments, webhook anomalies, content reports.
- Charts must include labels, legends and non-color indicators.

### Management modules

1. Users, roles and permissions: search, profile, role assignment, suspend/restore, auth status,
   audit history.
2. Partner claims and verification: evidence viewer, place ID comparison, approve/reject/request more,
   conflict resolution, immutable admin action trail.
3. Places, restaurants and accommodations: source freshness, partner status, verification status,
   publish/unpublish, data corrections, duplicate merge review.
4. Rooms, prices and inventory: calendar, availability, pricing, policy validation.
5. Bookings and payments: state machine views, webhook verification, refunds/cancellations,
   never editable from arbitrary client status.
6. Trips and community: fingerprint groups, originals/derived trips, moderation, reports, comments,
   reviews, ranking modes.
7. Content/media: Cloudinary metadata, moderation, allowed source/reference, alt text, crop preview.
8. Notifications/email: templates, delivery logs, retry status, push campaigns and opt-out controls.
9. Analytics: discovery funnel, AI planner completion, booking conversion, cancellation, popular routes.
10. Integrations: Google Maps/Places/Routes, Firebase, Cloudinary, weather, email, payment and AI.
11. System settings: feature flags, environment labels, rate limits, maintenance/read-only mode.
12. Audit logs: actor, action, target, before/after summary, timestamp, IP/session metadata where allowed.

### AI Control Center — required dedicated module

Route: **Admin → AI Control Center**. Split into clear tabs:

1. **Overview:** active provider/model, health, latency p50/p95, request volume, token/cost estimate,
   error rate, fallback state and last deployment.
2. **Providers:** provider cards for OpenAI-compatible API, Anthropic-compatible API or other chosen
   providers. Fields: display name, base URL, model name, API key status (masked; never reveal raw key),
   timeout, retry, temperature, max tokens, region, enabled/disabled, test connection. Store secrets
   server-side only; use environment-backed secret references.
3. **Prompt registry:** prompt list by task: intent parser, itinerary planner, itinerary re-optimizer,
   explanation writer, safety/fact checker. Each item shows version, status Draft/Testing/Active/Archived,
   owner, updated time and usage.
4. **Prompt editor:** system prompt, developer rules, user template, variables, tool policy, output schema,
   prohibited claims, language and tone. Include syntax highlighting, variable reference, preview and
   side-by-side diff. Make factual constraints impossible to miss: no invented price, availability,
   rating, address, weather, distance or opening hours.
5. **Playground:** sample destination, dates, budget and preferences; run against a selected provider/model;
   show tool calls, grounded data sources, structured JSON, validation results, latency and estimated cost.
   Clearly label all output as test data.
6. **Tools and grounding:** allowed tools with descriptions: places, accommodations, restaurants,
   weather, routes, ranking, availability, database read facade. Each tool has enabled state, scope,
   timeout, schema and last error. AI never receives raw database access.
7. **Policies and safety:** JSON schema validation, hallucination guard, source freshness threshold,
   PII redaction, prompt injection defense, rate limits, budget ceiling, fallback model, escalation behavior.
8. **Versions and rollout:** version history, diff, test pass rate, staged rollout percentage,
   activate, rollback, approval requirement and audit entry.
9. **Observability:** request traces, token usage, cost, latency, failure categories, rejected outputs,
   provider incidents and user feedback. Provide exportable logs with secrets and PII redacted.

Use a calm indigo accent for AI surfaces. Avoid a glowing robot aesthetic. AI configuration is an
operations product, not a marketing page.

## 10. Motion language

Use the installed `motion-dev-animations` skill for web Motion.dev implementation. Use the same intent
in Flutter with implicit animations / AnimationController, but do not over-animate the travel product.

- Hero: one gentle image/route-ribbon reveal, 500–700ms.
- Cards: translateY 4px + shadow on hover, 200–250ms; no large zoom.
- Lists: fade + 8–16px rise, 300–450ms, stagger 40–80ms, max 8 items.
- Map route: draw progressively only when route is created or changed; never loop.
- AI generation: step progress transitions between real backend phases; no fake endless spinner.
- Itinerary reorder: spring layout transition preserving spatial continuity.
- Booking success: restrained sunset accent and route completion; no confetti overload.
- Admin tables: no bouncy motion; use 150–220ms state changes and clear status updates.
- Never animate height/width when transform/opacity can do the job.
- Respect `prefers-reduced-motion`; render final readable state, disable parallax/scrub and keep
  keyboard focus stable.
- Target 60fps on mid-range mobile; reserve 120fps ambition for simple transform/opacity effects.

## 11. Accessibility and trust

- WCAG AA contrast, visible keyboard focus, semantic headings, labels and error messages near fields.
- No emoji as icons; use consistent SVG icon set such as Lucide.
- Alt text for destination imagery; decorative images hidden from assistive technology.
- Touch targets at least 44px/pt; no hover-only interaction.
- Always expose AI-generated labels, data freshness and source/verification status.
- Empty states explain what happened and provide a next action.
- Loading states preserve layout dimensions to avoid CLS.
- Never use color alone for booking/payment/moderation states.

## 12. Recommended MVP design order

1. Design tokens and app shell.
2. Consumer Home, Explore, Detail and AI Planner.
3. Itinerary editor, Trips and booking flow.
4. Partner claim and partner overview.
5. Admin overview, claims, bookings and AI Control Center.
6. Remaining admin management modules, review, accessibility and motion audit.
