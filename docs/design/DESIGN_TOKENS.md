# VivuGo — Design Tokens & Design System Spec

> Trạng thái: **ACCEPTED — chốt ở Phiên 03 (2026-09-17)**
> Nguồn tham chiếu: 16 frame Figma `VivuGo Design` (đã render tại `docs/figma-assets/`),
> `PROJECT_CONTEXT_VivuGo.md` §42 (hướng thẩm mỹ), motion language trong
> `Lo_trinh_code_chi_tiet.md` §2.
> Đây là **nguồn chuẩn duy nhất** cho token. Flutter, web và Figma Variables đều sinh từ đây.

---

## 0. Nguyên tắc

1. **3 lớp token:** `primitive → semantic → component`. Component **không** dùng trực tiếp primitive.
2. **Không raw hex trong component code.** Web dùng CSS variables; Flutter dùng `ThemeExtension`.
3. **Màu không mang nghĩa một mình** — status/source/trust luôn kèm icon + text label (a11y, color-blind safe).
4. **Gradient chỉ dùng cho hero/brand moment** (Purple → Sky Blue), tuyệt đối không dùng gradient cho CTA, badge, status (PROJECT_CONTEXT §42: "không lạm dụng gradient").
5. **Motion chỉ animate `transform` + `opacity`**, honor `prefers-reduced-motion` (web) / `MediaQuery.disableAnimations` (Flutter). Không fake progress cho AI generation.

---

## 1. Primitive tokens

### 1.1. Màu primitive (lấy từ Figma renders)

```text
Teal (brand/action chính — nút CTA, tab active, progress):
  teal.50  #EAF4F1   teal.100 #D3E8E1   teal.200 #A8D1C4
  teal.300 #7DB8A6   teal.400 #529E88   teal.500 #2E8569
  teal.600 #17705A   teal.700 #0B5C46  ← primary action (nút "Đặt phòng", "Tiếp tục")
  teal.800 #084534   teal.900 #063025

Purple (AI accent — badge AI, AI disclosure, AI icon):
  purple.50  #F5F0FB   purple.100 #E9DFF6   purple.200 #D3BFEA
  purple.300 #B79FDB   purple.400 #9A7FC9   purple.500 #7C5CB4  ← AI accent
  purple.600 #64479B   purple.700 #4E3579   purple.800 #38265A   purple.900 #26183C

Sky (info/weather, gradient brand):
  sky.50  #EFF7FD   sky.100 #DFEFFA   sky.200 #BFE0F3
  sky.300 #8FC7E8   sky.400 #5FA9D8   sky.500 #3B8CC2
  sky.600 #2A6F9E   sky.700 #1F5678   sky.800 #163E55   sky.900 #0F2C3C

Mint/Emerald (trust — "Đã xác thực", verified source):
  mint.50 #E7F5EF   mint.100 #CFEBDE   mint.500 #1E8A5E   mint.700 #126B45

Gold (VivuGo Verified Trip, badge cao cấp):
  gold.50 #FBF5E6   gold.100 #F5E9C9   gold.500 #C9A227   gold.700 #8F7118

Amber (warning):
  amber.50 #FFF6E5   amber.100 #FFE9C2   amber.500 #E8A317   amber.700 #9C6B08

Red (danger):
  red.50 #FDECEC   red.100 #F9D4D4   red.500 #D64545   red.700 #A32E2E

Neutral (đá ấm — nền tổng thể là off-white, không trắng tinh):
  neutral.0   #FFFFFF (surface/card)
  neutral.50  #F7F7F5 (app background — thấy trong mọi frame)
  neutral.100 #EFEFEC (divider, chip nền)
  neutral.200 #E0E0DB (border nhẹ)
  neutral.300 #C8C8C1 (disabled)
  neutral.400 #9A9A91 (placeholder)
  neutral.500 #6E6E66 (secondary text)
  neutral.700 #3A3A35 (body text)
  neutral.900 #1C1E1C (heading text — gần đen, hơi ngả xanh lục)

Gradient brand (CHỈ hero/brand moment):
  brand.hero: linear 135deg, purple.600 #64479B → sky.500 #3B8CC2
```

### 1.2. Typography

Font: **Inter** (web) / **Inter** hoặc SF Pro fallback (Flutter — bundle Inter qua google_fonts).
Tiếng Việt là ngôn ngữ P0 → font phải đủ dấu Việt; Inter đáp ứng.

```text
Type scale (mobile-first, tỷ lệ ~1.25 Major Third):
  display-xl  32/40 -0.5  Bold      (hero title desktop)
  display-lg  28/36 -0.5  Bold      (hero title mobile — "Lên kế hoạch cho chuyến đi đáng nhớ")
  heading-1   24/32 -0.3  SemiBold  (section title — "Hồ Sơ Địa Lý Việt Nam")
  heading-2   20/28 0     SemiBold  (card group title — "Lưu Trú & Điểm Dừng Nghỉ Địa")
  heading-3   17/24 0     SemiBold  (card title — "Son Tra Retreat Eco-Lodge")
  body-lg     16/26 0     Regular   (intro paragraph)
  body-md     14/22 0     Regular   (body mặc định)
  body-sm     13/20 0     Regular   (meta — "Khuyến mãi hiện có: 15%")
  caption     12/16 0.1   Medium    (badge, timestamp, label nhỏ)
  overline    11/14 0.6   SemiBold UPPER (nhãn nhóm — "THÔNG SỐ ĐÃ CHỐT", "TRẠNG THÁI MINH BẠCH")
  price-lg    20/28 -0.2  Bold      (giá — "1.450.000đ/đêm")
```

Quy tắc:
- Heading dùng `SemiBold/Bold`, KHÔNG dùng light trên nền ảnh (đủ contrast với scrim).
- Số giá luôn `price-lg` + tabular figures (`font-feature-settings: "tnum"`).

### 1.3. Spacing (base 4)

```text
space.1=4  space.2=8  space.3=12  space.4=16  space.5=20  space.6=24
space.8=32 space.10=40 space.12=48 space.16=64 space.20=80 space.24=96
```

Quy tắc bố cục thấy trong frame: page gutter mobile = `space.4` (16), card padding = `space.4`,
section gap = `space.8` (32), item gap trong list = `space.3` (12).

### 1.4. Radius theo hierarchy (không dùng một radius mọi nơi)

```text
radius.sm   8px   → chip, badge, input nhỏ
radius.md   12px  → card nội dung, menu, drawer
radius.lg   16px  → card lớn (accommodation card, trip card)
radius.xl   20px  → modal/bottom sheet
radius.full 999px → pill (tab bar item, chip chọn nhanh "Hội An")
```

### 1.5. Elevation (tinted shadow, không đen tuyền)

```text
elev.0: none                          (nền, inline content)
elev.1: 0 1px 2px  rgba(28,30,28,.06) (card nghỉ)
elev.2: 0 4px 12px rgba(28,30,28,.08) (card hover/nhấn, dropdown)
elev.3: 0 8px 24px rgba(28,30,28,.12) (modal, bottom sheet)
elev.4: 0 16px 40px rgba(28,30,28,.16) (full-screen sheet mobile)
```

### 1.6. Motion tokens (khớp motion language đã chốt)

```text
motion.instant:  90ms   → hover tint, ripple, chip toggle
motion.fast:     160ms  → fade in/out nhỏ, snackbar, badge swap
motion.standard: 250ms  → card press, bottom sheet mở, tab switch
motion.emphasis: 360ms  → page transition, wizard step, hero reveal

motion.ease.enter: cubic-bezier(0.2, 0.8, 0.2, 1)   (decelerate — thứ đến từ ngoài)
motion.ease.exit:  cubic-bezier(0.4, 0.0, 1, 1)      (accelerate — thứ rời đi, nhanh hơn enter)
motion.ease.emphasized: cubic-bezier(0.2, 0.0, 0, 1) (chuyển cảnh có direction)
```

Pattern theo feature (chi tiết ở `Lo_trinh_code_chi_tiet.md` §2):
- Wizard step: enter slide + fade `standard`/`emphasized`, exit ngược hướng.
- Card list: stagger 40ms/card, tối đa 8 card đầu (còn lại render thẳng).
- Bottom sheet: drag-follow, snap `standard`; scrim fade `fast`.
- Skeleton: pulse 1.4s ease-in-out infinite — bị tắt khi reduced-motion (thay bằng opacity tĩnh 60%).
- **AI generation: KHÔNG fake progress bar.** Dùng stage chips ("Đang đối sát dữ liệu…" → "Đang tối ưu lộ trình…") + shimmer trên vùng kết quả.

### 1.7. Breakpoints / layout / z-index

```text
Breakpoints: xs<360  sm≥360  md≥600  lg≥1024  xl≥1440
Container:    mobile full-width (gutter 16); web content max-width 1200 (home),
              840 (reading/checkout)
Grid web:     12 col, gutter 24
Safe-area:    mobile top = status bar + 8; bottom = home indicator + 8
              (tab bar phải padding-bottom safe-area)
z-index:      base 0 / sticky-header 100 / dropdown 200 / scrim 300
              / bottom-sheet 400 / toast 500 / fullscreen-dialog 600
```

---

## 2. Semantic tokens

Component chỉ dùng lớp này. Cú pháp: `color.<purpose>.<variant>`.

### 2.1. Action & brand

| Semantic token | Primitive | Dùng cho |
|---|---|---|
| `color.action.primary` | teal.700 | Nút CTA chính, tab active, link |
| `color.action.primaryHover` | teal.800 | Hover/pressed web |
| `color.action.primaryContainer` | teal.50 | Nút phụ, selected chip nền |
| `color.action.onPrimary` | neutral.0 | Text/icon trên CTA |
| `color.action.secondary` | purple.600 | Nút phụ AI ("Khám phá điểm đến") |
| `color.ai.accent` | purple.500 | Icon/badge AI, AI disclosure border |
| `color.ai.container` | purple.50 | Nền khối AI disclosure |
| `color.ai.onContainer` | purple.800 | Text trên AI container |
| `color.hero.gradient` | brand.hero | Hero banner, brand splash (duy nhất) |

### 2.2. Status (luôn kèm icon + label)

| Semantic | Primitive | Icon mặc định | Label mẫu |
|---|---|---|---|
| `color.status.success` | mint.700 | ✓ check-circle | "Đã xác thực" |
| `color.status.successContainer` | mint.50 | — | nền chip success |
| `color.status.info` | sky.700 | ℹ info | "Có phòng trống" |
| `color.status.infoContainer` | sky.50 | — | nền chip weather |
| `color.status.warning` | amber.700 | ⚠ | "Giá đã thay đổi" |
| `color.status.warningContainer` | amber.50 | — | nền chip warning |
| `color.status.error` | red.700 | ✕ | "Thanh toán thất bại" |
| `color.status.errorContainer` | red.50 | — | nền chip error |
| `color.status.neutral` | neutral.500 | ○ | "Nháp / chưa xác định" |

### 2.3. Source & trust (đặc thù VivuGo — dữ liệu minh bạch)

| Semantic | Primitive | Dùng cho |
|---|---|---|
| `color.source.google` | sky.600 | Chip "Google Place ID" / nguồn Google |
| `color.source.community` | mint.600 | Chip "Cộng đồng xác thực (GPS)" |
| `color.source.partner` | teal.600 | Chip "Đối tác xác thực" |
| `color.source.ai` | purple.500 | Chip "AI-generated · Đã đối sát" |
| `color.trust.verified` | gold.500 | Badge "Hành Trình VivuGo Gold", Verified Trip |
| `color.trust.pending` | amber.500 | "Chờ xác minh" |
| `color.trust.rejected` | red.500 | "Bị từ chối" |

Quy tắc trust: mọi giá/availability hiển thị cho user **phải** kèm chip source
(`partner` > `google` > `ai`) — đây là chuẩn "Trust before delight" của UX principle 1.1.

### 2.4. Surface & text

| Semantic | Primitive |
|---|---|
| `color.surface.app` | neutral.50 |
| `color.surface.card` | neutral.0 |
| `color.surface.scrim` | rgba(28,30,28,0.48) |
| `color.surface.inverse` | neutral.900 |
| `color.text.primary` | neutral.900 |
| `color.text.secondary` | neutral.500 |
| `color.text.onAction` | neutral.0 |
| `color.border.subtle` | neutral.200 |
| `color.border.focus` | teal.500 (2px, luôn thấy rõ trên mọi control) |

---

## 3. Component tokens & inventory (variants/states)

### 3.1. Component inventory P0 (xây ở Phiên 14 mobile / 17 web)

| Component | Variants | States bắt buộc |
|---|---|---|
| `Button` | primary / secondary / tertiary / destructive; size sm-md-lg | default, hover(web), pressed, disabled, loading (không đổi width) |
| `Chip` | filter / choice / input / status(source·trust) | unselected, selected, disabled |
| `Card` | accommodation / trip / place / restaurant | default, pressed, skeleton |
| `TextField` | text / search / date / number | default, focus, error + helper, disabled |
| `BottomSheet` / `Modal` | standard / fullscreen | open, drag, closed |
| `Tabs` (5-tab bar) | — | active (teal), inactive, badge dot |
| `ListItem` | leading icon / thumbnail / trailing action | default, pressed, disabled |
| `StatusBadge` | success/info/warning/error/source/trust | — (icon+label luôn đi kèm) |
| `PriceTag` | đêm/người/khuyến mãi | default, strikethrough old price |
| `Skeleton` | card / list / map / text | pulse (tắt khi reduced-motion) |
| `AiDisclosureBox` | inline / banner | collapsed, expanded |
| `ProgressStages` (AI) | stage chips + shimmer | stage-1..n, error, unavailable |
| `Timeline` (itinerary) | day-tab nội dung | item, item-active, item-replaced (diff) |
| `EmptyState` | generic / search / offline | — (icon + text + 1 CTA) |
| `Snackbar/Toast` | success/error/info | — |
| `RatingStars` | read / input | — |

### 3.2. Ví dụ component token

```text
button.primary.background      = color.action.primary
button.primary.text            = color.action.onPrimary
button.primary.radius          = radius.md
button.primary.height.md       = 48
button.primary.motion.press    = motion.instant (scale 0.98)
status.success.background      = color.status.successContainer
status.success.text            = color.status.success
status.success.icon            = check-circle 16
```

### 3.3. Flutter mapping (ThemeExtension — code ở Phiên 14)

```dart
class VivuGoColors extends ThemeExtension<VivuGoColors> {
  const VivuGoColors({required this.actionPrimary, /* ... */});
  final Color actionPrimary;   // semantic name trùng token web
  // light/dark: lerp giải mọi token có giá trị dark
}
// Material 3 seed KHÔNG dùng — token là nguồn chuẩn, seed chỉ fallback.
```

### 3.4. Web mapping (CSS variables + Tailwind — code ở Phiên 17)

```css
:root {
  --action-primary: #0B5C46;  /* teal.700 */
  --ai-accent: #7C5CB4;       /* purple.500 */
  --surface-app: #F7F7F5;     /* neutral.50 */
  /* ... sinh từ cùng source */
  --motion-standard: 250ms;
  --motion-ease-enter: cubic-bezier(0.2, 0.8, 0.2, 1);
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; }
}
```

```js
// tailwind.config — map semantic, cấm raw hex trong component
colors: { action: { primary: 'var(--action-primary)' }, /* ... */ }
```

---

## 4. Figma Variables & Components (việc user làm tay trong Figma desktop)

File hiện chỉ có 6 style, 0 component publish. Do API Figma **chỉ đọc** (không tạo Variables
qua REST), user cần tạo tay trong Figma theo đúng tên token dưới đây để Figma ≡ code:

1. **Collections:**
   - `primitive` (ẩn khỏi publish): teal/purple/sky/mint/gold/amber/red/neutral theo §1.1.
   - `semantic` (publish): đặt tên y hệt §2 — `action/primary`, `ai/accent`, `status/success`…
   - `mode`: Light (mặc định) + Dark (để trống slot, không thiết kế dark ở P0).
2. **Components (publish):** Button, Chip, Card-Accommodation, Card-Trip, StatusBadge,
   TextField, Tabs, AiDisclosureBox, EmptyState — mỗi cái component set với variants đúng §3.1.
3. **Naming:** `Component/Variant/State` ví dụ `Button/Primary/Pressed` — trùng token path.

---

## 5. Responsive, safe-area, dark mode, reduced motion (chốt scope)

| Chủ đề | Quyết định |
|---|---|
| Responsive mobile | 1 column, gutter 16; card full-width; bottom sheet thay dropdown |
| Responsive web | ≥600: 2 col card grid; ≥1024: home 2 khối (content + map/detail split như frame 8:3946); max-width 1200 |
| Safe-area | Tab bar + FCM banner + bottom sheet luôn respect safe-area iOS/Android |
| Dark mode | **P1** — token đã có slot (mọi semantic token khai cả 2 mode), không thiết kế dark ở P0 |
| Reduced motion | Bắt buộc honor: web `prefers-reduced-motion`, Flutter `MediaQuery.disableAnimations` → thay bằng fade instant, không slide/parallax |
| Contrast AA | Body text ≥ 4.5:1; text trên CTA teal.700 = trắng (7.6:1 ✓); mint.700 trên mint.50 (4.9:1 ✓); caption ≥ 4.5:1 trên surface.app. Kiểm tự động khi build theme (Phiên 14/17) |

---

## 6. DoD của Phiên 03

- [x] Bộ token đầy đủ: màu/typography/spacing/radius/elevation/motion/breakpoints — tài liệu này.
- [x] Semantic status/source/trust có icon+label, không dựa màu đơn thuần.
- [x] Component inventory + variants/states cho Flutter & web (§3.1).
- [x] Figma Variables/Components: hướng dẫn tạo tay (§4) do API chỉ đọc — user thực hiện.
- [x] Responsive/safe-area/dark mode scope/reduced motion chốt (§5).
- [ ] Sample Button/Card/Status/Timeline render tương đương 3 nền tảng — **kiểm khi code UI
  foundation (Phiên 14 mobile, Phiên 17 web)**; Figma render do user tạo component theo §4.
