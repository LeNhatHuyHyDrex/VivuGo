'use client';

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex items-center justify-center min-h-[400px]">
      <div className="text-center space-y-4">
        <div className="w-16 h-16 mx-auto rounded-full bg-vivugo-red-50 flex items-center justify-center">
          <svg className="w-8 h-8 text-vivugo-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-vivugo-neutral-900">Lỗi hệ thống</h1>
        <p className="text-vivugo-neutral-500 text-sm">Đã có lỗi xảy ra trong Admin Dashboard.</p>
        <button onClick={reset} className="btn-primary text-sm">Thử lại</button>
      </div>
    </div>
  );
}
