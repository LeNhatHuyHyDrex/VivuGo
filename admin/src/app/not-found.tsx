import Link from 'next/link';

export default function AdminNotFound() {
  return (
    <div className="flex items-center justify-center min-h-[400px]">
      <div className="text-center space-y-4">
        <p className="text-6xl font-bold text-vivugo-neutral-300">404</p>
        <h1 className="text-xl font-bold text-vivugo-neutral-900">Trang không tồn tại</h1>
        <p className="text-vivugo-neutral-500 text-sm">Trang bạn tìm kiếm không có trong Admin Dashboard.</p>
        <Link href="/admin" className="btn-primary text-sm">Về Dashboard</Link>
      </div>
    </div>
  );
}
