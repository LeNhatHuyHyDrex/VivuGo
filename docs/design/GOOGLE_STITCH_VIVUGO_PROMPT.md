# Google Stitch Prompt — VivuGo Complete Product UI

Copy the full prompt below into Google Stitch. Generate a coherent multi-screen design system and clickable high-fidelity prototype, not isolated pretty screens.

---

## PROMPT START

Design a complete, production-minded UX/UI system and clickable prototype for **VivuGo**, a Vietnam-first travel platform. VivuGo combines destination discovery, hotel/homestay/villa discovery and booking, restaurant/place discovery, maps and routes, weather intelligence, AI itinerary planning, saved/community trips, reviews, payments, notifications, partner operations and a full admin console.

This is a design task only. Do not generate backend code. Do not invent real API data, prices, availability, ratings, addresses, weather or opening hours. Use believable demo content clearly marked as sample data. The interface must communicate which data is verified, fresh, AI-generated, discovery-only or bookable.

Create a coherent responsive design system and clickable prototype covering:

1. Traveler web experience
2. Traveler mobile app experience, designed for Flutter and a 375px baseline
3. Partner dashboard
4. Admin dashboard
5. Admin AI Control Center for providers, models, prompts, tools, safety, versions, testing and observability

The product should feel beautiful, editorial and travel-specific, while remaining practical, trustworthy and buildable for a Next.js + Tailwind web app and a Flutter mobile app.

## Product idea

VivuGo is a “living atlas of Vietnam”: it helps people discover a destination, understand what is real, generate a realistic itinerary, adjust it, book where inventory exists, complete the trip and share it with the community.

Core promise: **Discover a place that fits you, shape a realistic trip around it, and move from inspiration to an actionable plan without losing trust in what is real.**

Important business rules:

- A non-partner place can be discovered but cannot show “Book now” unless VivuGo has valid inventory.
- A partner cannot claim a business by typing an arbitrary name. They must select an existing Google Place / Place ID, submit evidence, pass verification and receive admin approval.
- Partner status must not automatically outrank a better non-partner result.
- Discovery Score is VivuGo’s internal score; never call it Google ranking.
- AI cannot invent price, availability, rating, address, weather, distance or opening hours.
- AI is an assistant, not a database. It uses backend tools and a structured JSON response.
- Payment is not successful until backend/webhook verification confirms it.
- “Use This Trip” creates a derived copy; it does not modify the original trip.
- Verified Trip is shown only when the verification logic supports it.

## Visual concept: Living Atlas of Vietnam

Create a contemporary travel journal merged with a precise trip-planning tool.

The signature visual motif is a **route ribbon**: a thin indigo-to-sky line that appears only when representing an actual journey, itinerary sequence, map route or booking completion. It should connect discovery, plan and booking visually.

Use authentic Vietnamese travel imagery: Ha Long Bay, Da Nang coast, Hoi An lantern streets, Ha Giang mountain roads, Da Lat highlands, Mekong river life, Hue architecture, Vietnamese food and human-scale travel moments. Use consistent editorial photography crops and readable scrims over images. Do not use random stock-photo collages.

Avoid generic SaaS card grids on the consumer interface. Avoid excessive glassmorphism, neon, floating gradient blobs, dark-tech robot aesthetics and gradients on every component. Use cards to express hierarchy, not as decoration.

## Brand and design tokens

Use these tokens consistently across web, mobile, partner and admin:

Primitive palette:

- Ink: #102238
- Ink soft: #31445B
- Paper: #F6F8F7
- White: #FFFFFF
- Jade: #0E8175
- Jade deep: #08645E
- Sky: #4EA8DE
- Indigo: #4436A8
- Indigo deep: #2B236F
- Sun: #F4B942
- Terracotta: #D97455
- Coral: #E76F51
- Success: #16805B
- Warning: #B77700
- Danger: #C63D42

Semantic usage:

- Light canvas: Paper; raised surface: White; primary text: Ink; secondary text: Ink soft.
- Dark canvas: #0D1724; dark raised surface: #162536; primary text: #F6F8F7.
- Primary action: Jade deep.
- AI action and AI surfaces: Indigo.
- Discovery highlights: Sun, used sparingly.
- Destructive: Danger.
- Focus ring: Sky, 2px visible outline.
- Borders: #DCE5E6.

Allowed gradients only:

1. Dawn route: Indigo to Sky, for AI Planner hero and active route ribbon.
2. Coastal wash: Jade to Sky, for selected discovery moments.
3. Sunset accent: Terracotta to Sun, only for trip completion or celebratory success.

Do not put essential text on low-contrast gradients. Do not use gradients on all cards.

Typography:

- Headings: Be Vietnam Pro, weight 600–700.
- Body/UI: Noto Sans, weight 400–600.
- Vietnamese text must render correctly.
- Use sentence case, not all-caps labels.
- Base body 16px web and 16sp mobile.
- Type scale: 12, 14, 16, 20, 24, 32, 44/48 for major hero only.
- Use tabular numerals for prices and metrics.

Layout and shape:

- 4px base unit; preferred spacing 8, 12, 16, 24, 32, 48, 64.
- Consumer hero cards radius 24px; normal cards 16px; controls 12px.
- Admin controls 8–12px radius and denser spacing.
- Soft tinted shadows, never harsh pure-black shadows.
- Minimum interactive target 44px/pt.
- Mobile baseline 375px; also show responsive behavior at 768, 1024 and 1440px.

Use consistent SVG icons such as Lucide. Do not use emoji as icons.

## Shared component states

Create reusable components with default, hover, focus, active, disabled, loading, empty, error and success states:

- app shell and navigation
- search field with recent searches and suggestions
- location selector
- date and guest picker
- category chips
- destination cards
- accommodation cards
- restaurant/place cards
- map panel and route ribbon
- weather strip with data freshness
- AI badge and AI explanation drawer
- itinerary timeline
- booking summary and price breakdown
- status badges
- review composer
- community trip card
- partner verification stepper
- admin data table and filter bar
- bulk action toolbar
- metric cards and charts
- provider configuration form
- prompt editor with version diff
- tool permission matrix
- AI playground
- audit timeline
- empty, error and offline states

## A. Traveler web screens

Create these screens and link them in a clickable flow:

### 1. Home

Desktop and mobile responsive versions.

- Editorial hero image from Vietnam.
- Headline in Vietnamese: “Lên kế hoạch cho chuyến đi đáng nhớ.”
- Main search: “Bạn muốn đi đâu?” with location icon and recent search behavior.
- Primary CTA: “Lập chuyến đi với AI”, visibly labeled AI.
- Secondary discovery CTA: “Khám phá điểm đến”.
- Suggested destinations with large photography.
- Nearby places with distance, weather and open-now status.
- Popular accommodation rail: hotel, homestay and villa.
- Restaurant and place rail.
- Community Trips section with “Use This Trip”.
- Weather teaser.
- Show one restrained route ribbon connecting hero discovery to planner CTA.

### 2. Explore results

- Desktop split view: filterable result list on the left and map on the right.
- Mobile: result list with expandable map bottom sheet.
- Filters: Hotel, Homestay, Villa, Restaurant, Places, price, rating, distance, open now, bookable only.
- Each result shows photo, name, category, rating/source, distance, Discovery Score when available,
  freshness, partner verified badge and either “Bookable on VivuGo” or “Discovery only”.
- Use a quiet empty state: “Chưa có kết quả phù hợp. Thử mở rộng khu vực hoặc bỏ bớt bộ lọc.”
- Add filter loading skeletons and error state with retry.

### 3. Accommodation detail

- Large photo gallery.
- Name, category, rating and review count.
- Verified partner / discovery-only status.
- Address, map, weather and nearby places.
- Amenities and policies.
- Room type list with dates, guests, price and availability.
- Sticky booking summary on desktop; bottom CTA sheet on mobile.
- Only show “Đặt ngay” when valid VivuGo inventory exists.
- For discovery-only listing, show “Xem trên bản đồ” or “Mở nguồn đặt phù hợp”, never book directly.

### 4. Place and restaurant detail

- Gallery, category, rating, hours, open/closed state, distance and address.
- Weather-aware suggestion.
- Map route CTA.
- Save/favorite and share.
- Nearby restaurants or places.
- Opening-hours warning in the itinerary when relevant.

### 5. AI Planner wizard

Create a calm, friendly but precise multi-step experience:

Step 1: Destination
Step 2: Dates and travelers
Step 3: Budget
Step 4: Travel style and interests
Step 5: Transport and weather preference
Step 6: Review constraints

Use selectable chips and progressive disclosure instead of a giant form.

During generation, show real-looking but clearly sample process phases:

- Đang xác thực địa điểm
- Đang kiểm tra giờ mở cửa
- Đang kiểm tra thời tiết
- Đang tính tuyến đường
- Đang cân bằng ngân sách

Show “AI-generated, checked against VivuGo data” and a freshness timestamp. Add a visible “AI” label,
feedback buttons and “Regenerate”. Never impersonate a human.

### 6. Itinerary editor

- Trip title, destination, date range, budget, traveler count.
- Day tabs and route ribbon.
- Timeline cards with time, duration, place, travel mode, source and open-hours warning.
- Actions: remove, replace, favorite, reorder, optimize with AI, change budget and change time.
- Explain why an alternative was chosen.
- “Save as original trip” or “Create derived trip”.
- Show loading state when AI is re-optimizing and preserve old plan until replacement is valid.

### 7. Booking flow

Show the full flow:

Search → detail → select room → dates → guests → price → payment/demo payment → confirmation.

Screens:

- booking details
- guest information
- price breakdown
- payment choice / VietQR demo
- payment pending
- payment failed or expired
- server-confirmed success
- booking confirmation with booking code

Use explicit states: PENDING_PAYMENT, PAID, CONFIRMED, COMPLETED, EXPIRED, PAYMENT_FAILED,
CANCEL_REQUESTED, CANCELLED. Never show success from a client-only flag.

### 8. Trips and Community

- Tabs: Saved, Upcoming, Completed, Shared.
- Trip detail with itinerary, photos, budget, likes, comments, follows, rating and Use This Trip.
- Original Trip / Derived Trip labels.
- Verified Trip badge only when justified.
- Sort modes: Trending, Most liked, Highest rated, Most used, Most followed, Newest.
- Include content moderation/report states.

### 9. Profile and settings

- User profile and preferences.
- Saved places and trips.
- Bookings.
- Notifications.
- Language, theme, privacy and accessibility.
- AI preference disclosure.
- Sign out and account security.

## B. Traveler mobile app screens

Recreate the core consumer flow for Flutter, optimized for 375px width and thumb reach.

Bottom navigation with exactly five items:

1. Home
2. Explore
3. AI Planner
4. Trips
5. Profile

Screens required:

- mobile Home
- search overlay with recent and trending searches
- explore list and map bottom sheet
- accommodation detail with bottom booking CTA
- place/restaurant detail
- AI planner steps
- AI generation progress
- itinerary day view and edit actions
- booking/payment status
- confirmation
- trips and community detail
- profile/settings
- loading, offline, error and empty states

Use safe areas, 44pt touch targets, bottom-sheet patterns and visible back behavior.

## C. Partner dashboard

Create a separate authenticated responsive web app with a denser operational visual language but the same tokens.

Navigation:

Overview · Accommodation · Rooms & inventory · Prices · Bookings · Reviews · Promotions · Policies · Verification · Profile.

Screens:

### Partner overview

- booking count
- occupancy/inventory health
- revenue placeholder marked sample
- pending actions
- recent bookings
- verification status
- listing quality checklist

### Find and claim business

- Search existing Google Place
- Select exact Place ID
- Confirm business identity
- Upload evidence
- Review submission
- Status stepper: Draft → Submitted → Under review → Approved / Rejected / Need more information

### Accommodation editor

- photos and media metadata
- name and description
- address
- amenities
- partner status
- rooms
- prices
- availability calendar
- policies
- preview listing

### Rooms and inventory

- room types
- capacity
- price
- calendar grid
- inventory status
- validation warnings

### Bookings

- pending / paid / confirmed / completed / cancelled
- guest details
- payment verification badge
- booking detail drawer
- no arbitrary partner payment confirmation

### Reviews, promotions and policies

- respond to reviews
- promotion draft and approval status
- cancellation and house policies

## D. Admin dashboard

Create a full desktop-first admin console with responsive fallback. It must not look like a consumer travel page. Use a dark indigo left rail, light raised workspace, compact cards, readable tables, strong status labels and excellent filtering.

Navigation:

Overview · Users & roles · Partners · Claims & verification · Places & content · Accommodations · Rooms & inventory · Bookings · Payments · Trips & community · Reviews & moderation · AI Control Center · Integrations · Notifications & email · Analytics · System settings · Audit logs.

### Admin overview

Show:

- active users
- bookings
- payment states
- pending claims
- moderation queue
- AI spend and latency
- recent operational timeline
- failed payment/webhook anomaly alerts
- source freshness warning

Include chart labels, legends and accessible colors.

### Users and roles

- search and filters
- user profile drawer
- role USER / PARTNER / ADMIN
- suspend/restore
- auth provider status
- audit history
- permission matrix

### Partner claims and verification

- queue of claims
- Place ID and business evidence comparison
- document/image preview
- approve, reject, request more information
- conflict resolution
- immutable action history

### Places, restaurants and accommodations

- source and freshness
- partner status
- verification status
- publish/unpublish
- duplicate/merge review
- Discovery Score explanation
- content correction and moderation

### Rooms, prices and inventory

- calendar and table views
- availability
- pricing
- policy validation
- audit history

### Bookings and payments

- booking state machine
- payment state machine
- webhook verification log
- refunds and cancellation workflow
- booking ownership checks
- clear distinction between client event and server-confirmed result

### Trips, reviews and moderation

- original/derived trip grouping
- trip fingerprint groups
- moderation queue
- reported comments
- reviews and ratings
- ranking mode configuration

### Content and media

- Cloudinary metadata
- file type/size status
- alt text
- crop preview
- source attribution
- moderation and delete/archive action with confirmation

### Notifications and email

- email templates
- push templates
- delivery logs
- retry state
- opt-out and preferences

### Integrations

Show cards for Google Maps/Places/Routes, Firebase Auth/FCM, Cloudinary, weather provider,
email provider, payment provider and AI provider. Do not show raw secrets. Use masked key status,
server-side secret reference, connection status and Test connection.

### System settings

- feature flags
- rate limits
- environment label
- maintenance/read-only mode
- source freshness thresholds
- default locale and timezone

### Audit logs

- actor
- action
- target
- before/after summary
- timestamp
- session/IP metadata where legally allowed
- filter and export with PII redaction

## E. Admin AI Control Center — must be detailed

Create a dedicated admin module at **Admin → AI Control Center** with tabs:

### AI Overview

- active provider and model
- health status
- request volume
- latency p50/p95
- error rate
- estimated token/cost usage
- fallback status
- last deployment
- recent rejected outputs

### Providers and models

Provider cards for OpenAI-compatible, Anthropic-compatible or another provider selected later.
Fields:

- display name
- provider type
- base URL
- model name
- API key status, masked only
- server-side environment secret reference
- timeout
- retry policy
- temperature
- max tokens
- enabled/disabled
- test connection

Never display or store a raw API key in the UI. Make the secret ownership clear.

### Prompt Registry

Prompts grouped by task:

- intent parser
- itinerary planner
- itinerary re-optimizer
- explanation writer
- safety/fact checker

Each row: prompt name, version, Draft/Testing/Active/Archived status, owner, updated time,
usage and validation score.

### Prompt Editor

- system prompt
- developer rules
- user template
- variables
- tool policy
- output JSON schema
- prohibited claims
- language and tone
- syntax highlighting
- variable helper panel
- side-by-side diff
- save draft
- submit for test
- publish
- rollback
- approval requirement

Make these guardrails highly visible:

- do not invent price
- do not invent availability
- do not invent rating
- do not invent address
- do not invent weather
- do not invent distance
- do not invent opening hours

### AI Playground

Inputs: sample destination, dates, number of travelers, budget, interests, transport and weather preference.

Output panels:

- selected provider/model
- prompt version
- tool calls made
- grounded source data
- structured itinerary JSON
- schema validation
- rejected claims
- latency
- estimated cost
- test-only label

### Tools and grounding

Permission matrix for:

- searchPlaces()
- searchAccommodations()
- searchRestaurants()
- getWeather()
- calculateRoute()
- calculateRanking()
- getAvailability()
- database read facade

Each tool needs enabled state, scope, schema, timeout and last error. Clearly state: AI never has raw database access.

### Safety and policies

- schema validation
- grounded-data requirement
- source freshness threshold
- PII redaction
- prompt injection defense
- rate limit
- budget ceiling
- fallback model
- escalation behavior

### Versions and rollout

- version history
- side-by-side diff
- test pass rate
- staged rollout percentage
- active version
- activate
- rollback
- approval record
- audit event

### Observability

- request traces
- token usage
- cost
- latency
- failure categories
- rejected output samples with redaction
- provider incidents
- user feedback
- export logs with PII and secrets redacted

Use indigo to identify AI surfaces. Avoid robot imagery and “magic” language. This is a serious operations console.

## Motion and animation rules

Use purposeful, subtle motion. Motion must communicate hierarchy, progress, continuity or feedback.

- Hero reveal: image and headline fade/translate 8–16px, 500–700ms.
- Scroll reveals: opacity plus 8–16px rise, 300–450ms, stagger 40–80ms, no more than 8 items.
- Hover card: translateY 4px and soft shadow, 200–250ms; no aggressive zoom.
- Route ribbon: draw only when an actual route is created or updated; never loop.
- AI progress: transition between real backend phases, never show a fake endless spinner.
- Itinerary reorder: spring layout transition preserving spatial continuity.
- Booking success: restrained terracotta/sun completion moment, no confetti overload.
- Admin tables: simple 150–220ms state transitions; no bouncy motion.
- Never animate width/height when transform/opacity can do the job.
- Honor prefers-reduced-motion: show final readable states, disable parallax and scroll scrub.
- Preserve keyboard focus during transitions.
- Target 60fps on mid-range mobile; reserve more elaborate motion for hero moments only.

## Accessibility and quality gates

- WCAG AA contrast minimum.
- Visible keyboard focus rings.
- Semantic hierarchy and labels.
- Inline field errors and actionable empty states.
- No hover-only features.
- 44px/pt minimum touch targets.
- Alt text for meaningful travel images.
- Decorative imagery marked decorative.
- Loading states reserve layout space and avoid cumulative layout shift.
- Payment, moderation and verification statuses cannot rely on color alone.
- AI-generated content always labeled as AI-generated.
- Show freshness/source/verification status wherever facts matter.
- Include light and dark theme previews, but keep the consumer default light and the admin workspace light with dark indigo navigation.

## Prototype interactions to wire

- Home search → Explore results.
- Explore result → detail.
- Detail → map / book or discovery-only external-source action.
- Home AI CTA → planner wizard → generation progress → itinerary editor.
- Itinerary edit → replacement drawer → AI re-optimization progress → updated itinerary.
- Accommodation detail → booking flow → payment pending → confirmed booking.
- Trip card → trip detail → Use This Trip → derived trip editor.
- Partner claim → verification stepper → partner overview after approved state.
- Admin sidebar → every management module.
- Admin AI Control Center → provider → prompt registry → editor → playground → publish/rollback.

Generate the prototype as a coherent system with reusable components, not a gallery of unrelated screens. Use realistic Vietnamese labels and sample content. Keep copy concise, clear and trustworthy.

## PROMPT END
