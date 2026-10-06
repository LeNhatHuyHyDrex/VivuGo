# VivuGo — Project Context & System Specification

> Tài liệu này là **context chính thức cho AI Agent** khi làm việc với dự án VivuGo.
> Agent phải đọc toàn bộ file này trước khi tư vấn, thiết kế hoặc code.
> **Hiện tại CHƯA CODE.** Giai đoạn hiện tại là hoàn thiện system design, architecture, data model, API contract, deployment plan và checklist chuẩn bị.

---

# 1. TỔNG QUAN DỰ ÁN

## 1.1. Tên dự án

Tên làm việc hiện tại: **VivuGo**

Đây là một nền tảng du lịch Việt Nam kết hợp:

- AI Travel Planner
- Khám phá địa điểm
- Hotel / Homestay / Villa booking
- Restaurant discovery
- Community Trips
- Review / Rating / Comment / Like
- Bản đồ và tối ưu tuyến đường
- Weather intelligence
- Thanh toán
- Email / Push notification
- Partner dashboard
- Admin dashboard

Mục tiêu hiện tại:

> Xây dựng một sản phẩm hoàn chỉnh để demo/thi đồ án, với kiến trúc đủ tốt để sau này có thể mở rộng thành sản phẩm thực tế.

Hiện tại dự kiến chỉ có khoảng 1–2 người dùng đồng thời khi demo. Chưa có traffic thương mại thực tế.

---

# 2. NGUYÊN TẮC QUAN TRỌNG CHO AGENT

Agent phải:

1. Không tự ý thay đổi kiến trúc lớn khi chưa giải thích lý do.
2. Không code ngay nếu user đang yêu cầu thiết kế hệ thống.
3. Khi có vấn đề kiến trúc, phải tư vấn trước.
4. Ưu tiên giải pháp đơn giản, ổn định, phù hợp đồ án nhưng có khả năng mở rộng.
5. Không over-engineering.
6. Không tự biến hệ thống thành microservices nếu chưa có lý do thực tế.
7. Ưu tiên **Modular Monolith** cho backend.
8. Không lưu API secret trong Git.
9. Không lưu ảnh binary trực tiếp trong PostgreSQL.
10. Không để AI tự bịa dữ liệu địa điểm, giá phòng, thời tiết, availability.
11. Dữ liệu thực phải lấy từ database hoặc external API thông qua backend tools/services.
12. Ranking phải do backend/business logic tính; LLM chủ yếu dùng để hiểu yêu cầu, lập kế hoạch và giải thích.
13. Không tin trạng thái payment từ frontend; booking chỉ được confirm sau khi backend xác minh payment/webhook.
14. Provider/Partner không được tự ý claim một địa điểm chỉ bằng cách nhập tên. Phải có quy trình claim + verification + admin approval.
15. Hotel không phải đối tác vẫn có thể xuất hiện trong discovery nếu có dữ liệu từ Google Places/nguồn hợp lệ, nhưng không được book trực tiếp trên VivuGo nếu không có inventory/đối tác.
16. Partner không tự động được ưu tiên ranking chỉ vì là partner.
17. User "Use This Trip" phải tạo bản sao/derived trip, không sửa trip gốc.
18. Nếu nhiều community trips tương đương, hệ thống cần nhận diện bằng normalized itinerary/trip fingerprint và gom vào một trip group.
19. Không khẳng định một ứng dụng/tên thương hiệu/API/domain/trademark còn trống nếu chưa kiểm tra nguồn chính thức.

---

# 3. CẤU TRÚC REPOSITORY

Dùng **1 GitHub repository duy nhất** theo mô hình monorepo:

```text
VivuGo/
│
├── mobile/                    # Flutter mobile app
│
├── web/                       # Localgo Vite/React public web client (canonical)
├── web-reference-next/        # Preserved Next.js public client for rollback/reference
│
├── backend/                   # NestJS REST API
│
├── admin/                     # Admin dashboard (Next.js)
│
├── partner/                   # Partner dashboard (Next.js)
│
├── docs/                      # System design, diagrams, API docs
│   ├── diagrams/
│   ├── architecture/
│   ├── database/
│   ├── api/
│   └── deployment/
│
├── infrastructure/            # Docker, Nginx, deployment config
│
├── scripts/                   # Utility scripts
│
├── .gitignore
├── README.md
└── PROJECT_CONTEXT.md         # File này
```

## GitHub

Chỉ cần 1 repository:

```text
GitHub
└── VivuGo
    ├── mobile
    ├── web
    ├── backend
    ├── admin
    ├── partner
    ├── docs
    └── infrastructure
```

Không tạo nhiều repository ở giai đoạn hiện tại.

---

# 4. DEPLOYMENT TARGET

## Web

`web/` → **Vercel**

```text
GitHub/VivuGo/web
        ↓
      Vercel
        ↓
   VivuGo Web
```

Vercel Root Directory:

```text
web
```

## Backend

`backend/` → **VPS**

Hiện tại có VPS free khoảng:

```text
1 OCPU
1 GB RAM
```

Dùng cho demo 1–2 người dùng đồng thời.

Backend:

```text
backend/
   ↓
Docker
   ↓
VPS
   ↓
NestJS
```

Có thể dùng Nginx reverse proxy:

```text
Internet
   ↓
Nginx
   ↓
NestJS container
```

## Mobile

`mobile/` → Flutter.

Demo Android:

```bash
flutter build apk --release
```

File:

```text
build/app/outputs/flutter-apk/app-release.apk
```

Google Play sau này:

```bash
flutter build appbundle --release
```

---

# 5. DATABASE VÀ STORAGE

## Database

Không lưu database thật trong GitHub.

Dùng:

**PostgreSQL + PostGIS**

Khuyến nghị hiện tại:

**Supabase PostgreSQL**

GitHub chỉ lưu:

```text
backend/
└── prisma/
    ├── schema.prisma
    └── migrations/
```

Dữ liệu thật nằm trên PostgreSQL/Supabase.

Các nhóm dữ liệu dự kiến:

- users
- user_preferences
- roles
- permissions
- accommodations
- accommodation_claims
- accommodation_verifications
- room_types
- room_inventory
- room_prices
- bookings
- booking_items
- payments
- restaurants
- places
- trips
- trip_days
- trip_items
- trip_groups
- trip_uses / derived_trips
- reviews
- comments
- likes
- favorites
- follows
- weather_cache
- notifications
- email_logs
- partner_profiles
- admin_actions
- moderation_reports

---

# 6. IMAGE / MEDIA STORAGE

Không lưu ảnh trực tiếp vào PostgreSQL.

Dùng:

**Cloudinary**

Các loại ảnh:

- Hotel
- Homestay
- Villa
- Room
- Restaurant
- Place
- User avatar
- Trip photos
- Community content

Database chỉ lưu metadata/URL:

```text
cloudinary_public_id
secure_url
width
height
resource_type
```

Upload có thể dùng direct upload nếu phù hợp, nhưng phải đảm bảo security.

Không lưu Cloudinary API Secret trong Flutter.

---

# 7. ACCOMMODATION MODEL

VivuGo không chỉ có hotel.

Có:

```text
Accommodation
├── HOTEL
├── HOMESTAY
└── VILLA
```

Có thể mở rộng sau:

```text
RESORT
HOSTEL
APARTMENT
GUESTHOUSE
```

Mỗi accommodation có:

- Name
- Type
- Address
- Latitude
- Longitude
- Google Place ID nếu có
- Description
- Images
- Rating
- Review count
- Amenities
- Partner status
- Verification status

---

# 8. NON-PARTNER VS PARTNER

## Non-partner

Địa điểm lấy từ nguồn discovery hợp lệ như Google Places.

User có thể:

- Xem thông tin
- Xem rating
- Xem khoảng cách
- Xem bản đồ
- Xem ảnh/dữ liệu được phép sử dụng
- Mở Google Maps/nguồn đặt phòng phù hợp

Nhưng:

```text
Không có inventory của VivuGo
→ Không Book Now trực tiếp trên VivuGo
```

## Partner

Partner phải:

1. Tìm địa điểm có sẵn.
2. Chọn đúng Place ID.
3. Chọn "Claim this business".
4. Gửi yêu cầu.
5. Xác minh quyền sở hữu/quản lý.
6. Có thể upload giấy tờ nếu cần.
7. Admin review.
8. Approved.
9. Truy cập Partner Dashboard.
10. Quản lý accommodation.
11. Quản lý room types.
12. Quản lý giá.
13. Quản lý availability/inventory.
14. Quản lý booking.
15. Quản lý chính sách.

Chỉ sau khi có inventory/booking configuration hợp lệ mới được:

```text
BOOK NOW
```

---

# 9. ANTI-FAKE CLAIM

Không cho user:

```text
Nhập "Tên khách sạn ABC"
→ tự trở thành chủ khách sạn ABC
```

Phải dùng:

```text
Google Place / Existing Business
        ↓
Select Place ID
        ↓
Claim
        ↓
Verification
        ↓
Admin Approval
        ↓
Partner
```

Nếu có tranh chấp:

```text
Claim
   ↓
Admin Review
   ↓
Evidence
   ↓
Approve / Reject / Request More Evidence
```

---

# 10. RANKING

Không để LLM quyết định ranking cuối cùng.

Backend Ranking Engine tính điểm dựa trên các yếu tố phù hợp, ví dụ:

- Rating
- Review count
- Distance
- User preference
- Price
- Availability
- Weather suitability
- Open/closed
- Match category
- Data freshness
- Partner/bookable status

Quan trọng:

> Partner status không được tự động làm một accommodation kém chất lượng đứng trên accommodation tốt hơn.

Ví dụ UI:

```text
Discovery Score: 87
```

Đây là điểm của VivuGo, không được gọi là "Google ranking".

---

# 11. USER APP / WEB

Các khu vực chính:

```text
Home
Explore
AI Planner
Trips
Profile
```

Có thể có Booking là section riêng.

## Home

- Search
- Suggested destinations
- Nearby
- Weather
- Popular accommodations
- Restaurants
- Places
- Community trips
- AI entry point

## Explore

Filter:

- Hotel
- Homestay
- Villa
- Restaurant
- Places
- Price
- Rating
- Distance
- Open now
- Bookable only

## Booking

Booking phải là section độc lập.

User có thể:

```text
Booking
→ Search accommodation
→ Detail
→ Select room
→ Date
→ Guests
→ Price
→ Payment
→ Confirmation
```

---

# 12. AI TRAVEL PLANNER

AI nhận:

- Destination
- Start/end date
- Number of people
- Budget
- Preferences
- Transport
- Weather requirements
- Desired activities

Luồng:

```text
User
 ↓
Flutter/Web
 ↓
POST /ai/travel-plan
 ↓
NestJS
 ↓
AI Intent Parser
 ↓
Backend Tools
 ├── Places
 ├── Restaurants
 ├── Accommodations
 ├── Weather
 ├── Routes
 ├── Ranking
 └── Database
 ↓
Itinerary Optimizer
 ↓
AI Explanation
 ↓
JSON Itinerary
 ↓
Flutter/Web
 ↓
User
```

AI không được tự bịa:

- giá
- availability
- rating
- địa chỉ
- thời tiết
- khoảng cách
- opening hours

---

# 13. AI ITINERARY EDITING

Sau khi AI tạo trip, user có thể:

- Xóa địa điểm
- Thay địa điểm
- Đổi nhà hàng
- Đổi hotel
- Favorite
- Kéo/thay đổi thứ tự nếu UI hỗ trợ
- Hỏi AI tối ưu lại
- Điều chỉnh ngân sách
- Điều chỉnh thời gian

Ví dụ:

```text
Trip
 ↓
User Remove Place A
 ↓
AI Re-optimize
 ↓
Check route
 ↓
Check opening hours
 ↓
Check weather
 ↓
Check budget
 ↓
New itinerary
```

---

# 14. COMMUNITY TRIPS

User có thể:

```text
AI tạo trip
 ↓
User chỉnh sửa
 ↓
User thực sự đi
 ↓
Hoàn thành
 ↓
Share trip
```

Trip có:

- Title
- Destination
- Duration
- Budget
- People
- Itinerary
- Photos
- Rating
- Like
- Comment
- Follow
- Use This Trip

## Original Trip / Derived Trip

Trip gốc:

```text
Trip A
└── Original
```

User khác:

```text
Trip A
├── User B → Derived Trip
├── User C → Derived Trip
└── User D → Derived Trip
```

Không sửa trực tiếp Trip A.

---

# 15. TRIP FINGERPRINT / GROUPING

Khi publish trip, hệ thống tạo normalized fingerprint dựa trên các yếu tố phù hợp:

- Destination
- Day order
- Place IDs
- Restaurant IDs
- Accommodation
- Time windows
- Transportation
- Itinerary structure

Ví dụ:

```text
Normalize Trip
      ↓
Sort/Normalize relevant fields
      ↓
Canonical JSON
      ↓
Hash
      ↓
Trip Fingerprint
```

Nếu fingerprint tương đương:

```text
Existing Trip Group
       ↓
Attach as equivalent/derived trip
```

Nếu chưa:

```text
Create Original Trip Group
```

Không nên chỉ dùng title để xác định trip giống nhau.

---

# 16. COMMUNITY RANKING

Không tạo một "Best Trip" duy nhất.

Các chế độ:

- Trending
- Most liked
- Highest rated
- Most used
- Most followed
- Newest

Đây là các filter/sort khác nhau.

---

# 17. VERIFIED TRIP

Có thể có:

```text
Verified Trip
```

Nếu có bằng chứng phù hợp như:

- Booking
- Check-in
- Trip completion
- Signals khác

Không nên cho user tự tick "Verified" mà không có verification logic.

---

# 18. BOOKING FLOW

```text
User
 ↓
Accommodation
 ↓
Room
 ↓
Check Availability
 ↓
Create Booking
 ↓
Pending Payment
 ↓
Payment
 ↓
Payment Provider / VietQR
 ↓
Bank/Provider
 ↓
Webhook
 ↓
NestJS Verify
 ↓
Payment SUCCESS?
 ├── NO → Failed / Expired
 └── YES
       ↓
Confirm Booking
       ↓
Reduce/lock inventory
       ↓
Generate Booking Code
       ↓
Email
       ↓
Push Notification
```

Frontend không được tự quyết định:

```text
payment_success = true
```

Backend phải verify.

---

# 19. EMAIL

Email cần phục vụ:

- Welcome
- Verify email
- Forgot password
- OTP/reset code
- Booking confirmation
- Booking cancellation
- Payment result
- Reminder
- Room/accommodation issue
- Partner notification
- Admin notification

Có thể dùng:

**Resend** hoặc dịch vụ email transactional tương đương.

Backend có:

```text
Notification Service
Email Service
Email Template
Email Log
```

Không gửi email trực tiếp từ Flutter.

---

# 20. AUTHENTICATION

Có thể dùng:

**Firebase Authentication**

Các phương thức:

- Email/password
- Google
- Facebook
- Có thể thêm phone nếu cần

Flow:

```text
User
 ↓
Google/Facebook/Email
 ↓
Firebase Auth
 ↓
ID Token
 ↓
NestJS
 ↓
Verify Token
 ↓
Find/Create User
 ↓
PostgreSQL
 ↓
Role
 ↓
Access
```

Roles:

```text
USER
PARTNER
ADMIN
```

Authorization phải nằm ở backend.

---

# 21. MAPS

Có thể dùng Google Maps Platform:

- Places API
- Maps
- Routes API
- Geocoding nếu cần

Không gọi secret backend API trực tiếp từ frontend nếu key có quyền nguy hiểm.

Frontend/public map key phải có restrictions.

Backend giữ secret server-side keys.

---

# 22. WEATHER

Weather Service:

```text
User destination
 ↓
Coordinates
 ↓
Weather API
 ↓
Cache
 ↓
Weather Service
 ↓
AI interpretation
```

Không gọi weather API mỗi lần render nếu có thể cache.

---

# 23. REDIS

Redis có thể dùng cho:

- Cache
- Weather cache
- Place search cache
- Rate limiting
- Temporary booking state
- Queue support
- Session/temp data

VPS 1GB RAM cần cân nhắc kỹ việc chạy Redis + PostgreSQL + NestJS + Nginx cùng máy.

Nếu PostgreSQL dùng Supabase thì VPS chỉ cần:

```text
Nginx
NestJS
Redis (nếu thực sự cần)
```

Có thể bỏ Redis ở MVP nếu chưa cần để giảm RAM.

---

# 24. BACKEND

Technology:

```text
NestJS
TypeScript
REST API
PostgreSQL
PostGIS
Prisma
Redis
Swagger/OpenAPI
Docker
```

Kiến trúc:

```text
backend/src/
├── auth/
├── users/
├── accommodations/
├── rooms/
├── bookings/
├── payments/
├── restaurants/
├── places/
├── trips/
├── itinerary/
├── community/
├── ranking/
├── weather/
├── maps/
├── ai/
├── reviews/
├── favorites/
├── notifications/
├── media/
├── partner/
├── admin/
├── common/
└── main.ts
```

Không nhất thiết phải tạo toàn bộ module ngay lập tức. Thiết kế trước, implement theo phase.

---

# 25. WEB

Technology:

```text
Vite
React
TypeScript
Localgo glassmorphism/motion UI
```

Web dùng API của NestJS.

```text
Vite/React
 ↓
REST API
 ↓
NestJS
```

`web-reference-next/` giữ bản Next.js cũ để rollback/reference; không phải public client canonical hiện tại.

Không để web truy cập trực tiếp database.

---

# 26. MOBILE

Technology:

```text
Flutter
Dart
Riverpod
GoRouter
Dio
Freezed
json_serializable
```

Architecture gợi ý:

```text
mobile/lib/
├── core/
├── config/
├── routing/
├── shared/
├── features/
│   ├── auth/
│   ├── home/
│   ├── explore/
│   ├── ai_planner/
│   ├── accommodations/
│   ├── booking/
│   ├── trips/
│   ├── community/
│   ├── profile/
│   ├── notifications/
│   └── settings/
└── main.dart
```

---

# 27. ADMIN DASHBOARD

Admin có thể:

- User management
- Partner verification
- Accommodation claims
- Moderation
- Reviews
- Reports
- Booking overview
- Payment overview
- Community moderation
- Content management
- System configuration
- Audit logs

---

# 28. PARTNER DASHBOARD

Partner có:

```text
Dashboard
Accommodation
Room Types
Inventory
Prices
Bookings
Customers
Reviews
Promotions
Policies
Profile
Verification
```

Partner không được:

- Tự thay đổi ownership
- Claim accommodation khác sau khi verified nếu không qua quy trình
- Tự chỉnh booking đã hoàn tất
- Tự xác nhận payment

---

# 29. SECURITY

Phải chuẩn bị:

- HTTPS
- JWT/Firebase token verification
- Role-based authorization
- Input validation
- Rate limiting
- CORS
- Helmet/security headers
- Password never stored plaintext
- API key restrictions
- Environment variables
- Webhook signature verification
- Upload MIME/type/size validation
- SQL injection protection qua ORM
- XSS protection
- CSRF considerations nếu dùng cookie auth
- Audit logs cho admin
- Booking ownership checks
- Partner permission checks

---

# 30. ENVIRONMENT VARIABLES

Không commit `.env`.

Các nhóm secret/config dự kiến:

```text
DATABASE_URL
DIRECT_URL

GOOGLE_MAPS_API_KEY
GOOGLE_PLACES_API_KEY
GOOGLE_ROUTES_API_KEY

FIREBASE_PROJECT_ID
FIREBASE_CLIENT_EMAIL
FIREBASE_PRIVATE_KEY

CLOUDINARY_CLOUD_NAME
CLOUDINARY_API_KEY
CLOUDINARY_API_SECRET
CLOUDINARY_UPLOAD_PRESET

AI_API_KEY
AI_BASE_URL
AI_MODEL

WEATHER_API_KEY

RESEND_API_KEY
EMAIL_FROM

PAYMENT_API_KEY
PAYMENT_SECRET
PAYMENT_WEBHOOK_SECRET

REDIS_URL

JWT_SECRET nếu kiến trúc cần
```

Tên biến thực tế phải được thống nhất trong `.env.example`.

---

# 31. EXTERNAL SERVICES

Các service dự kiến:

| Service | Mục đích |
|---|---|
| GitHub | Source code |
| Vercel | Web hosting |
| Oracle VPS | Backend |
| Supabase/PostgreSQL | Database |
| Cloudinary | Images/media |
| Firebase Auth | Authentication |
| Firebase Cloud Messaging | Push |
| Google Maps Platform | Maps/Places/Routes |
| Weather provider | Weather |
| AI provider | AI planner |
| Resend/email provider | Transactional email |
| Payment provider/VietQR | Payment |

Agent phải kiểm tra API/version/pricing hiện tại nếu cần triển khai thật.

---

# 32. DEPLOYMENT

## Web

```text
Developer
 ↓
Git push
 ↓
GitHub
 ↓
Vercel
 ↓
Vite build
 ↓
Production Web
```

## Backend

```text
Developer
 ↓
Git push
 ↓
GitHub
 ↓
VPS
 ↓
Docker
 ↓
NestJS
 ↓
Nginx
 ↓
HTTPS API
```

## Mobile

```text
Developer
 ↓
Flutter
 ↓
flutter build apk --release
 ↓
APK
```

Sau này:

```text
flutter build appbundle --release
 ↓
Google Play
```

---

# 33. REQUEST FLOW

Mọi chức năng quan trọng nên đi theo:

```text
User
 ↓
Flutter / Next.js
 ↓
API Client
 ↓
HTTP Request
 ↓
NestJS Controller
 ↓
Auth Guard
 ↓
Authorization
 ↓
DTO Validation
 ↓
Service
 ↓
Business Logic
 ↓
Repository / Prisma
 ↓
PostgreSQL
 ↓
External Services nếu cần
 ↓
Response DTO
 ↓
Flutter / Web
 ↓
User
```

---

# 34. AI ARCHITECTURE

AI không nên có quyền truy cập database trực tiếp.

Đúng:

```text
User
 ↓
AI API
 ↓
NestJS AI Module
 ↓
Tool Calling
 ├── searchPlaces()
 ├── searchAccommodations()
 ├── searchRestaurants()
 ├── getWeather()
 ├── calculateRoute()
 ├── calculateRanking()
 └── getAvailability()
 ↓
AI
 ↓
Structured JSON
 ↓
Validator
 ↓
User
```

Sai:

```text
Flutter
 ↓
LLM
 ↓
LLM tự bịa hotel/rating/price
```

---

# 35. DATA OWNERSHIP

## Google/External source

Chủ yếu dùng cho discovery/reference theo quyền API.

## VivuGo

Sở hữu/quản lý dữ liệu:

- User
- Partner
- Booking
- Room inventory
- Price configured by partner
- Reviews
- Community trips
- Internal ranking
- Internal itinerary

## Cloudinary

Lưu media.

## PostgreSQL

Lưu structured data.

---

# 36. MVP CHO ĐỒ ÁN

Không cần làm mọi thứ hoàn hảo ngay.

## Phase 1 — Core

- Auth
- Home
- Explore
- Accommodation
- Places
- Restaurant
- Maps
- Weather
- AI Planner
- Trips
- Basic booking
- Basic partner
- Basic admin

## Phase 2

- Payment
- Email
- Push
- Community
- Reviews
- Trip grouping
- Trip fingerprint
- Advanced ranking

## Phase 3

- Real provider integrations
- Advanced availability
- Promotions
- Analytics
- Recommendation engine
- More anti-fraud
- Production scaling

---

# 37. MVP BOOKING

Đối với demo, có thể dùng:

```text
Partner
 ↓
Create accommodation
 ↓
Create room
 ↓
Set price
 ↓
Set inventory
 ↓
User
 ↓
Book
 ↓
Demo payment / VietQR flow
 ↓
Confirm
```

Nhưng architecture phải để sẵn webhook/payment state để sau này tích hợp payment thật.

---

# 38. TRẠNG THÁI BOOKING

Nên thiết kế state machine.

Ví dụ:

```text
PENDING_PAYMENT
      ↓
PAID
      ↓
CONFIRMED
      ↓
COMPLETED
```

Nhánh khác:

```text
PENDING_PAYMENT
 ├── EXPIRED
 └── PAYMENT_FAILED
```

Cancellation:

```text
CONFIRMED
 ↓
CANCEL_REQUESTED
 ↓
CANCELLED
```

Không cho client tùy ý chuyển trạng thái.

---

# 39. TRẠNG THÁI PAYMENT

Ví dụ:

```text
PENDING
 ↓
PROCESSING
 ↓
SUCCESS
```

hoặc:

```text
FAILED
EXPIRED
REFUNDED
```

---

# 40. TRẠNG THÁI PARTNER CLAIM

```text
DRAFT
 ↓
SUBMITTED
 ↓
UNDER_REVIEW
 ├── REJECTED
 ├── NEED_MORE_INFO
 └── APPROVED
```

---

# 41. TRẠNG THÁI ACCOMMODATION

```text
DRAFT
 ↓
PENDING_REVIEW
 ↓
ACTIVE
```

hoặc:

```text
SUSPENDED
REJECTED
ARCHIVED
```

---

# 42. UX/UI DIRECTION

Phong cách:

- Modern travel app
- Clean
- Premium nhưng không quá phức tạp
- Mobile-first
- Cards
- Rounded corners
- Maps
- Images lớn
- Clear CTA
- Dark/light theme nếu phù hợp

Màu thương hiệu có thể nghiên cứu:

- Purple → Sky Blue gradient
- Neutral backgrounds
- Dark cards khi cần

Không làm UI quá nhiều gradient gây khó đọc.

---

# 43. DOCUMENTATION

Trong `docs/` cần có:

```text
docs/
├── diagrams/
│   ├── 01-user-flow.xml
│   ├── 02-system-architecture.xml
│   ├── 03-request-processing.xml
│   ├── 04-authentication.xml
│   ├── 05-ai-planner.xml
│   ├── 06-booking.xml
│   ├── 07-partner-claim.xml
│   ├── 08-media-upload.xml
│   ├── 09-community-trip.xml
│   ├── 10-payment.xml
│   ├── 11-notification.xml
│   └── 12-deployment.xml
│
├── architecture/
├── database/
├── api/
└── deployment/
```

Tất cả diagram phải thể hiện **hướng xử lý bằng mũi tên**.

Ví dụ:

```text
A ───────► B ───────► C
```

---

# 44. QUY TẮC CHO AGENT KHI BẮT ĐẦU CODE

Trước khi code:

1. Đọc `PROJECT_CONTEXT.md`.
2. Kiểm tra repository hiện tại.
3. Kiểm tra cấu trúc thư mục hiện tại.
4. Xác định phần nào đã tồn tại.
5. Không ghi đè code hiện tại nếu chưa kiểm tra.
6. Đề xuất architecture final.
7. Xác nhận dependency/version.
8. Thiết kế database schema.
9. Thiết kế API contract.
10. Thiết kế auth.
11. Thiết kế deployment.
12. Sau khi user đồng ý mới implement.

---

# 45. CÁCH AGENT PHẢI LÀM VIỆC

Khi user yêu cầu implement một feature:

```text
1. Hiểu requirement
2. Kiểm tra code liên quan
3. Xác định files cần thay đổi
4. Nêu kế hoạch ngắn
5. Implement
6. Run/test
7. Fix errors
8. Report files changed
9. Report commands/test result
```

Nếu có nhiều bước, chia thành từng phase.

Không đưa một đống lệnh quá dài nếu chưa cần.

---

# 46. CẤU TRÚC MỤC TIÊU CHI TIẾT

```text
VivuGo/
│
├── mobile/
│   ├── android/
│   ├── ios/
│   ├── lib/
│   │   ├── core/
│   │   ├── config/
│   │   ├── routing/
│   │   ├── shared/
│   │   └── features/
│   ├── test/
│   └── pubspec.yaml
│
├── web/
│   ├── app/
│   ├── components/
│   ├── lib/
│   ├── public/
│   ├── tests/
│   └── package.json
│
├── backend/
│   ├── src/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── accommodations/
│   │   ├── rooms/
│   │   ├── bookings/
│   │   ├── payments/
│   │   ├── restaurants/
│   │   ├── places/
│   │   ├── trips/
│   │   ├── itinerary/
│   │   ├── community/
│   │   ├── ranking/
│   │   ├── weather/
│   │   ├── maps/
│   │   ├── ai/
│   │   ├── reviews/
│   │   ├── favorites/
│   │   ├── notifications/
│   │   ├── media/
│   │   ├── partner/
│   │   ├── admin/
│   │   ├── common/
│   │   └── main.ts
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   ├── test/
│   ├── Dockerfile
│   └── package.json
│
├── admin/
│
├── partner/
│
├── docs/
│   ├── diagrams/
│   ├── architecture/
│   ├── database/
│   ├── api/
│   └── deployment/
│
├── infrastructure/
│   ├── docker/
│   ├── nginx/
│   └── scripts/
│
├── scripts/
│
├── .gitignore
├── README.md
└── PROJECT_CONTEXT.md
```

---

# 47. FIRST DESIGN TASK FOR AGENT

**Chưa code.**

Hãy giúp user hoàn thiện:

### A. Architecture
- Final architecture
- Component diagram
- Deployment architecture
- Data flow

### B. Database
- ERD
- Tables
- Relationships
- Indexes
- PostGIS usage
- Booking state machine
- Payment state machine
- Trip fingerprint model

### C. API
- API modules
- Endpoints
- Request/response DTO
- Auth
- Error format

### D. AI
- AI provider abstraction
- Tool calling
- Prompt architecture
- Structured output
- Validation
- Cost control
- Rate limiting

### E. External services
Xác định chính xác:
- Google Maps/Places/Routes
- Firebase
- Cloudinary
- Weather
- AI provider
- Email
- Payment
- Supabase

### F. Deployment
- Vercel
- VPS
- Docker
- Nginx
- Domain
- HTTPS
- Environment variables
- CI/CD

### G. Security
- Auth
- RBAC
- API secrets
- Upload
- Payment webhook
- Partner verification
- Moderation

Sau khi hoàn thiện design mới bắt đầu coding.

---

# 48. IMPORTANT: DO NOT ASSUME MISSING API DETAILS

Nếu một API/provider chưa được user chốt:

- Không tự hard-code provider.
- Đưa ra options.
- So sánh chi phí/giới hạn.
- Kiểm tra documentation hiện tại khi cần.
- Sau khi user chọn thì cập nhật architecture/config.

---

# 49. SUCCESS CRITERIA

Một phiên bản demo hoàn chỉnh cần cho phép:

```text
User
 ↓
Register/Login
 ↓
Home
 ↓
Search/Explore
 ↓
View Hotel/Homestay/Villa
 ↓
View Restaurant/Place
 ↓
Map
 ↓
Weather
 ↓
AI Planner
 ↓
Generate itinerary
 ↓
Edit itinerary
 ↓
Save Trip
 ↓
Book accommodation
 ↓
Payment/demo payment
 ↓
Booking confirmed
 ↓
Email notification
 ↓
Complete trip
 ↓
Review
 ↓
Share Community Trip
 ↓
Other user
 ↓
Like/Comment/Rate
 ↓
Use This Trip
 ↓
Customize
 ↓
AI re-optimize
```

Đồng thời:

```text
Partner
 ↓
Register
 ↓
Claim existing Google Place
 ↓
Verification
 ↓
Admin Approval
 ↓
Manage accommodation
 ↓
Manage rooms
 ↓
Manage inventory
 ↓
Manage prices
 ↓
Receive bookings
```

Admin:

```text
Admin
 ↓
Manage users
 ↓
Verify partners
 ↓
Moderate content
 ↓
Manage claims
 ↓
Monitor bookings/payments
 ↓
Audit
```

---

# 50. FINAL RULE

**PROJECT_CONTEXT.md là tài liệu định hướng, không phải code specification tuyệt đối.**

Nếu trong quá trình implementation phát hiện một thiết kế không phù hợp:

1. Dừng phần implementation liên quan.
2. Giải thích vấn đề.
3. Đề xuất phương án.
4. Chờ user quyết định nếu đó là architectural decision.
5. Sau khi thống nhất, cập nhật tài liệu.

Mục tiêu:

> **VivuGo = một hệ thống du lịch Việt Nam có AI + Discovery + Booking + Community, được thiết kế tốt cho demo đồ án nhưng có nền tảng để phát triển thành sản phẩm thực tế.**
