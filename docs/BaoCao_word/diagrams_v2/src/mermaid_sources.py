# -*- coding: utf-8 -*-
"""Nguồn Mermaid của các sơ đồ trong báo cáo (font lớn, khổ dọc để in A4)."""

SOURCES = {}

SOURCES["06-erd-nguoi-dung-catalog"] = r'''erDiagram
  direction TB
  USERS ||--o| USER_PREFERENCES : "có"
  USERS ||--o{ FAVORITES : "lưu"
  USERS ||--o{ USER_INTERACTIONS : "phát sinh"
  USERS ||--o{ REVIEWS : "viết"
  USERS ||--o{ NOTIFICATIONS : "nhận"
  PLACES ||--o{ REVIEWS : "được đánh giá"
  RESTAURANTS ||--o{ REVIEWS : "được đánh giá"
  USERS {
    String id PK
    String firebase_uid
    String email
    String display_name
    Enum primary_role
    Enum status
  }
  USER_PREFERENCES {
    String user_id PK,FK
    StringArr travel_styles
    String budget_level
    StringArr dietary
  }
  FAVORITES {
    String user_id PK,FK
    String entity_type PK
    String entity_id PK
  }
  USER_INTERACTIONS {
    String id PK
    String user_id FK
    String entity_type
    String entity_id
    String event
    String surface
    String model_version
  }
  PLACES {
    String id PK
    String name
    String slug
    String city
    String category
    Decimal rating_avg
  }
  RESTAURANTS {
    String id PK
    String partner_id FK
    String name
    String city
    Json reservation_settings
  }
  REVIEWS {
    String id PK
    String user_id FK
    String place_id FK
    String restaurant_id FK
    String accommodation_id FK
    Int rating
    Enum status
  }
  NOTIFICATIONS {
    String id PK
    String user_id FK
    String type
    Enum channel
    Enum status
  }
'''

SOURCES["07-erd-dat-cho-chuyen-di"] = r'''erDiagram
  direction TB
  ACCOMMODATIONS ||--o{ ROOM_TYPES : "gồm"
  ROOM_TYPES ||--o{ ROOM_INVENTORY : "tồn kho theo ngày"
  ROOM_TYPES ||--o{ INVENTORY_HOLDS : "được giữ"
  ACCOMMODATIONS ||--o{ BOOKINGS : "nhận"
  BOOKINGS ||--o{ INVENTORY_HOLDS : "giữ chỗ"
  BOOKINGS ||--o{ PAYMENTS : "thanh toán"
  RESTAURANTS ||--o{ TABLE_RESERVATIONS : "nhận"
  TRIPS ||--o{ TRIP_DAYS : "gồm"
  TRIP_DAYS ||--o{ TRIP_ITEMS : "gồm"
  ACCOMMODATIONS {
    String id PK
    String partner_id FK
    String name
    Enum bookability
    Enum status
  }
  ROOM_TYPES {
    String id PK
    String accommodation_id FK
    String name
    BigInt base_price_minor
    Int total_units
  }
  ROOM_INVENTORY {
    String id PK
    String room_type_id FK
    Date stay_date
    Int booked_units
    Int held_units
  }
  INVENTORY_HOLDS {
    String id PK
    String booking_id FK
    String room_type_id FK
    Int units
    DateTime expires_at
  }
  BOOKINGS {
    String id PK
    String user_id FK
    String accommodation_id FK
    String booking_code
    Enum status
    BigInt total_minor
    DateTime expires_at
  }
  PAYMENTS {
    String id PK
    String booking_id FK
    Enum provider
    Enum status
    BigInt amount_minor
    String provider_order_code
  }
  RESTAURANTS {
    String id PK
    String name
  }
  TABLE_RESERVATIONS {
    String id PK
    String restaurant_id FK
    String user_id FK
    Date reserve_date
    String slot_time
    Int party_size
    String status
  }
  TRIPS {
    String id PK
    String owner_id FK
    String title
    Enum status
    Enum visibility
  }
  TRIP_DAYS {
    String id PK
    String trip_id FK
    Int day_index
  }
  TRIP_ITEMS {
    String id PK
    String trip_day_id FK
    String place_id FK
    String restaurant_id FK
    Enum kind
    Int order_index
  }
'''

SOURCES["08-class-dat-cho"] = r'''classDiagram
  direction TB
  class BookingController {
    +create()
    +availability()
    +cancel()
  }
  class BookingService {
    +create(input, key)
    +availability()
    +markPaid()
    +confirm()
    +requestCancel()
    +expirePending()
  }
  class PaymentController {
    +create()
    +sync()
  }
  class PaymentService {
    +create(input, key)
    +syncByBooking()
    +reconcile()
  }
  class RestaurantService {
    +reserve()
    +availability()
    +cancelMine()
    +decideReservation()
  }
  class NotificationService {
    +notify()
    +list()
    +registerPushToken()
  }
  class PrismaService {
    +transaction()
  }
  BookingController --> BookingService
  PaymentController --> PaymentService
  PaymentService --> BookingService : markPaid()
  BookingService --> NotificationService : notify()
  RestaurantService --> NotificationService : notify()
  BookingService --> PrismaService
  PaymentService --> PrismaService
  RestaurantService --> PrismaService
'''

SOURCES["09-class-ai"] = r'''classDiagram
  direction TB
  class AiController {
    +generate()
    +chat()
    +tool()
  }
  class PlannerService {
    +generate(request, userId)
    -proposeWithLlm()
  }
  class ChatService {
    +chat(message, history)
  }
  class AiToolService {
    +execute(tool, args)
  }
  class AiControlService {
    +callFeature(key, input)
    +isFeatureEnabled()
  }
  class PersonalizationController {
    +recommendations()
    +modelCard()
  }
  class PersonalizationService {
    +scoreItems(userId, items, ctx)
    +personalized()
  }
  class PersonalizationProfileService {
    +get(userId)
  }
  class RankerService {
    +model
    +neighbours
    +score(history, styles, item)
  }
  class InteractionService {
    +recordFromClient()
    +record()
  }
  AiController --> PlannerService
  AiController --> ChatService
  PlannerService --> AiToolService : catalog.search, weather.get
  PlannerService --> AiControlService : gọi LLM
  PlannerService --> PersonalizationService : xếp hạng ứng viên
  ChatService --> AiToolService
  ChatService --> AiControlService
  PersonalizationController --> PersonalizationService
  PersonalizationService --> PersonalizationProfileService
  PersonalizationService --> RankerService
  InteractionService ..> PersonalizationProfileService : dữ liệu hồ sơ
'''

SOURCES["10-activity-dat-phong"] = r'''flowchart TD
  A([Bắt đầu]) --> B["Du khách chọn chỗ ở,<br/>ngày nhận/trả, loại phòng"]
  B --> C["Hệ thống kiểm tra phòng trống<br/>và báo giá"]
  C --> D{"Đã đăng nhập?"}
  D -- Chưa --> E["Đăng nhập Firebase"] --> F
  D -- Rồi --> F["POST /v1/bookings<br/>kiểm tra lại trong transaction"]
  F --> G["Tạo đơn PENDING_PAYMENT<br/>giữ tồn kho 15 phút"]
  G --> H["POST /v1/payments<br/>tạo liên kết PayOS"]
  H --> I["Du khách thanh toán<br/>trên trang PayOS"]
  I --> J{"Thanh toán trong<br/>thời hạn giữ?"}
  J -- Hết hạn --> K["expirePending: đơn EXPIRED,<br/>trả lại tồn kho"]
  J -- Đã trả tiền --> L["POST /v1/payments/sync<br/>đọc trạng thái từ PayOS"]
  L --> M["payment SUCCESS,<br/>markPaid: đơn PAID"]
  M --> N["Gửi thông báo đẩy FCM"]
  N --> O["confirm: đơn CONFIRMED;<br/>đối tác xem đơn của cơ sở"]
  K --> Z([Kết thúc])
  O --> Z
  classDef user fill:#E3F2FD,stroke:#1565C0,color:#0D2A4A
  classDef sys fill:#E8F5E9,stroke:#2E7D32,color:#123A16
  classDef ext fill:#FFF3E0,stroke:#EF6C00,color:#4A2600
  class B,E user
  class I ext
  class C,F,G,H,K,L,M,N,O sys
'''

SOURCES["11-activity-ai-planner"] = r'''flowchart TD
  A(["Du khách nhập điểm đến, ngày,<br/>số khách, ngân sách, sở thích"]) --> B["validateRequest:<br/>kiểm tra dữ liệu đầu vào"]
  B --> C["catalog.search song song:<br/>PLACE, RESTAURANT, ACCOMMODATION"]
  C --> D["Khử trùng lặp, ưu tiên<br/>dữ liệu do VivuGo sở hữu"]
  D --> E["PersonalizationService.scoreItems:<br/>xác suất LR × hệ số ngữ cảnh"]
  E --> F["weather.get: dự báo<br/>từng ngày của chuyến đi"]
  F --> G{"Có nhà cung cấp LLM<br/>và tính năng đang bật?"}
  G -- Có --> H["Gửi ứng viên đã mã hóa<br/>S1.., P1.., R1.. cho LLM"]
  H --> I{"LLM trả JSON<br/>hợp lệ?"}
  I -- Có --> J["Chỉ nhận mã có trong danh sách,<br/>bỏ mã không hợp lệ"]
  I -- "Không / lỗi / quá hạn" --> K["Dự phòng: xếp lịch tự động<br/>từ dữ liệu thật + cảnh báo"]
  G -- Không --> K
  J --> L["pickLodging, assignDays, scheduleDay:<br/>giờ mở cửa, quãng đường, ngày mưa"]
  K --> L
  L --> M["Tính chi phí; cảnh báo mưa, nắng nóng,<br/>đóng cửa, vượt ngân sách"]
  M --> N(["Trả bản nháp lịch trình;<br/>du khách chỉnh sửa và lưu"])
  classDef llm fill:#F3E5F5,stroke:#7B1FA2,color:#3A0A4A
  classDef ml fill:#FFF8E1,stroke:#F9A825,color:#4A3800
  class H,I,J llm
  class E ml
'''

SOURCES["12-sequence-goi-y"] = r'''sequenceDiagram
  autonumber
  actor U as Người dùng
  participant A as Web / App
  participant C as Personalization<br/>Controller
  participant K as CatalogService<br/>+ DB
  participant S as Personalization<br/>Service
  participant P as Profile<br/>Service
  participant R as Ranker<br/>Service
  U->>A: Mở trang chủ
  A->>C: GET /v1/recommendations
  C->>K: listAllPersisted(city, type)
  K-->>C: Ứng viên thật
  C->>S: scoreItems(userId, items, ctx)
  S->>P: get(userId)
  P-->>S: Lịch sử + sở thích
  loop Mỗi ứng viên
    S->>R: score(history, styles, item)
    R-->>S: vector 29 chiều, xác suất p
    S->>S: × hệ số ngữ cảnh, sinh lý do
  end
  S-->>C: Danh sách đã sắp xếp
  C-->>A: data + modelVersion
  A-->>U: Thẻ "Phù hợp NN%"
  A->>C: POST /v1/interactions
'''

SOURCES["13-sequence-thanh-toan"] = r'''sequenceDiagram
  autonumber
  actor U as Du khách
  participant A as Web / App
  participant B as Booking<br/>Service
  participant P as Payment<br/>Service
  participant O as PayOS
  participant N as Notification<br/>Service
  U->>A: Chọn phòng, bấm đặt
  A->>B: POST /v1/bookings
  B->>B: Transaction: kiểm tra lại,<br/>giữ phòng 15 phút
  B-->>A: PENDING_PAYMENT
  A->>P: POST /v1/payments
  P->>O: Tạo yêu cầu thanh toán
  O-->>P: checkoutUrl, qrCode
  P-->>A: checkoutUrl
  A->>O: Mở trang thanh toán
  O-->>A: Quay về ứng dụng
  A->>P: POST /v1/payments/sync
  P->>O: Đọc trạng thái đơn
  O-->>P: status = PAID
  P->>B: markPaid() → PAID
  B->>N: notify()
  N-->>U: Thông báo FCM
'''

SOURCES["14-state-booking"] = r'''stateDiagram-v2
  direction TB
  [*] --> PENDING_PAYMENT : create()
  PENDING_PAYMENT --> PAID : markPaid()
  PENDING_PAYMENT --> EXPIRED : expirePending()
  PENDING_PAYMENT --> CANCELLED : requestCancel()
  PAID --> CONFIRMED : confirm()
  PAID --> CANCELLED : requestCancel()
  CONFIRMED --> CANCEL_REQUESTED : requestCancel()
  CONFIRMED --> COMPLETED : complete()
  EXPIRED --> [*]
  CANCELLED --> [*]
  COMPLETED --> [*]
'''

SOURCES["15-state-dat-ban"] = r'''stateDiagram-v2
  direction TB
  [*] --> PENDING : reserve()
  PENDING --> CONFIRMED : Đối tác xác nhận
  PENDING --> DECLINED : Đối tác từ chối
  CONFIRMED --> DECLINED : Đối tác từ chối
  CONFIRMED --> COMPLETED : Khách đã đến
  CONFIRMED --> NO_SHOW : Khách không đến
  PENDING --> CANCELLED : Khách hủy trước giờ
  CONFIRMED --> CANCELLED : Khách hủy trước giờ
  DECLINED --> [*]
  COMPLETED --> [*]
  NO_SHOW --> [*]
  CANCELLED --> [*]
'''

SOURCES["18-pipeline-hoc-may"] = r'''flowchart TD
  A1["Pha A – địa điểm<br/>(google_maps)"] --> A2["Pha B – người đánh giá<br/>(google_maps_reviews)"]
  A2 --> A3["Pha C – lịch sử từng người<br/>(contributor_reviews)"]
  A3 --> B["Ẩn danh SHA-256<br/>items.csv, interactions.csv"]
  B --> C["features.py, dataset.py<br/>gán nhãn, 29 đặc trưng, chống rò rỉ"]
  C --> D["train.py – Logistic Regression<br/>so với Random, Popularity, ItemKNN, RF, HGB"]
  D --> E["evaluate.py – Tầng A, Tầng B,<br/>leave-items-out, bootstrap CI 95%"]
  E --> F["export.py – ranker-v1.json,<br/>item-neighbors-v1.json, parity-fixtures.json"]
  F --> G["Backend NestJS – FeatureBuilder, RankerService<br/>khớp Python ↔ TypeScript sai số ≤ 1e-6"]
  G --> H["Phục vụ: /v1/recommendations,<br/>AI Planner, sắp xếp for_you"]
  H --> I["user_interactions<br/>+ khảo sát sở thích (R2)"]
  I -. "huấn luyện lại" .-> C
  classDef d fill:#E3F2FD,stroke:#1565C0,color:#0D2A4A
  classDef m fill:#FFF8E1,stroke:#F9A825,color:#4A3800
  classDef s fill:#E8F5E9,stroke:#2E7D32,color:#123A16
  class A1,A2,A3,B d
  class C,D,E,F m
  class G,H,I s
'''

SOURCES["19-trien-khai"] = r'''flowchart TD
  subgraph CL["Người dùng"]
    W["Trình duyệt"]
    M["Điện thoại Android<br/>(APK Flutter)"]
  end
  subgraph VC["Vercel (HTTPS, CDN)"]
    V1["Website khách hàng<br/>vivugo.vercel.app"]
    V2["Cổng quản trị<br/>vivugo-admin.vercel.app"]
    V3["Cổng đối tác<br/>vivugo-partner.vercel.app"]
  end
  subgraph VPS["VPS Linux"]
    NX["Nginx reverse proxy<br/>HTTPS Let's Encrypt"]
    BE["Docker: NestJS API<br/>cổng nội bộ 3000"]
    BK["pg_dump hằng đêm<br/>(bản sao lưu độc lập)"]
  end
  DB[("Supabase PostgreSQL 17<br/>Singapore")]
  EXT["Dịch vụ ngoài: Firebase Auth/FCM,<br/>Cloudinary, PayOS, LLM,<br/>SerpApi, Open-Meteo"]
  W --> V1 & V2 & V3
  V1 & V2 & V3 -- "REST /v1" --> NX
  M -- "REST /v1" --> NX
  NX --> BE
  BE -- "Prisma / pooler" --> DB
  BK -. "sao lưu" .-> DB
  BE -- "HTTPS" --> EXT
'''

# Các sơ đồ dưới đây đã chuyển sang engine diagram.js (bố cục cố định, chữ lớn hơn).
for _k in ["06-erd-nguoi-dung-catalog", "07-erd-dat-cho-chuyen-di", "08-class-dat-cho", "09-class-ai",
           "10-activity-dat-phong", "11-activity-ai-planner", "18-pipeline-hoc-may", "19-trien-khai"]:
    SOURCES.pop(_k, None)

SOURCES["12-sequence-goi-y"] = """sequenceDiagram
  autonumber
  actor U as Người dùng
  participant A as Web / App
  participant C as API /v1
  participant S as Personalization
  participant R as Profile + Ranker
  U->>A: Mở trang chủ
  A->>C: GET /recommendations
  C->>C: Lấy ứng viên từ catalog
  C->>S: scoreItems(user, items)
  S->>R: Hồ sơ người dùng
  R-->>S: Lịch sử + sở thích
  loop Mỗi ứng viên
    S->>R: score(hồ sơ, địa điểm)
    R-->>S: 29 đặc trưng, xác suất p
    S->>S: × ngữ cảnh, lý do
  end
  S-->>C: Danh sách đã xếp hạng
  C-->>A: data + modelVersion
  A-->>U: Thẻ "Phù hợp NN%"
  A->>C: POST /interactions
"""

SOURCES["13-sequence-thanh-toan"] = """sequenceDiagram
  autonumber
  actor U as Du khách
  participant A as Web / App
  participant B as Booking
  participant P as Payment
  participant O as PayOS
  U->>A: Chọn phòng, đặt
  A->>B: POST /bookings
  B->>B: Giữ phòng 15 phút
  B-->>A: PENDING_PAYMENT
  A->>P: POST /payments
  P->>O: Tạo yêu cầu
  O-->>P: checkoutUrl, QR
  P-->>A: checkoutUrl
  U->>O: Thanh toán
  O-->>A: Quay về ứng dụng
  A->>P: POST /payments/sync
  P->>O: Đọc trạng thái
  O-->>P: PAID
  P->>B: markPaid()
  B-->>U: Thông báo FCM
"""
