'use client';

import { useMemo, useState } from 'react';

type Rule = { key: string; label: string; done: boolean; message: string };
const initialRules: Rule[] = [
  { key: 'PROFILE', label: 'Hồ sơ lưu trú', done: true, message: 'Tên, mô tả, thành phố và địa chỉ đã đủ.' },
  { key: 'MEDIA', label: 'Ảnh lưu trú', done: true, message: '3 ảnh đã sẵn sàng.' },
  { key: 'ROOM', label: 'Loại phòng', done: true, message: 'Garden room · tối đa 2 khách.' },
  { key: 'FUTURE_INVENTORY', label: 'Inventory tương lai', done: true, message: 'Mở bán từ 01/10/2099.' },
  { key: 'PRICE', label: 'Giá phòng', done: true, message: 'Từ 1.250.000 ₫ / đêm.' },
  { key: 'POLICY', label: 'Chính sách', done: false, message: 'Thiếu chính sách trẻ em.' },
  { key: 'VERIFIED_PARTNER', label: 'Partner đã xác minh', done: false, message: 'Đang chờ admin duyệt claim.' },
];

export default function ListingsPage() {
  const [rules, setRules] = useState(initialRules);
  const [saved, setSaved] = useState(false);
  const passed = useMemo(() => rules.filter((rule) => rule.done).length, [rules]);
  const ready = passed === rules.length;
  function completePolicy() { setRules((items) => items.map((rule) => rule.key === 'POLICY' ? { ...rule, done: true, message: 'Chính sách trẻ em: liên hệ partner để xác nhận.' } : rule)); setSaved(true); }

  return <div className="space-y-6">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-vivugo-teal-700">PA-09 · PA-11 · PA-12 · PA-13 · PA-18</p><h1 className="mt-2 text-2xl font-bold text-vivugo-neutral-900">Lưu trú của tôi</h1><p className="mt-1 text-sm text-vivugo-neutral-500">Quản lý phòng, giá, inventory và chính sách. Chỉ listing đạt readiness mới được nhận booking.</p></div><span className={`rounded-full px-3 py-2 text-sm font-semibold ${ready ? 'bg-vivugo-mint-50 text-vivugo-mint-700' : 'bg-vivugo-amber-50 text-vivugo-amber-700'}`}>{ready ? 'Sẵn sàng bookable' : 'Đang hoàn thiện'}</span></header>
    {saved && <div role="status" className="rounded-lg border border-vivugo-mint-200 bg-vivugo-mint-50 px-4 py-3 text-sm text-vivugo-mint-700">Đã lưu checklist. Backend sẽ kiểm tra readiness lại trước khi activate.</div>}
    <section className="card p-5 sm:p-6"><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-lg font-semibold text-vivugo-neutral-900">Son Tra Retreat Eco-Lodge</h2><p className="mt-1 text-sm text-vivugo-neutral-500">Đà Nẵng · trạng thái DRAFT · verification tách biệt với listing readiness</p></div><button type="button" disabled={!ready} className="btn-primary disabled:cursor-not-allowed">{ready ? 'Activate listing' : 'Chưa thể activate'}</button></div><div className="mt-5 h-2 overflow-hidden rounded-full bg-vivugo-neutral-100"><div className="h-full rounded-full bg-vivugo-teal-600 transition-[width] duration-300" style={{ width: `${(passed / rules.length) * 100}%` }} /></div><p className="mt-2 text-xs text-vivugo-neutral-500">{passed}/{rules.length} điều kiện đã đạt · {ready ? 'Có thể gửi activate.' : 'Hoàn thành các mục còn thiếu.'}</p></section>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]"><section className="card p-5 sm:p-6"><div className="flex items-center justify-between"><h2 className="font-semibold text-vivugo-neutral-900">Readiness checklist</h2><span className="text-xs text-vivugo-neutral-400">Backend computed</span></div><div className="mt-5 space-y-3">{rules.map((rule) => <div key={rule.key} className={`flex items-start gap-3 rounded-xl border p-4 ${rule.done ? 'border-vivugo-mint-200 bg-vivugo-mint-50/50' : 'border-vivugo-amber-200 bg-vivugo-amber-50/50'}`}><div className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-bold ${rule.done ? 'bg-vivugo-mint-500 text-white' : 'bg-vivugo-amber-500 text-white'}`}>{rule.done ? '✓' : '!'}</div><div className="min-w-0 flex-1"><p className="font-medium text-vivugo-neutral-800">{rule.label}</p><p className="mt-1 text-sm text-vivugo-neutral-500">{rule.message}</p></div>{rule.key === 'POLICY' && !rule.done && <button type="button" onClick={completePolicy} className="btn-secondary shrink-0 text-xs">Thiết lập</button>}</div>)}</div></section><aside className="space-y-6"><div className="card p-5"><h2 className="font-semibold text-vivugo-neutral-900">Quản lý nhanh</h2><div className="mt-4 space-y-2"><a className="block rounded-lg border border-vivugo-neutral-200 p-3 text-sm text-vivugo-neutral-700 hover:border-vivugo-teal-400" href="#rooms">Loại phòng · 1</a><a className="block rounded-lg border border-vivugo-neutral-200 p-3 text-sm text-vivugo-neutral-700 hover:border-vivugo-teal-400" href="#inventory">Inventory calendar</a><a className="block rounded-lg border border-vivugo-neutral-200 p-3 text-sm text-vivugo-neutral-700 hover:border-vivugo-teal-400" href="#prices">Price calendar</a><a className="block rounded-lg border border-vivugo-neutral-200 p-3 text-sm text-vivugo-neutral-700 hover:border-vivugo-teal-400" href="#policies">Policies</a></div></div><div className="rounded-xl border border-vivugo-sky-200 bg-vivugo-sky-50 p-5"><p className="text-sm font-semibold text-vivugo-sky-800">Quy tắc an toàn</p><p className="mt-2 text-sm leading-6 text-vivugo-sky-700">Approved partner chưa đồng nghĩa với bookable. Listing chỉ nhận booking sau khi verification, profile, phòng, giá, inventory và policy đều đạt.</p></div></aside></div>
  </div>;
}
