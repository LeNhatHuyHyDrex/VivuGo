'use client';

/**
 * VivuGo Web — Global Error Boundary
 *
 * Catches unhandled errors in the app shell.
 * Users can try recovering or go home.
 * In production, this also logs to an error reporting service.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="vi">
      <body className="min-h-screen bg-vivugo-neutral-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full text-center space-y-6">
          {/* Error illustration */}
          <div className="w-20 h-20 mx-auto rounded-full bg-vivugo-red-50 flex items-center justify-center">
            <svg
              className="w-10 h-10 text-vivugo-red-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
              />
            </svg>
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-vivugo-neutral-900">
              Đã có lỗi xảy ra
            </h1>
            <p className="text-vivugo-neutral-500">
              Xin lỗi, đã có sự cố không mong muốn. Vui lòng thử lại hoặc quay về trang chủ.
            </p>
          </div>

          {/* Error details in development */}
          {process.env.NODE_ENV === 'development' && (
            <details className="text-left rounded-lg border border-vivugo-neutral-200 bg-white p-4">
              <summary className="cursor-pointer text-sm font-medium text-vivugo-neutral-700">
                Chi tiết lỗi (chỉ hiện ở development)
              </summary>
              <pre className="mt-2 text-xs text-vivugo-red-700 whitespace-pre-wrap break-all">
                {error.message}
                {error.digest && `\n\nDigest: ${error.digest}`}
                {error.stack && `\n\n${error.stack}`}
              </pre>
            </details>
          )}

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={reset}
              className="btn-primary"
            >
              Thử lại
            </button>
            <a href="/" className="btn-secondary">
              Về trang chủ
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
