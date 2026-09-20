'use client';

import { useState } from 'react';

export function LocationState({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<'ready' | 'permission' | 'gps-off' | 'timeout'>('ready');
  if (status !== 'ready') {
    const copy = {
      permission: ['Chưa có quyền vị trí', 'Cho phép vị trí để xem địa điểm quanh bạn.'],
      'gps-off': ['Vị trí đang tắt', 'Bật Location Services rồi thử lại.'],
      timeout: ['Kết nối hơi chậm', 'Bạn vẫn có thể tiếp tục với khu vực đang chọn.'],
    }[status];
    return <div className="rounded-2xl border border-vivugo-amber-100 bg-vivugo-amber-50 p-5" role="status"><p className="font-semibold text-vivugo-amber-700">{copy[0]}</p><p className="mt-1 text-sm text-vivugo-neutral-500">{copy[1]}</p><div className="mt-4 flex gap-3"><button type="button" onClick={() => setStatus('ready')} className="btn-primary px-4 py-2 text-sm">Thử lại</button><button type="button" onClick={() => setStatus('ready')} className="btn-ghost text-sm">Dùng Đà Nẵng</button></div></div>;
  }
  return <>{children}</>;
}

export function LocationStateDemo() {
  const [state, setState] = useState<'permission' | 'gps-off' | 'timeout'>('permission');
  return <div><LocationState key={state}>{null}</LocationState><div className="mt-3 flex flex-wrap gap-2">{(['permission', 'gps-off', 'timeout'] as const).map((item) => <button key={item} type="button" onClick={() => setState(item)} className="btn-secondary px-3 py-2 text-xs">{item}</button>)}</div></div>;
}
