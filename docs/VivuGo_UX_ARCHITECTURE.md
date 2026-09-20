# VivuGo — UX Architecture

> Status: **UX ARCHITECTURE READY**
>
> Scope: information architecture, navigation, user journeys, business rules, screen inventory,
> states, MVP priority and consistency. This document intentionally contains no Flutter, React,
> Next.js or backend implementation code.
>
> Sources read before writing:
>
> 1. `PROJECT_CONTEXT_VivuGo.md`
> 2. `docs/design/VIVUGO_UI_UX_DESIGN_SYSTEM.md`
> 3. `docs/design/GOOGLE_STITCH_VIVUGO_PROMPT.md`

---

## 1. Product UX principles

### 1.1 Trust before delight

VivuGo is a travel product, so incorrect facts can cause financial loss and a bad trip. Every
price, availability value, opening hour, rating, address, distance and weather fact must have a
source/freshness context when it matters. The interface must distinguish:

- `Bookable on VivuGo`
- `Discovery only`
- `Partner verified`
- `AI-generated`
- `Checked against VivuGo data`
- `Sample/demo data`
- `Data unavailable`

### 1.2 One primary action per screen

A screen may expose secondary actions, but the visual hierarchy must answer: “What is the user
trying to do next?” Discovery screens prioritize search/explore; detail screens prioritize
save, route or booking; itinerary screens prioritize edit/optimize; admin screens prioritize
review/resolve.

### 1.3 Inspiration becomes a plan

The product flow is not a collection of destinations. It is:

```text
Inspiration → trustworthy facts → realistic plan → editable itinerary → booking → trip completion → community
```

The route ribbon is used only where this sequence or a physical route is represented.

### 1.4 AI is visible, bounded and explainable

AI surfaces must be explicitly labeled. AI output must expose the planning context, data freshness,
important constraints and feedback/regenerate controls. AI is not presented as a human and never
has direct raw database access.

### 1.5 Progressive disclosure

Show the minimum needed to make the next decision, then expose advanced details in a drawer,
accordion, detail page or admin tab. Do not put all trip planning questions into one intimidating
form.

### 1.6 Mobile-first interaction

The traveler’s primary device is mobile. Use thumb-zone actions, bottom sheets, safe areas,
44px/pt targets, predictable back navigation and no hover dependency. Desktop adds map/list
split views, wider comparison and persistent side panels.

### 1.7 Operational clarity for partner/admin

Partner and admin interfaces share the brand tokens but are not consumer moodboards. They need
status, filters, evidence, tables, timelines, audit history, bulk actions and recovery paths.

### 1.8 Accessibility and resilience are part of the architecture

Every important flow has loading, empty, error, unavailable, offline, permission and success states.
Motion is optional enhancement, not the only way to understand a state. Respect reduced motion,
keyboard focus and screen-reader order.

---

## 2. Product surfaces and roles

| Surface | Primary roles | Main job | Entry style |
|---|---|---|---|
| Flutter mobile app | Traveler/User | Discover, plan, save, book, travel, share | Home, deep link, notification |
| Public web | Visitor, Traveler | SEO discovery, comparison, planning, booking | Landing/search/deep link |
| Partner dashboard | Partner, pending partner | Claim, verify, configure inventory, operate bookings | Authenticated workspace |
| Admin dashboard | Admin | Operate and govern the platform | Authenticated workspace |
| AI Control Center | Admin/AI operator | Configure provider/model/prompt/tools/safety/observability | Admin module |

Role boundaries:

- Visitor may browse public discovery content and start planning; authentication is required for
  save, booking, community actions and persistent trips.
- Traveler may manage only their own profile, favorites, bookings, trips and derived trips.
- Partner may manage only approved partner assets and operations for their verified accommodation.
- Admin may govern platform data and actions according to RBAC and audit rules.
- AI operator is an admin permission set, not a new public user role.

---

## 3. Information architecture

## 3.1 Mobile traveler app

### Primary navigation: five bottom tabs

1. **Home**
   - Search
   - Suggested destinations
   - Nearby
   - Weather preview
   - Accommodation preview
   - Restaurant/place preview
   - Community Trips preview
   - AI Planner entry

2. **Explore**
   - Search results
   - Category filters
   - Map/list mode
   - Destination/place/restaurant/accommodation details
   - Saved/favorite action

3. **AI Planner**
   - New plan
   - Draft plans
   - Planner wizard
   - Generation progress
   - Itinerary editor
   - Re-optimization and replacement

4. **Trips**
   - Saved trips
   - Upcoming trips
   - Completed trips
   - Shared/community trips
   - Trip detail
   - Derived trip creation

5. **Profile**
   - Account
   - Bookings
   - Favorites
   - Notifications
   - Preferences
   - Theme/language/accessibility
   - Become a partner / partner entry

### Secondary navigation

- Global search overlay
- Notifications
- Location permission/context
- Back navigation
- Share sheet
- Filter/sort sheets
- Detail page tabs or anchored sections
- Booking shortcut from Profile, Trip and confirmation

### Mobile screen hierarchy

```text
App launch
├── Welcome / onboarding
├── Auth
└── Home
    ├── Search overlay → Search results
    ├── Destination → Destination detail
    ├── Place → Place detail
    ├── Restaurant → Restaurant detail
    ├── Accommodation → Accommodation detail
    │   └── Bookable → Room/date/guest/booking/payment/confirmation
    ├── AI Planner → Wizard → Generation → Itinerary editor
    ├── Community Trip → Trip detail → Use This Trip → Derived editor
    └── Notifications → Deep-linked target
```

## 3.2 Public web

### Header navigation

- Logo/Home
- Khám phá
- Lưu trú
- Nhà hàng
- Trips
- AI Planner
- Search
- Location
- Notifications (authenticated)
- Profile / Sign in

### Public web routes

```text
/
├── /explore
│   ├── /explore/places
│   ├── /explore/restaurants
│   ├── /explore/accommodations
│   └── /explore/destinations/:slug
├── /places/:placeId
├── /restaurants/:restaurantId
├── /accommodations/:accommodationId
├── /accommodations/:accommodationId/rooms
├── /planner
├── /planner/:planId
├── /trips
├── /trips/:tripId
├── /trips/:tripId/use
├── /bookings
├── /bookings/:bookingId
├── /favorites
├── /notifications
├── /profile
├── /auth/sign-in
├── /auth/sign-up
└── /auth/reset-password
```

Web is an entry surface for search engines and shared links. A public deep link must preserve
context, show enough content without login, and ask for auth only when the user attempts a
protected action.

## 3.3 Partner dashboard

### Navigation

- Overview
- Accommodation
- Rooms & inventory
- Prices
- Bookings
- Reviews
- Promotions
- Policies
- Verification
- Profile

### Partner route tree

```text
/partner
├── /overview
├── /claim
│   ├── /search-place
│   ├── /select-place
│   ├── /evidence
│   ├── /review-submit
│   └── /status
├── /accommodation
│   ├── /profile
│   ├── /media
│   └── /preview
├── /rooms
├── /inventory
├── /prices
├── /bookings
│   └── /:bookingId
├── /reviews
├── /promotions
├── /policies
├── /verification
└── /settings
```

A pending partner sees verification tasks and cannot access actions that require approval.
An approved partner sees operational tools. A rejected partner sees reason, remediation and
resubmission path.

## 3.4 Admin dashboard

### Navigation groups

**Operations**
- Overview
- Users & roles
- Partners
- Claims & verification

**Catalog and commerce**
- Places & content
- Restaurants
- Accommodations
- Rooms & inventory
- Bookings
- Payments

**Community and communication**
- Trips & community
- Reviews & moderation
- Notifications & email
- Media/content

**Intelligence and platform**
- AI Control Center
- Integrations
- Analytics
- System settings
- Audit logs

### Admin route tree

```text
/admin
├── /overview
├── /users
├── /roles-permissions
├── /partners
├── /claims
├── /verification
├── /places
├── /restaurants
├── /accommodations
├── /rooms-inventory
├── /bookings
├── /payments
├── /trips
├── /community-moderation
├── /reviews
├── /media
├── /notifications
├── /email
├── /analytics
├── /integrations
├── /system-settings
├── /audit-logs
└── /ai
    ├── /overview
    ├── /providers
    ├── /models
    ├── /prompts
    ├── /prompts/:promptId/edit
    ├── /playground
    ├── /tools
    ├── /policies
    ├── /versions-rollout
    └── /observability
```

## 3.5 AI Control Center

AI Control Center is a dedicated management surface inside Admin, not a separate public product.

Tabs:

1. Overview
2. Providers
3. Models
4. Prompt registry
5. Prompt editor
6. Playground
7. Tools and grounding
8. Safety and policies
9. Versions and rollout
10. Observability

Provider configuration must show a masked key status and server-side secret reference. It must
never reveal raw credentials. Prompt publishing, provider activation, tool permission changes and
rollbacks require audit records and appropriate approval permissions.

---

## 4. Navigation architecture

## 4.1 Back navigation

- Mobile back always returns to the previous meaningful context, not always Home.
- Closing a bottom sheet returns to the underlying result/detail state.
- After successful booking, Back returns to Booking detail/Bookings, not to payment form.
- After AI re-optimization, Back returns to the saved current itinerary; do not discard the latest
  valid version without confirmation.
- In a deep-linked detail page, Back may return to the originating app or show an in-product
  fallback destination if no internal history exists.
- Unsaved form edits trigger a discard confirmation.

## 4.2 Bottom navigation

Traveler mobile has exactly five items: Home, Explore, AI Planner, Trips, Profile.

- Booking is not a sixth bottom tab.
- Notification is a top-level icon and Profile destination.
- Detail and transaction screens hide or visually subordinate the bottom nav when necessary.
- The active tab must remain stable when opening a modal/detail child.

## 4.3 Desktop navigation

- Consumer web uses a compact top navigation and contextual sub-navigation.
- Partner/admin use a persistent left rail, collapsible on tablet and replaced by a drawer on mobile.
- The current workspace, role and environment must be visible in partner/admin headers.
- Admin navigation groups must not mix destructive operations into discovery navigation.

## 4.4 Deep linking

Supported deep links:

- destination/place/restaurant/accommodation detail
- shared community trip
- booking detail
- notification target
- AI plan draft
- partner claim status
- admin review item for authorized admin only

Deep-link rules:

1. Resolve the target.
2. Preserve the source URL/context.
3. If public, show content before asking for sign-in.
4. If protected, show sign-in and return to the original target after auth.
5. If unavailable/deleted, show a recovery screen with related destinations or Home.
6. Never deep-link a non-authorized user into admin or partner data.

## 4.5 Search and filters

Global search supports destination, place, restaurant and accommodation intent.

- Show recent searches and popular/trending suggestions before typing.
- Search result type is explicit.
- Filters persist while moving between list and map.
- Applied filters are visible as removable chips.
- “Bookable only” must be clearly distinct from “Partner verified”.
- Empty results show how to broaden the search.
- Search errors offer retry without erasing the query.

## 4.6 Map architecture

- Desktop: map/list split for Explore.
- Mobile: list first, map as expandable bottom sheet.
- Detail: map section with route action.
- Itinerary: map shows route for the selected day or whole trip.
- Map permission denial never blocks text/list discovery; show manual location/search fallback.
- Route calculations show loading, unavailable and stale states.

---

## 5. User journeys and flows

Notation:

```text
[Screen] → (user action) → [Next screen]
```

## 5.1 User opens VivuGo for the first time

```text
[App launch]
  → [Loading / session check]
  → if first visit: [Welcome]
  → [Onboarding]
  → [Permission choices]
  → [Home]
```

If permissions are denied, the user still reaches Home with manual location and notification
settings available later.

## 5.2 Onboarding

```text
[Welcome]
  → (Continue)
[Value proposition: discover → plan → book]
  → (Choose interests / Skip)
[Travel preferences]
  → (Choose location permission / Not now)
[Notification permission explanation]
  → (Allow / Not now)
[Home]
```

Onboarding is skippable. Preferences can be edited in Profile. Do not gate public discovery
behind onboarding.

## 5.3 Sign in / sign up

```text
[Profile or protected action]
  → [Auth choice]
  → Email/password | Google | Facebook
  → [Firebase auth state]
  → [NestJS token verification]
  → [Create/find user]
  → [Return to original intent]
```

Errors are inline: invalid credentials, expired link, duplicate email, provider unavailable,
rate limited. Reset password returns to sign-in with a clear success state.

## 5.4 Find a destination/place

```text
[Home search]
  → (type destination/place)
[Suggestions]
  → [Explore results]
  → (filter/sort)
  → [Map/list results]
  → (select result)
  → [Place or destination detail]
```

No-result branch: broaden location/category/date, clear filters, or return to discovery.

## 5.5 Find a restaurant

```text
[Home / Explore / restaurant category]
  → [Restaurant result list]
  → (filter: cuisine, rating, distance, open now)
  → [Restaurant detail]
  → (save / map / add to itinerary)
```

If opening hours are unavailable, show “Giờ mở cửa chưa có dữ liệu” rather than guessing.

## 5.6 Find hotel/homestay/villa

```text
[Explore / Lưu trú]
  → [Accommodation results]
  → (filter type, price, rating, distance, bookable)
  → [Accommodation detail]
```

Cards visibly separate Bookable on VivuGo and Discovery only.

## 5.7 View accommodation detail

```text
[Accommodation detail]
  → inspect gallery, facts, amenities, policies, map, weather
  → if non-partner/no inventory: [View on map / external source]
  → if partner + inventory: [View rooms]
```

A detail page never presents a disabled-looking Book Now for a listing that cannot be booked;
it presents the correct alternative action.

## 5.8 Select room

```text
[Accommodation detail]
  → (View rooms)
[Select dates and guests]
  → [Availability check]
  → [Room list]
  → (select room)
[Price and policy summary]
  → (Continue)
[Guest information]
```

Availability may change. If unavailable after selection, show a recovery state with other rooms,
other dates or similar accommodations.

## 5.9 Book a room

```text
[Guest information]
  → [Booking review]
  → (Confirm booking intent)
[Pending payment]
  → [Payment method]
  → [Payment processing]
  → webhook/backend verification
  → [Confirmed] or [Failed/Expired]
```

Do not let client state set PAID or CONFIRMED.

## 5.10 Payment

```text
[Payment review]
  → (Pay)
[Processing]
  → if provider response pending: [Payment pending]
  → if verified success: [Booking confirmed]
  → if failure: [Payment failed + retry/change method]
  → if timeout/expiry: [Payment expired + restore availability]
```

The payment screen exposes price breakdown, cancellation policy and support path before payment.

## 5.11 Receive booking confirmation

```text
[Booking confirmed]
  → show booking code, accommodation, dates, guests, price, policy
  → [View booking]
  → [Add to trip]
  → [Open map]
  → notification/email confirmation
```

If email/push delivery fails, booking remains confirmed and the UI shows delivery status separately.

## 5.12 Use AI Travel Planner

```text
[AI Planner entry]
  → [Destination]
  → [Dates/travelers]
  → [Budget]
  → [Interests/style]
  → [Transport/weather]
  → [Review constraints]
  → [Generation progress]
  → [Itinerary result]
```

Every AI result shows AI-generated label, data timestamp, sources/grounding summary and feedback.

## 5.13 Create itinerary

```text
[Planner result]
  → (Review)
[Itinerary editor]
  → (Save)
[Draft trip]
  → (Publish/share when eligible)
```

The planner must validate opening hours, route, weather and budget through backend tools before
presenting a confident final plan.

## 5.14 Edit itinerary

```text
[Itinerary editor]
  → remove / reorder / favorite / change time / change budget
  → [Unsaved changes state]
  → (Save)
  → [Updated itinerary]
```

If a change invalidates the route or opening hours, show a warning and offer AI re-optimization.

## 5.15 Replace a location

```text
[Itinerary item]
  → (Replace)
[Alternative drawer]
  → compare reason, distance, hours, rating/source, budget impact
  → (Select alternative)
[Preview changed route]
  → (Apply)
[Updated itinerary]
```

No alternative is shown as factual if its source data is unavailable.

## 5.16 Optimize itinerary again

```text
[Itinerary editor]
  → (Optimize with AI)
[Constraint confirmation]
  → [Progress: validate places → hours → weather → route → budget]
  → [Proposed changes]
  → (Accept all / review each / reject)
  → [Updated itinerary]
```

Keep the previous valid version until the proposed version passes validation.

## 5.17 Save itinerary

```text
[Itinerary editor]
  → (Save)
  → if authenticated: [Saved trip]
  → if visitor: [Sign in prompt]
  → [Return to saved trip]
```

Saving does not publish. Publishing requires a separate user action and content checks.

## 5.18 Share trip

```text
[Trip detail]
  → (Share)
[Share preview]
  → public link / system share sheet
  → [Shared trip page]
```

Privacy controls determine whether the trip is public, unlisted or private.

## 5.19 Discover Community Trips

```text
[Trips / Community section]
  → [Community feed]
  → Trending | Most liked | Highest rated | Most used | Most followed | Newest
  → [Trip detail]
```

Trip cards show Original/Derived/Verified only when the status is backed by actual system signals.

## 5.20 Like/comment/follow/rate

```text
[Community trip detail]
  → like / follow: immediate optimistic state with rollback on error
  → comment: [Comment composer] → [Moderation result]
  → rate: [Rating composer] → [Submitted review]
```

Auth is required. Report/block actions are available where appropriate. Moderation failures are
recoverable and explain what happened.

## 5.21 Use This Trip

```text
[Community trip detail]
  → (Use This Trip)
[Copy confirmation]
  → [Derived trip editor]
  → [Customize for me] or manual edit
  → [Save derived trip]
```

The original trip is read-only in this flow.

## 5.22 Customize for me

```text
[Derived trip editor]
  → (Customize for me)
[Personalization inputs]
  → budget, dates, traveler type, pace, interests, transport
  → [AI re-optimization]
  → [Diff/proposed changes]
  → accept/review/reject
  → [Derived itinerary]
```

The UI must say this creates or updates a derived copy and does not modify the source trip.

## 5.23 View weather

```text
[Home/detail/itinerary]
  → [Weather strip]
  → [Weather detail]
  → location/date forecast, freshness, source
  → [Weather-aware plan suggestion]
```

Unavailable weather shows last known data only if clearly labeled, otherwise “No current data”.

## 5.24 View map/route

```text
[Detail or itinerary]
  → [Map]
  → (route)
  → [Route loading]
  → [Route result]
  → walking/driving/transit summary
```

Location permission denied gives manual location selection. Route unavailable gives map pins and
text directions where possible.

## 5.25 Manage booking

```text
[Profile → Bookings]
  → [Booking list]
  → [Booking detail]
  → view status, code, guest, price, policy, map
  → cancel request if policy allows
  → [Cancellation pending/confirmed]
```

Statuses: pending payment, paid, confirmed, completed, expired, payment failed, cancel requested,
cancelled. Partner cannot self-confirm payment.

## 5.26 Profile

```text
[Profile]
  → account details
  → preferences
  → privacy/security
  → bookings
  → favorites
  → notifications
  → accessibility/theme/language
  → partner entry
```

Profile data errors must not block browsing or existing booking access.

## 5.27 Favorites

```text
[Profile → Favorites]
  → Places | Restaurants | Accommodations | Trips
  → [Saved detail]
  → remove / add to trip / book if valid
```

Empty states link back to Explore and preserve category selection.

## 5.28 Notifications

```text
[Notification icon / Profile]
  → [Notification inbox]
  → booking / payment / verification / trip / community / system categories
  → select notification
  → authorized deep-linked destination
```

Read/unread state, retry/delivery status and notification preferences are visible.

---

## 6. Business rules reflected in UX

## 6.1 Non-partner listing rule

Non-partner/no-inventory listing can show:

- View details
- View on map
- View source / external booking source where allowed
- Save/favorite
- Add to itinerary only if data is sufficiently grounded

It cannot show:

- Book Now
- Select room
- VivuGo availability
- VivuGo price confirmation

## 6.2 Partner listing rule

A partner listing may show:

- View rooms
- Check availability
- Select room
- Book Now

Only if:

1. Partner verification is approved.
2. Accommodation is active.
3. Room, price and inventory data are valid.

If inventory becomes invalid, the UI changes to unavailable and offers alternative dates/listings.

## 6.3 Claim and verification rule

Partner claim UX is a state machine:

```text
DRAFT → SUBMITTED → UNDER_REVIEW
                   ├── APPROVED
                   ├── REJECTED
                   └── NEED_MORE_INFO
```

The partner must select an existing business/Place ID. A free-form name is not a valid claim path.
Admin sees evidence and an immutable decision trail.

## 6.4 AI grounding rule

AI can request backend tools:

- searchPlaces
- searchAccommodations
- searchRestaurants
- getWeather
- calculateRoute
- calculateRanking
- getAvailability

AI cannot directly read raw database tables. The UI shows tools, source freshness and validation.

## 6.5 AI no-invention rule

The AI output UI must flag or reject missing facts rather than fill them with plausible values:

- hotel
- room
- price
- availability
- weather
- opening hours
- distance
- rating
- address

If a fact is unknown, show unknown/unavailable and offer a safer alternative.

## 6.6 Community clone rule

`Use This Trip` always creates a derived trip. The source remains unchanged. The UI must show
source trip and derived trip relationship.

## 6.7 Equivalent trip grouping

Equivalent trips may belong to the same trip group using normalized destination, day order,
Place IDs, restaurant IDs, accommodation, time windows, transportation and itinerary structure.
This relationship is visible to admin and optionally summarized to users as “Similar trip group”.

## 6.8 Verified Trip rule

The Verified Trip badge is system-issued from actual signals such as booking, check-in or completion.
Users cannot manually tick it. Admin can inspect evidence and audit history.

## 6.9 Payment and booking rule

Payment status is backend/webhook verified. Frontend does not transition booking to confirmed by
itself. Any uncertain payment shows pending and provides a safe refresh/support/retry path.

## 6.10 Trip lifecycle rule (Create / Save / Complete / Publish / Derived)

Các thuật ngữ trip trước đây dùng lẫn lộn. Từ Phiên 02, five lifecycle states sau là bắt buộc
trong UI, API và DB (khớp `docs/database/ERD.md` — bảng `trips` với cột `status`):

| State | Định nghĩa | Ai tạo | UI thể hiện |
|---|---|---|---|
| **Create** | Trip nháp mới, người dùng bắt đầu từ Planner hoặc "Create trip" thủ công. Chưa hoàn chỉnh, chỉ owner thấy. | Traveler | `TP-09` editor, badge "Draft" |
| **Save** | Hành động lưu trip đang soạn. Save không làm trip public. Trip đã save vẫn là private. | Traveler | Toast "Đã lưu" + trạng thái `saved` |
| **Complete** | Trip có đủ itinerary hợp lệ (đủ ngày, đủ item, route kiểm chứng). Trip complete mới đủ điều kiện publish. | Hệ thống xác nhận | Badge "Complete" / cảnh báo thiếu gì |
| **Publish** | Trip complete được owner chia sẻ ra cộng đồng. Publish là hành động có chủ ý, có confirm dialog. Sau publish, trip thuộc trip group/fingerprint. | Traveler | `CM-03` với toggle public/private |
| **Derived** | Trip sao chép từ trip đã publish qua `Use This Trip` (`CM-04` → `CM-05`). Luôn mang nhãn nguồn, không đè lên trip gốc. | Traveler khác | Badge "Derived from @user" |

Quy tắc cứng:

- Create ≠ Publish. Trip mới tạo luôn private, kể cả khi complete.
- Save là idempotent; không tạo bản sao mới mỗi lần save.
- Chỉ trip `complete` mới hiển thị nút Publish; trip draft nút Publish bị disabled kèm lý do.
- Derived trip không thể publish lại ngay khi còn nhãn "derived — chưa chỉnh sửa"; phải qua ít
  nhất một chỉnh sửa thực (thay ngày/điểm/item) để chống spam clone.
- Hủy publish (unpublish) không ảnh hưởng các derived trip đã tồn tại; chúng giữ snapshot nguồn.

---

## 7. Complete screen inventory

### Inventory conventions

- **P0:** required for MVP demo and core success path.
- **P1:** needed after MVP for complete product operation.
- **P2:** advanced/scale/optimization.
- **Entry:** how the user arrives.
- **Destination:** result of the primary CTA.

## 7.1 Shared and authentication screens

| ID | Screen | Platform | Role | Goal | Entry | Main content | Primary CTA → destination | Secondary/actions | Important states | Priority |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-01 | App/web launch | Mobile/Web | All | Establish session | App open/URL | Brand, session check | Continue → Welcome/Home | Retry | loading, error, offline | P0 |
| SH-02 | Welcome | Mobile/Web | Visitor | Understand value | First launch | Promise, imagery | Get started → Onboarding | Skip, Sign in | loading, offline | P0 |
| SH-03 | Onboarding preferences | Mobile | Visitor | Personalize discovery | Welcome | Interests, pace, budget | Continue → Permissions/Home | Skip/back | loading, validation | P0 |
| SH-04 | Permission explanation | Mobile | Visitor | Choose location/notification access | Onboarding | Why permission helps | Allow → OS permission/Home | Not now | denied, unavailable | P0 |
| SH-05 | Sign in | All | Visitor | Authenticate | Protected action/Profile | Email/social auth | Sign in → original intent | Sign up, reset | invalid, locked, offline | P0 |
| SH-06 | Sign up | All | Visitor | Create account | Sign in | Email/password/social | Create account → verification/original intent | Back, sign in | duplicate, weak password | P0 |
| SH-07 | Verify email/identity | All | New user | Complete auth | Sign up | Verification status | Verify → Home/original intent | Resend, change email | expired, rate limited | P1 |
| SH-08 | Reset password | All | Visitor | Recover account | Sign in | Email/reset form | Send reset → success/sign in | Back | invalid, sent, rate limited | P1 |
| SH-09 | Global search overlay | Mobile/Web | Visitor/Traveler | Start discovery | Home/header | Search, recent, popular | Search → Results | Location, close | loading, no suggestion, offline | P0 |
| SH-10 | Notification inbox | Mobile/Web | Traveler | Read updates | Header/Profile | Categorized notifications | Select → deep-linked target | Mark all read, settings | empty, delivery error | P1 |

## 7.2 Traveler discovery and detail screens

| ID | Screen | Platform | Role | Goal | Entry | Main content | Primary CTA → destination | Secondary/actions | Important states | Priority |
|---|---|---|---|---|---|---|---|---|---|---|
| TR-01 | Home | Mobile/Web | Visitor/Traveler | Discover and start planning | Launch/tab | Hero, search, recommendations, AI entry | Explore/Plan → results/planner | Save, location | loading, personalized empty, offline | P0 |
| TR-02 | Explore landing | Mobile/Web | Visitor/Traveler | Choose discovery mode | Home/tab | categories, trending, nearby | Select category → result list | Map, filters | loading, permission denied | P0 |
| TR-03 | Destination results | Mobile/Web | Visitor/Traveler | Find destination | Search/category | cards, map, filters | Select → destination detail | save/share | no result, error, offline | P0 |
| TR-04 | Place results | Mobile/Web | Visitor/Traveler | Find place | Explore/search | place cards, score, distance | Select → place detail | filters, map | no result, stale data | P0 |
| TR-05 | Restaurant results | Mobile/Web | Visitor/Traveler | Find restaurant | Explore/search | cuisine/open status/rating | Select → restaurant detail | filters, map, save | no result, hours unavailable | P0 |
| TR-06 | Accommodation results | Mobile/Web | Visitor/Traveler | Find stay | Explore/Lưu trú | hotel/homestay/villa cards | Select → accommodation detail | dates, guests, bookable filter | no result, unavailable, offline | P0 |
| TR-07 | Destination detail | Mobile/Web | Visitor/Traveler | Understand destination | Result/deep link | imagery, highlights, weather, map | Plan trip → Planner | save/share/nearby | incomplete, stale | P0 |
| TR-08 | Place detail | Mobile/Web | Visitor/Traveler | Inspect a place | Results/deep link | facts, hours, rating source, map | Add to trip → itinerary/draft | save, route, share | closed, hours unavailable | P0 |
| TR-09 | Restaurant detail | Mobile/Web | Visitor/Traveler | Inspect restaurant | Results/deep link | cuisine, hours, rating, map | Add to trip → itinerary | save, route, share | closed, no hours | P0 |
| TR-10 | Accommodation detail | Mobile/Web | Visitor/Traveler | Decide whether to stay | Results/deep link | gallery, facts, amenities, policies | Bookable: View rooms → rooms; non-partner: View map → map | save/share/weather | loading, unavailable, discovery-only | P0 |
| TR-11 | Map/list results | Mobile/Web | Visitor/Traveler | Compare geographically | Explore/detail | pins, result list, route | Select pin → detail | filters, recenter | permission denied, route unavailable | P0 |
| TR-12 | Weather detail | Mobile/Web | Visitor/Traveler | Check travel conditions | Home/detail/itinerary | forecast, source, freshness | Add constraint → planner | date/location change | unavailable, stale | P1 |
| TR-13 | Discovery Score explanation | Mobile/Web | Traveler | Understand ranking | Result/detail | factors, disclaimer | Close → previous | feedback | unavailable | P1 |

## 7.3 Traveler AI Planner screens (TP)

> ID migration theo `docs/ux/SCREEN_ID_REGISTRY.md`: dải `AI-01…AI-14` cũ (Traveler AI Planner)
> → `TP-01…TP-14`. Prefix `AI` không còn được sử dụng.

| ID | Screen | Platform | Role | Goal | Entry | Main content | Primary CTA → destination | Secondary/actions | Important states | Priority |
|---|---|---|---|---|---|---|---|---|---|---|
| TP-01 | Planner landing | Mobile/Web | Visitor/Traveler | Start or resume planning | Home/tab/deep link | drafts, promise, AI disclosure | Start planning → wizard | Resume draft | empty, error | P0 |
| TP-02 | Planner destination | Mobile/Web | Visitor/Traveler | Set destination | Planner | destination input/suggestions | Continue → dates | Back, skip only if supported | invalid/no result | P0 |
| TP-03 | Planner dates/travelers | Mobile/Web | Visitor/Traveler | Set time/party | Planner | date and guest controls | Continue → budget | Back | invalid dates | P0 |
| TP-04 | Planner budget | Mobile/Web | Visitor/Traveler | Set budget | Planner | range/amount | Continue → interests | Back | invalid/unknown | P0 |
| TP-05 | Planner interests | Mobile/Web | Visitor/Traveler | Define style | Planner | chips/preferences | Continue → transport/weather | Back | empty selection | P0 |
| TP-06 | Planner transport/weather | Mobile/Web | Visitor/Traveler | Set constraints | Planner | transport/weather preference | Continue → review | Back | permission denied, no weather | P0 |
| TP-07 | Planner review constraints | Mobile/Web | Visitor/Traveler | Confirm inputs | Planner | summary, AI/data disclosure | Generate → progress | Edit step | validation error | P0 |
| TP-08 | AI generation progress | Mobile/Web | Visitor/Traveler | Wait with confidence | Review/generate | real process phases | View result → itinerary | cancel | loading, timeout, tool error, unavailable | P0 |
| TP-09 | Itinerary result/editor | Mobile/Web | Traveler | Review/edit plan | Generation | day tabs, route, timeline | Save → saved trip | remove/replace/reorder/optimize | loading, invalid route | P0 |
| TP-10 | Place replacement drawer | Mobile/Web | Traveler | Replace an item | Itinerary | alternatives, reason, facts | Apply → updated itinerary | compare/cancel | no alternative, stale | P0 |
| TP-11 | AI re-optimization review | Mobile/Web | Traveler | Approve changes | Editor/customize | diff, constraints, validation | Apply changes → editor | review each/reject | validation failed | P0 |
| TP-12 | Customize-for-me form | Mobile/Web | Traveler | Personalize cloned trip | Derived trip | dates/budget/pace/interests | Customize → AI progress | cancel | incomplete | P1 |
| TP-13 | Draft trip list | Mobile/Web | Traveler | Resume/delete drafts | Planner/Trips | drafts/status | Open → editor | delete/duplicate | empty, offline | P1 |
| TP-14 | AI feedback | Mobile/Web | Traveler | Rate usefulness | Result | thumbs/feedback/reason | Submit → result | regenerate | submission error | P1 |

## 7.4 Booking and payment screens

| ID | Screen | Platform | Role | Goal | Entry | Main content | Primary CTA → destination | Secondary/actions | Important states | Priority |
|---|---|---|---|---|---|---|---|---|---|---|
| BK-01 | Room/date/guest selector | Mobile/Web | Traveler | Select valid stay | Accommodation detail | dates, guests, rooms | Check availability → room list | policy/help | loading, unavailable, invalid | P0 |
| BK-02 | Room list | Mobile/Web | Traveler | Choose room | Availability check | room type, capacity, price, inventory | Select room → booking review | compare, back | no room, price changed | P0 |
| BK-03 | Booking review | Mobile/Web | Traveler | Verify purchase | Room list | guest, dates, room, price, policy | Continue payment → payment | edit/back | validation, session expired | P0 |
| BK-04 | Guest information | Mobile/Web | Traveler | Provide guest data | Booking review | labeled form | Continue → payment | save profile | invalid, duplicate | P0 |
| BK-05 | Payment method | Mobile/Web | Traveler | Pay safely | Guest info | method, price, policy | Pay → processing | change/cancel | provider unavailable | P0 |
| BK-06 | Payment processing | Mobile/Web | Traveler | Wait for verification | Payment | status and safe wait | auto → pending/confirmed | support | loading, timeout | P0 |
| BK-07 | Payment pending | Mobile/Web | Traveler | Understand uncertain state | Processing | pending state, refresh/support | Refresh status → confirmed/failed | return to bookings | stale, offline | P0 |
| BK-08 | Payment failed | Mobile/Web | Traveler | Recover payment | Processing | reason, retry options | Retry → payment method | change method, support | repeated failure | P0 |
| BK-09 | Payment expired | Mobile/Web | Traveler | Restart safely | Pending timeout | expiration, inventory note | Choose dates → selector | support | offline | P0 |
| BK-10 | Booking confirmation | Mobile/Web | Traveler | Know booking is real | Verified webhook | code, stay, dates, price | View booking → detail | map, email, add trip | email failed, notification failed | P0 |
| BK-11 | Booking list | Mobile/Web | Traveler | Manage stays | Profile/tab/deep link | status filters | Select → booking detail | cancel/filter | empty, offline | P0 |
| BK-12 | Booking detail | Mobile/Web | Traveler | Inspect/manage booking | List/confirmation | code, policy, map, payment status | Open map → map | cancel/support/add trip | pending, confirmed, completed | P0 |
| BK-13 | Cancellation request | Mobile/Web | Traveler | Request cancellation | Booking detail | policy/refund estimate | Request → pending | cancel request | not allowed, pending | P1 |
| BK-14 | Cancellation result | Mobile/Web | Traveler | Understand result | Cancellation | result/timeline | Back to bookings → list | support | rejected, pending, success | P1 |

### Booking Hub là first-class route (chốt ở Phiên 02)

`BK-11` (Booking Hub / booking list) và `BK-12` (booking detail) là **first-class route**:

- Web: `/bookings`, `/bookings/:id`. Mobile: `/bookings`, `/bookings/:id` (GoRouter).
- Mobile **giữ đúng 5 tab** — không có tab thứ 6 cho booking. Booking Hub truy cập từ:
  Profile (`CM-11` shortcut), booking confirmation (`BK-10`), notification deep link, và
  banner "Xem bookings" khi có booking sắp tới.
- Bottom nav ẩn khi user vào booking flow (`BK-01`→`BK-10`) để tạo trải nghiệm tập trung.

### Recovery states bắt buộc của Booking Hub

Bên cạnh states chung mục 9, Booking Hub/detail phải xử lý đủ:

| Tình huống | Hành vi UI bắt buộc |
|---|---|
| **Delayed webhook** | Booking ở `processing` quá 2 phút → hiện "Đang xác nhận thanh toán" + nút refresh + hỗ trợ; KHÔNG báo failed. |
| **Payment reconciliation** | Admin reconcile xong → trạng thái booking cập nhật realtime/poll; hiển thị timeline khi có sự thay đổi sau xác nhận. |
| **Price changed** | Vào `BK-03` giá khác lúc chọn phòng → hiện "Giá đã thay đổi", yêu cầu xác nhận giá mới, không tự nhận giá cũ. |
| **Inventory changed** | Hết phòng giữa bước chọn → đề xuất ngày/loại phòng thay thế, giữ nguyên bộ lọc. |
| **Booking expired** | Hết 15 phút không thanh toán → `BK-09` giải thích + CTA chọn lại ngày, không mất thông tin đã nhập. |

## 7.5 Trips, community and profile screens

| ID | Screen | Platform | Role | Goal | Entry | Main content | Primary CTA → destination | Secondary/actions | Important states | Priority |
|---|---|---|---|---|---|---|---|---|---|---|
| CM-01 | Trips hub | Mobile/Web | Traveler | Manage trips | Tab/Profile | saved/upcoming/completed/shared | Select → trip list/detail | create trip | empty | P0 |
| CM-02 | Saved trips list | Mobile/Web | Traveler | Resume trips | Trips | cards/status | Open → trip detail/editor | delete/share | empty/offline | P0 |
| CM-03 | Trip detail | Mobile/Web | Visitor/Traveler | View a trip | Community/saved/deep link | itinerary, photos, budget, status | Use This Trip → copy confirmation | like/comment/follow/share/rate | unavailable/moderated | P0 |
| CM-04 | Use This Trip confirmation | Mobile/Web | Traveler | Clone safely | Trip detail | source/copy explanation | Create derived trip → editor | cancel | auth required | P0 |
| CM-05 | Derived trip editor | Mobile/Web | Traveler | Customize copy | Use This Trip | editable itinerary, source label | Save → derived trip | Customize for me | invalid route | P0 |
| CM-06 | Community feed | Mobile/Web | Visitor/Traveler | Discover shared plans | Trips/Home | trip cards/ranking modes | Select → trip detail | sort/filter | loading/no result | P1 |
| CM-07 | Comment composer | Mobile/Web | Traveler | Comment | Trip detail | composer/moderation hint | Post → comment list | cancel/report | auth, moderation failure | P1 |
| CM-08 | Review/rating composer | Mobile/Web | Traveler | Rate real trip/stay | Completed booking/trip | rating and text/photo | Submit → published/pending | cancel | eligibility, moderation | P1 |
| CM-09 | Followers/following | Mobile/Web | Traveler | Manage community graph | Profile/trip | lists | Select → profile/trip | unfollow | empty | P2 |
| CM-10 | Favorites hub | Mobile/Web | Traveler | Revisit saved items | Profile | places/restaurants/stays/trips | Select → detail | remove/add trip | empty/offline | P0 |
| CM-11 | Profile | Mobile/Web | Traveler | Manage identity | Tab | avatar, preferences, shortcuts | Edit → profile editor | bookings/favorites/settings | loading/error | P0 |
| CM-12 | Profile editor | Mobile/Web | Traveler | Update profile | Profile | name/avatar/preferences | Save → profile | cancel | validation/upload failure | P1 |
| CM-13 | Settings | Mobile/Web | Traveler | Control app | Profile | language/theme/privacy/a11y | Save → profile | sign out | permission denied | P1 |

## 7.6 Partner screens

| ID | Screen | Platform | Role | Goal | Entry | Main content | Primary CTA → destination | Secondary/actions | Important states | Priority |
|---|---|---|---|---|---|---|---|---|---|---|
| PA-01 | Partner entry | Web | User/Partner | Start partner journey | Profile/public CTA | benefits and requirements | Become partner → sign in/claim | learn more | unauthenticated | P0 |
| PA-02 | Partner overview | Web | Approved partner | Operate business | Partner login | KPIs, pending tasks, alerts | Manage accommodation → editor | bookings/reviews | empty/loading/error | P0 |
| PA-03 | Find existing place | Web | Pending partner | Start legitimate claim | Claim | search Google Place | Search → place selection | back | no result, API error | P0 |
| PA-04 | Select Place ID | Web | Pending partner | Confirm exact business | Search | candidates/address/map | Select → claim form | compare/back | ambiguous match | P0 |
| PA-05 | Claim form | Web | Pending partner | Submit ownership claim | Place selection | business confirmation | Continue → evidence | save draft | validation | P0 |
| PA-06 | Evidence upload | Web | Pending partner | Prove relationship | Claim form | documents/photos/explanation | Submit → review | replace/remove | upload failure, size/type denied | P0 |
| PA-07 | Claim review/submit | Web | Pending partner | Confirm claim | Evidence | summary/consent | Submit → status | edit | missing evidence | P0 |
| PA-08 | Verification status | Web | Pending/Rejected | Track decision | Partner nav/notification | stepper, reason, next action | Add info → evidence | contact support | under review/rejected/approved | P0 |
| PA-09 | Accommodation profile editor | Web | Approved partner | Manage listing | Partner nav | details/media/amenities | Save → preview | publish/unpublish | pending review, validation | P0 |
| PA-10 | Media manager | Web | Approved partner | Manage photos | Accommodation | Cloudinary metadata/crop/alt | Save → profile | upload/delete | type/size/moderation | P1 |
| PA-11 | Rooms manager | Web | Approved partner | Define room types | Partner nav | rooms/capacity/amenities | Add/save → room list | edit/archive | validation/empty | P0 |
| PA-12 | Inventory calendar | Web | Approved partner | Manage availability | Rooms | calendar/inventory | Save → inventory | bulk edit | conflict, invalid | P0 |
| PA-13 | Price calendar | Web | Approved partner | Manage prices | Rooms | date prices/policies | Save → prices | bulk edit | invalid/approval | P0 |
| PA-14 | Partner bookings | Web | Approved partner | Operate reservations | Partner nav | booking table/status | Open → booking detail | filter/export | empty/error | P0 |
| PA-15 | Partner booking detail | Web | Approved partner | View reservation | Booking list | guest, payment verified state | Contact/prepare → stays | support | payment pending/cancelled | P0 |
| PA-16 | Partner reviews | Web | Approved partner | Respond to reviews | Partner nav | ratings/reviews | Respond → published/pending | filter | moderation | P1 |
| PA-17 | Promotions | Web | Approved partner | Apply available promotion | Partner nav | promotion display/apply status | Apply → booking review | archive | expired/not applicable | P1 (scoped) |
| PA-18 | Policies | Web | Approved partner | Define stay rules | Partner nav | cancellation/house policy | Save → accommodation | preview | invalid policy | P0 |
| PA-19 | Partner profile/settings | Web | Partner | Manage account | Header/nav | identity/security/notifications | Save → overview | sign out | validation | P1 |
| PA-20 | Customer list | Web | Approved partner | See own guests | Partner nav | customer table scoped by property | Open → customer detail | filter/export | empty/error | P1 |
| PA-21 | Customer detail | Web | Approved partner | Inspect stay history | Customer list | stays/bookings/contact (PII minimal) | Open → booking | contact/export | restricted PII, error | P1 |

> **Chốt PA-17 (theo `SCREEN_ID_REGISTRY.md` §6):** Promotions đặt **P1** nhưng scope giới hạn —
> chỉ hiển thị/áp dụng promotion có sẵn do admin tạo; **không** có engine tạo khuyến mãi phức tạp
> (engine là P2). Màn hình PA-17 đổi goal từ "Create promotion" thành "Apply available promotion".
>
> **PA-20/PA-21** là gap đã được review chỉ ra (partner cần xem khách của mình). ID được đăng ký
> ngay trong Phiên 02 để giữ registry là nguồn chuẩn duy nhất; triển khai code ở Phiên 28.

## 7.7 Admin dashboard screens (AD)

| ID | Screen | Platform | Role | Goal | Entry | Main content | Primary CTA → destination | Secondary/actions | Important states | Priority |
|---|---|---|---|---|---|---|---|---|---|---|
| AD-01 | Admin sign in | Web | Admin | Authenticate securely | Admin URL | auth/MFA if enabled | Sign in → overview | reset | invalid/locked/offline | P0 |
| AD-02 | Admin overview | Web | Admin | Monitor platform | Admin login | KPIs, alerts, timeline | Resolve alert → module | filters/export | loading/error/no data | P0 |
| AD-03 | Users | Web | Admin | Manage users | Admin nav | table/search/filters | Open → user detail | bulk/suspend | empty/error | P0 |
| AD-04 | User detail | Web | Admin | Inspect/manage user | Users | profile, roles, auth, audit | Save role → users | suspend/restore | permission denied | P0 |
| AD-05 | Roles and permissions | Web | Admin | Govern access | Admin nav | RBAC matrix | Save → settings | diff/audit | dangerous confirmation | P1 |
| AD-06 | Partners | Web | Admin | Manage partner accounts | Admin nav | list/status | Open → partner detail | filter/bulk | empty/error | P0 |
| AD-07 | Claims queue | Web | Admin | Process claims | Admin nav | queue/filters/risk | Open → claim review | assign/bulk | loading/empty | P0 |
| AD-08 | Claim review | Web | Admin | Approve/reject safely | Queue | Place ID/evidence/comparison | Approve/reject → status | request info/audit | conflict/permission | P0 |
| AD-09 | Places catalog | Web | Admin | Govern place data | Admin nav | source/freshness/status | Open → place detail | publish/merge | stale/error | P1 |
| AD-10 | Restaurants catalog | Web | Admin | Govern restaurants | Admin nav | table/detail | Save → catalog | publish/moderate | stale | P1 |
| AD-11 | Accommodation catalog | Web | Admin | Govern stays | Admin nav | verification/inventory | Open → accommodation | suspend/activate | invalid inventory | P0 |
| AD-12 | Rooms/inventory admin | Web | Admin | Resolve inventory | Admin nav | calendar/table | Save → inventory | bulk/audit | conflicts | P1 |
| AD-13 | Bookings admin | Web | Admin | Monitor bookings | Admin nav | state filters | Open → booking | export/support | pending/error | P0 |
| AD-14 | Booking detail admin | Web | Admin | Audit reservation | Booking list | full state timeline | Resolve → booking | refund/cancel/audit | webhook mismatch | P0 |
| AD-15 | Payments admin | Web | Admin | Verify payment operations | Admin nav | provider/webhook/refund | Open → payment detail | retry/export | pending/failure | P0 |
| AD-16 | Trips admin | Web | Admin | Govern trip groups | Admin nav | original/derived/fingerprint | Open → trip group | moderate/merge | missing fingerprint | P1 |
| AD-17 | Community moderation | Web | Admin | Handle reports | Admin nav | reports/comments | Resolve → result | assign/bulk | empty/error | P1 |
| AD-18 | Reviews moderation | Web | Admin | Govern reviews | Admin nav | review queue | Approve/hide → queue | request info | pending | P1 |
| AD-19 | Media/content admin | Web | Admin | Govern assets | Admin nav | metadata/alt/moderation | Save → content | archive/delete | permission/size | P1 |
| AD-20 | Notifications admin | Web | Admin | Manage push templates | Admin nav | templates/campaigns | Save/test → preview | schedule | provider error | P1 |
| AD-21 | Email admin | Web | Admin | Monitor transactional email | Admin nav | templates/delivery logs | Retry → log | preview/export | failed/bounced | P1 |
| AD-22 | Integrations | Web | Admin | Configure external services | Admin nav | provider cards/status | Test/save → integration detail | rotate secret | disconnected/error | P0 |
| AD-23 | Analytics | Web | Admin | Understand product | Admin nav | funnels/charts | Filter → updated analytics | export | no data | P1 |
| AD-24 | System settings | Web | Admin | Configure platform | Admin nav | flags/rate limits/mode | Save → settings | preview/audit | dangerous confirmation | P1 |
| AD-25 | Audit logs | Web | Admin | Trace actions | Admin nav | immutable log table | Open → audit detail | filter/export | empty/error | P0 |
## 7.8 Admin AI Control Center screens (AC)

> ID migration theo `docs/ux/SCREEN_ID_REGISTRY.md`: dải `AI-01…AI-12` cũ (Admin AI Control Center)
> → `AC-01…AC-12`. Trước đây dải này trùng hoàn toàn với dải `AI-*` của Traveler AI Planner.

| ID | Screen | Platform | Role | Goal | Entry | Main content | Primary CTA → destination | Secondary/actions | Important states | Priority |
|---|---|---|---|---|---|---|---|---|---|---|
| AC-01 | AI overview | Web | AI operator | Monitor AI | Admin → AI | health/latency/cost/errors | Resolve → relevant tab | refresh/export | provider down | P0 |
| AC-02 | Provider registry | Web | AI operator | Manage providers | AI nav | provider cards/status | Add/edit → provider form | disable/test | no provider | P0 |
| AC-03 | Provider form | Web | AI operator | Configure endpoint | Provider registry | base URL/model/secret ref | Save/test → registry | cancel/rotate | invalid/secret unavailable | P0 |
| AC-04 | Model registry | Web | AI operator | Select model | AI nav | models/capabilities/cost | Activate → overview | compare/archive | unavailable | P1 |
| AC-05 | Prompt registry | Web | AI operator | Manage prompts | AI nav | task/version/status table | Edit → prompt editor | filter/duplicate | empty | P0 |
| AC-06 | Prompt editor | Web | AI operator | Edit prompt safely | Prompt registry | system/developer/user/tool/schema | Save draft → prompt detail | diff/test/publish | validation | P0 |
| AC-07 | Prompt diff/review | Web | AI operator/Admin | Approve change | Prompt editor | side-by-side versions | Approve/publish → rollout | reject/comment | conflict | P1 |
| AC-08 | AI playground | Web | AI operator | Test output | AI nav | input/tool/output panels | Run test → results | save case/export | provider timeout/invalid JSON | P0 |
| AC-09 | Tools/grounding | Web | AI operator | Govern tools | AI nav | permission matrix/schema | Save → tools | test/revoke | tool failure | P0 |
| AC-10 | Safety policies | Web | AI operator | Set guardrails | AI nav | hallucination/PII/rate/budget | Save → policies | test/audit | dangerous change | P0 |
| AC-11 | Versions/rollout | Web | AI operator | Release/rollback | AI nav | versions/pass rates/percentage | Rollout → overview | rollback/audit | failed tests | P1 |
| AC-12 | AI observability | Web | AI operator | Diagnose AI | AI nav | traces/cost/latency/rejections | Open → trace | filter/export | redacted/no data | P1 |

**Estimated screen count:** **122 screens/route-level states** in this architecture inventory,
each with a **unique ID** (verified against `docs/ux/SCREEN_ID_REGISTRY.md`):

- Shared/auth (`SH`): 10
- Traveler discovery (`TR`): 13
- Traveler AI Planner (`TP`, migrated from `AI`): 14
- Booking/payment (`BK`): 14
- Community/profile (`CM`): 13
- Partner (`PA`): 21 (19 gốc + PA-20/PA-21 đăng ký bổ sung ở Phiên 02)
- Admin dashboard (`AD`): 25
- Admin AI Control Center (`AC`, migrated from `AI`): 12

Trước đây file này công bố 120 màn hình nhưng chỉ có **108 ID duy nhất** do prefix `AI` bị dùng
hai lần. Từ Phiên 02, mỗi prefix thuộc đúng một surface và tổng count tính từ ID duy nhất.

This count includes route-level screens, not every modal, drawer, tab state or component state.

---

## 8. Screen relationships

### 8.1 Core traveler graph

```text
Home
├── Search → Results → Detail
├── Explore → Results → Detail
├── AI Planner → Wizard → Generation → Itinerary
├── Trips → Trip detail → Use This Trip → Derived editor
├── Profile → Bookings/Favorites/Settings
└── Notifications → deep-linked target

Accommodation detail
├── Discovery only → Map/external source
└── Bookable → Room/date/guest → Review → Payment → Confirmation → Booking detail

Itinerary
├── Save → Trip detail
├── Edit → replace/reorder/remove
├── Optimize → proposal/diff → updated itinerary
├── Book stay → booking flow
└── Share → community trip
```

### 8.2 Partner graph

```text
Partner entry
→ Find Place
→ Select Place ID
→ Claim
→ Evidence
→ Review/Submit
→ Verification status
→ Approved
→ Accommodation
→ Rooms
→ Inventory
→ Prices
→ Bookings
```

### 8.3 Admin graph

```text
Admin overview
├── alert → claims/payment/moderation/integration module
├── catalog → place/restaurant/accommodation/room detail
├── commerce → booking/payment detail
├── community → trip group/review/report
├── platform → integrations/settings/audit
└── AI Control Center
    ├── provider/model
    ├── prompt registry/editor/diff
    ├── playground
    ├── tools/grounding
    ├── safety
    ├── rollout
    └── observability
```

---

## 9. State and edge-case strategy

Every route must define at least the following states where applicable.

| State | UX behavior |
|---|---|
| Loading | Skeleton preserves layout; no misleading success/action |
| Empty | Explain why empty and provide one relevant CTA |
| Error | State what failed, offer retry and preserve user input |
| Success | Confirm what happened and offer next useful action |
| No internet | Show cached/read-only content where safe; queue/retry where appropriate |
| Permission denied | Explain why permission helps and provide manual fallback |
| No result | Show query/filter context and broaden/clear options |
| Unavailable | Do not fabricate; show source/freshness and alternatives |
| Payment pending | Keep booking unconfirmed, allow safe status refresh/support |
| Payment failed | Explain retry/change-method/support path |
| Booking pending | Show current server state and expected next action |
| Booking failed | Keep user safe, do not reduce confidence in inventory incorrectly |
| Session expired | Preserve return target, re-authenticate, never lose form unexpectedly |
| Stale data | Show timestamp and request refresh before a high-stakes action |
| Partial failure | Render available sections and identify missing part |
| Unauthorized | Show no data leakage and a safe return path |
| Destructive action | Confirm consequence and provide cancel/undo when possible |

### Recovery rules

- Preserve search query and filters on transient errors.
- Preserve the last valid itinerary while a new AI version is being calculated.
- Preserve payment/booking reference through a refresh where backend supports it.
- Never tell a user “booking failed” merely because notification delivery failed.
- Never tell a partner “approved” before admin state is authoritative.
- Never expose secrets in errors, screenshots, logs or prompt playground output.

### Partner/Admin recovery rules (bổ sung Phiên 02)

| Tình huống | Hành vi UI bắt buộc |
|---|---|
| **Listing readiness** | Partner thấy checklist "điều kiện để bookable" (ảnh, mô tả, phòng, inventory, giá, policy) ngay trong `PA-09`; mục thiếu được highlight, nút Submit for review disabled cho đến khi đủ. |
| **Listing activation** | Sau admin approve, listing có state riêng: `draft → pending_review → approved → active → suspended`. Partner thấy rõ trạng thái hiện tại + bước kế tiếp; `active` mới nhận booking. |
| **Claim conflict** | Hai claim cùng `place_id` → claim sau thấy "Địa điểm này đã có yêu cầu sở hữu đang xét"; không cho submit, đề xuất liên hệ hỗ trợ. Admin (`AD-08`) thấy cả hai claim side-by-side. |
| **Evidence rejected** | Partner thấy lý do reject cụ thể từng evidence + nút "Nộp lại" trực tiếp trên `PA-08`, không phải làm lại toàn bộ claim. |
| **Delayed webhook (partner view)** | `PA-14/PA-15` thấy booking "Đang xác nhận thanh toán" thay vì "Chưa thanh toán" khi webhook chưa đến — tránh partner từ chối khách oan. |
| **Price/inventory changed** | Partner sửa giá/inventory có booking đang hold → cảnh báo xung đột, yêu cầu xác nhận; booking đang hold giữ giá cũ theo policy hold. |

---

## 10. MVP priority

## 10.1 P0 — required for MVP demo

### Traveler

- SH-01, SH-02, SH-03, SH-04, SH-05, SH-06, SH-09
  (`SH-03`/`SH-04` chốt giữ P0 — first-run experience, thiếu thì demo trông chưa hoàn chỉnh)
- TR-01 through TR-11 except optional score explanation
- TP-01 through TP-11 (migrated from `AI-01`–`AI-11`; `TP-12`–`TP-14` là P1)
- BK-01 through BK-12
- CM-01 through CM-05, CM-10, CM-11

### Partner

- PA-01 through PA-15, PA-18
- Complete claim/verification state machine
- Accommodation, room, inventory, price and booking basics

### Admin

- AD-01 through AD-08
- AD-11, AD-13, AD-14, AD-15, AD-22, AD-25
- AC-01, AC-02, AC-03, AC-05, AC-06, AC-08, AC-09, AC-10
  (migrated from `AI-01/02/03/05/06/08/09/10` of Admin AI Control Center)

P0 success path:

```text
User login
→ explore
→ accommodation detail
→ choose room
→ demo payment
→ server-confirmed booking
→ AI planner
→ itinerary
→ save trip

Partner claim
→ verification
→ accommodation
→ room/inventory/price
→ booking inbox

Admin login
→ overview
→ approve claim
→ monitor booking/payment
→ configure AI provider/prompt/tool/safety
```

## 10.2 P1 — after MVP

- Email verification/reset password
- Notification inbox and delivery management
- Weather detail and Discovery Score explanation
- AI feedback and draft plan list
- Cancellation/refund UI
- Community feed, comments, rating and moderation
- Profile editor/settings
- Partner media, reviews, promotions basics
- Admin catalog, rooms/inventory advanced, trips/community, reviews/media, notifications/email,
  analytics, system settings
- AI model registry, prompt diff/review, rollout and observability

## 10.3 P2 — advanced

- Followers/following graph
- Advanced promotion engine
- Advanced analytics and recommendation controls
- Trip group discovery UI beyond admin
- Full staged AI release governance
- Provider failover optimization
- Advanced route visualization and offline itinerary support
- Multi-region/production operational tooling

---

## 11. UX consistency checklist

### Navigation

- [ ] Mobile has exactly five bottom tabs.
- [ ] Booking is reachable from Profile, Trip and confirmation without becoming a sixth tab.
- [ ] Back returns to meaningful previous context.
- [ ] Deep links preserve target and return after authentication.
- [ ] Partner/admin navigation is separate from consumer navigation.
- [ ] Unauthorized users never see protected content.

### Search and filters

- [ ] Search always supports recent/popular states.
- [ ] Results preserve query and filters across map/list/detail return.
- [ ] Filter chips are visible and removable.
- [ ] Bookable and partner verified are distinct filters/badges.
- [ ] No-result recovery explains how to broaden search.

### Maps

- [ ] Map permission is optional and has manual fallback.
- [ ] Map/list state remains synchronized.
- [ ] Route loading/unavailable/stale states exist.
- [ ] Route ribbon is used for actual routes, not random decoration.

### Detail pages

- [ ] Every factual value has source/freshness behavior.
- [ ] Non-partner pages never show Book Now.
- [ ] Partner/bookable pages show room/availability/payment rules.
- [ ] Primary CTA changes based on data truth, not only visual category.

### Booking and payment

- [ ] State machine is visible and consistent.
- [ ] Payment pending is not payment success.
- [ ] Frontend never arbitrarily confirms booking.
- [ ] Payment failure and expiry provide recovery.
- [ ] Booking confirmation has code and next actions.

### AI

- [ ] AI is visibly labeled.
- [ ] AI output shows grounding/freshness context.
- [ ] No invention rule is represented in UI and prompt controls.
- [ ] Tool calls and validation appear in Admin AI Control Center.
- [ ] Prompt versions can be compared and rolled back.
- [ ] Provider secrets are masked/server-side.
- [ ] Failed validation does not replace last valid itinerary.

### Community

- [ ] Use This Trip creates a derived copy.
- [ ] Original trip remains unchanged.
- [ ] Customize for me is a derived-trip AI operation.
- [ ] Verified Trip is system-backed.
- [ ] Like/comment/follow/rate require correct auth and moderation states.

### Partner

- [ ] Claim begins from existing Place ID.
- [ ] Evidence and verification status are visible.
- [ ] Approval gates operational actions.
- [ ] Partner cannot self-confirm payment or change ownership arbitrarily.

### Admin

- [ ] Every high-impact action creates an audit event.
- [ ] Tables have loading/empty/error/no-permission states.
- [ ] Bulk actions require selection and confirmation.
- [ ] Charts do not rely on color alone.
- [ ] AI configuration is separate, permissioned and observable.
- [ ] Secrets and PII are redacted.

### Accessibility and motion

- [ ] WCAG AA contrast and visible focus.
- [ ] 44px/pt targets.
- [ ] Keyboard and screen-reader order follows DOM/reading order.
- [ ] No hover-only behavior.
- [ ] `prefers-reduced-motion` renders a complete readable final state.
- [ ] Motion uses transform/opacity where possible and does not cause layout shift.
- [ ] Loading states reserve dimensions.

---

## 12. Conflicts, ambiguities and decisions required

No direct business-rule conflict was found between the three source documents. The following are
**open product decisions** that should be resolved before visual design and implementation:

1. **Public web scope:** Is Public Web only for SEO/discovery, or should it have the full authenticated
   planner and booking experience equal to mobile?
2. **Authentication gate:** Which actions require login in the demo: save, AI plan generation, booking,
   community interaction, or only final persistence?
3. **Payment provider:** The documents intentionally leave the final provider open. Confirm whether
   the demo uses VietQR simulation, a real provider sandbox or both.
4. **Map provider and map UX:** Confirm Google Maps Platform versus another provider and whether map
   interactions are a P0 demo requirement.
5. **Weather provider:** Confirm source, forecast horizon and stale-data threshold.
6. **AI provider policy:** Confirm the first provider/model and whether the provider adapter must
   support OpenAI-compatible and Anthropic-compatible formats in the first release.
7. **Admin role model:** Confirm whether AI operator is a separate permission bundle under ADMIN or
   a separate role label in the UI.
8. **Partner verification evidence:** Confirm accepted evidence types and whether documents are
   required for every partner in the demo.
9. **Booking cancellation/refund:** Confirm whether cancellation is P0 or P1 and who can approve refunds.
10. **Community privacy:** Define public, unlisted and private trip behavior and default setting.
11. **Trip fingerprint visibility:** Should equivalent-trip grouping be admin-only in MVP or visible
    to travelers as a community grouping?
12. **Notification channels:** Confirm whether MVP includes only in-app notifications or also email/push.
13. **Language:** Confirm Vietnamese-only MVP versus Vietnamese + English from the first visual design.
14. **Theme:** Confirm whether dark mode is required for traveler MVP or only designed as a future mode;
    Admin can remain light workspace + dark rail if needed.
15. **Prototype breadth:** Google Stitch may generate many screens; decide whether the first visual pass
    should prioritize P0 consumer flow, full admin AI Control Center, or all surfaces at lower fidelity.

These are product/configuration decisions, not reasons to change the existing business logic. Until
confirmed, the architecture uses the least surprising defaults from the source documents.
