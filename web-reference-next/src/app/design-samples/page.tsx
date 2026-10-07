import Button from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { Timeline, type TimelineItem } from '@/components/ui/timeline';

/**
 * Phase 03 — Design Token Sample Components
 * Showcase page for visual QA across web/admin.
 * Route: /design-samples (development only, not linked in nav)
 */
export default function DesignSamplesPage() {
  const timelineItems: TimelineItem[] = [
    {
      id: 'd1-morning',
      title: 'Sân bay → Khách sạn',
      description: 'Di chuyển bằng taxi ~30 phút. Nhận phòng sau 14:00.',
      meta: 'Ngày 1 · Sáng',
      state: 'default',
    },
    {
      id: 'd1-afternoon',
      title: 'Khám phá phố cổ',
      description: 'Đi bộ quanh hồ Hoàn Kiếm, ăn phở Bát Đàn.',
      meta: 'Ngày 1 · Chiều',
      state: 'active',
    },
    {
      id: 'd1-evening',
      title: 'Ăn tối & cà phê',
      description: 'Nhà hàng Gia Ngư → Cà phê Giảng (cà phê trứng).',
      meta: 'Ngày 1 · Tối',
      state: 'default',
    },
    {
      id: 'd2-morning',
      title: 'Văn Miếu – Quốc Tử Giám',
      description: 'Mở cửa 08:00–17:00. Vé 30.000₫.',
      meta: 'Ngày 2 · Sáng',
      state: 'default',
    },
    {
      id: 'd2-replaced',
      title: 'Bảo tàng Dân tộc học (thay thế)',
      description: 'AI đề xuất thay Làng gốm vì trời mưa.',
      meta: 'Ngày 2 · Chiều',
      state: 'replaced',
    },
  ];

  return (
    <main className="min-h-screen bg-vivugo-neutral-50 text-vivugo-neutral-900 font-sans">
      <div className="max-w-[840px] mx-auto px-4 py-12 space-y-16">
        {/* Header */}
        <header className="space-y-2">
          <h1 className="text-[32px] leading-[40px] font-bold text-vivugo-neutral-900">
            VivuGo Design Samples
          </h1>
          <p className="text-sm text-vivugo-neutral-500">
            Phase 03 — Semantic token verification · AA contrast · Component parity
          </p>
        </header>

        {/* ── BUTTONS ── */}
        <section className="space-y-6">
          <h2 className="text-xl font-semibold text-vivugo-neutral-900 border-b border-vivugo-neutral-200 pb-2">
            Button
          </h2>

          <div className="space-y-3">
            <h3 className="text-sm font-medium text-vivugo-neutral-500">Variants</h3>
            <div className="flex flex-wrap gap-4 items-center">
              <Button variant="primary">Đặt phòng</Button>
              <Button variant="secondary">Xem chi tiết</Button>
              <Button variant="ghost">Bỏ qua</Button>
              <Button variant="ai">Gợi ý AI</Button>
              <Button variant="danger">Xóa</Button>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-medium text-vivugo-neutral-500">Sizes</h3>
            <div className="flex flex-wrap gap-4 items-end">
              <Button size="sm">Nhỏ</Button>
              <Button size="md">Vừa</Button>
              <Button size="lg">Lớn</Button>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-medium text-vivugo-neutral-500">States</h3>
            <div className="flex flex-wrap gap-4 items-center">
              <Button disabled>Disabled</Button>
              <Button isLoading>Đang xử lý…</Button>
              <Button iconOnly aria-label="Tìm kiếm">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M11 11L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </Button>
            </div>
          </div>
        </section>

        {/* ── CARDS ── */}
        <section className="space-y-6">
          <h2 className="text-xl font-semibold text-vivugo-neutral-900 border-b border-vivugo-neutral-200 pb-2">
            Card
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Hành trình Đà Lạt 3N2Đ</CardTitle>
                  <CardDescription>Cộng đồng xác thực · 12 lượt dùng</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-vivugo-neutral-700 leading-relaxed">
                  Khám phá thác Datanla, đồi chè Cầu Đất và chợ đêm Đà Lạt. Phù hợp nhóm bạn hoặc cặp đôi.
                </p>
              </CardContent>
              <CardFooter>
                <StatusBadge tone="success">Đã xác thực</StatusBadge>
                <span className="ml-auto text-lg font-bold tabular-nums text-vivugo-neutral-900">
                  1.250.000₫
                </span>
              </CardFooter>
            </Card>

            <Card interactive>
              <CardHeader>
                <div>
                  <CardTitle>Homestay Mây Tía</CardTitle>
                  <CardDescription>Sapa, Lào Cai</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2 mb-3">
                  <StatusBadge tone="info">Còn phòng</StatusBadge>
                  <StatusBadge tone="source">Đối tác</StatusBadge>
                </div>
                <p className="text-sm text-vivugo-neutral-700">
                  Phòng view thung lũng, bao gồm ăn sáng. Nhận phòng từ 14:00.
                </p>
              </CardContent>
              <CardFooter>
                <Button size="sm">Xem phòng</Button>
              </CardFooter>
            </Card>
          </div>
        </section>

        {/* ── STATUS BADGES ── */}
        <section className="space-y-6">
          <h2 className="text-xl font-semibold text-vivugo-neutral-900 border-b border-vivugo-neutral-200 pb-2">
            StatusBadge
          </h2>

          <div className="space-y-4">
            <h3 className="text-sm font-medium text-vivugo-neutral-500">Tones (icon + label always paired)</h3>
            <div className="flex flex-wrap gap-3">
              <StatusBadge tone="success">Đã xác thực</StatusBadge>
              <StatusBadge tone="info">Có phòng trống</StatusBadge>
              <StatusBadge tone="warning">Giá đã thay đổi</StatusBadge>
              <StatusBadge tone="error">Thanh toán thất bại</StatusBadge>
              <StatusBadge tone="neutral">Nháp</StatusBadge>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-medium text-vivugo-neutral-500">Source & Trust chips</h3>
            <div className="flex flex-wrap gap-3">
              <StatusBadge tone="source">Đối tác xác thực</StatusBadge>
              <StatusBadge tone="source">Google Place ID</StatusBadge>
              <StatusBadge tone="trust">VivuGo Gold</StatusBadge>
            </div>
          </div>
        </section>

        {/* ── TIMELINE ── */}
        <section className="space-y-6">
          <h2 className="text-xl font-semibold text-vivugo-neutral-900 border-b border-vivugo-neutral-200 pb-2">
            Timeline (Itinerary)
          </h2>

          <Timeline items={timelineItems} />
        </section>

        {/* ── CONTRAST REFERENCE ── */}
        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-vivugo-neutral-900 border-b border-vivugo-neutral-200 pb-2">
            AA Contrast Reference
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            <div className="bg-vivugo-teal-700 text-white p-3 rounded-lg font-medium text-center">
              teal.700 + white<br />7.6:1 ✓
            </div>
            <div className="bg-vivugo-purple-500 text-white p-3 rounded-lg font-medium text-center">
              purple.500 + white<br />4.6:1 ✓
            </div>
            <div className="bg-vivugo-mint-50 text-vivugo-mint-700 p-3 rounded-lg font-medium text-center border border-vivugo-neutral-200">
              mint.700 on mint.50<br />4.9:1 ✓
            </div>
            <div className="bg-vivugo-neutral-50 text-vivugo-neutral-700 p-3 rounded-lg font-medium text-center border border-vivugo-neutral-200">
              neutral.700 on .50<br />7.3:1 ✓
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
