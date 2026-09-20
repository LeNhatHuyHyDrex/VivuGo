import Link from 'next/link';

/**
 * VivuGo Web — 404 Not Found Page
 */
export default function NotFound() {
  return (
    <div className="min-h-screen bg-vivugo-neutral-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full text-center space-y-6">
        {/* 404 illustration */}
        <div className="space-y-2">
          <p className="text-8xl font-bold text-vivugo-teal-700">404</p>
          <div className="h-1 w-16 mx-auto rounded-full bg-vivugo-teal-700" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-vivugo-neutral-900">
            Trang không tồn tại
          </h1>
          <p className="text-vivugo-neutral-500">
            Trang bạn đang tìm kiếm đã bị di chuyển, xóa, hoặc chưa từng tồn tại.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <Link href="/" className="btn-primary">
            Về trang chủ
          </Link>
          <Link href="/explore" className="btn-secondary">
            Khám phá địa điểm
          </Link>
        </div>

        {/* Helpful links */}
        <nav className="pt-4 border-t border-vivugo-neutral-200" aria-label="Liên kết hữu ích">
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
            <li>
              <Link href="/explore" className="text-vivugo-teal-700 hover:underline">
                Khám phá
              </Link>
            </li>
            <li>
              <Link href="/ai-planner" className="text-vivugo-purple-500 hover:underline">
                Lập kế hoạch AI
              </Link>
            </li>
            <li>
              <Link href="/trips" className="text-vivugo-teal-700 hover:underline">
                Chuyến đi của tôi
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  );
}
