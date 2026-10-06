'use client';

/**
 * VivuGo Partner — Portal home.
 *
 * Shows the provisioned partner session (real data from `POST /v1/auth/session`)
 * and links into the partner workflows. It no longer claims the portal is an
 * unfinished placeholder.
 */

import Link from 'next/link';
import { useSession } from '@/lib/session';

const ACTIONS = [
  {
    label: 'Lưu trú của tôi',
    desc: 'Readiness, phòng, giá, inventory và chính sách',
    href: '/listings',
    icon: '\u{1F3E8}',
  },
  {
    label: 'Hộp thư đặt phòng',
    desc: 'Xem booking thuộc property của bạn',
    href: '/booking-inbox',
    icon: '\u{1F4EC}',
  },
  {
    label: 'Claim địa điểm',
    desc: 'Khai báo quyền quản lý địa điểm để được xác minh',
    href: '/claim',
    icon: '\u{1F4CD}',
  },
];

export default function PartnerHomePage() {
  const { profile } = useSession();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-vivugo-neutral-900">Partner Portal</h1>
        <p className="mt-1 text-sm text-vivugo-neutral-500">
          Quản lý lưu trú, đặt phòng và claim địa điểm trên VivuGo.
        </p>
      </div>

      <section className="card p-5" aria-labelledby="partner-profile-heading">
        <h2 id="partner-profile-heading" className="font-semibold text-vivugo-neutral-900">
          Phiên partner
        </h2>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-vivugo-neutral-500">Tên hiển thị</dt>
            <dd className="mt-1 font-medium text-vivugo-neutral-900">
              {profile?.displayName ?? 'Chưa đặt tên'}
            </dd>
          </div>
          <div>
            <dt className="text-vivugo-neutral-500">Email</dt>
            <dd className="mt-1 font-medium text-vivugo-neutral-900">
              {profile?.email ?? 'Không có email'}
            </dd>
          </div>
          <div>
            <dt className="text-vivugo-neutral-500">Quyền</dt>
            <dd className="mt-1 flex flex-wrap gap-1">
              {(profile?.roles ?? []).map((role) => (
                <span
                  key={role}
                  className="rounded-full bg-vivugo-teal-50 px-2 py-0.5 text-xs font-semibold text-vivugo-teal-700"
                >
                  {role}
                </span>
              ))}
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {ACTIONS.map((action) => (
          <Link key={action.href} href={action.href} className="card group p-5 hover:shadow-md">
            <span className="mb-2 block text-2xl" aria-hidden="true">
              {action.icon}
            </span>
            <h3 className="font-semibold text-vivugo-neutral-900 transition-colors group-hover:text-vivugo-teal-700">
              {action.label}
            </h3>
            <p className="mt-1 text-sm text-vivugo-neutral-500">{action.desc}</p>
          </Link>
        ))}
      </div>

      <section className="rounded-xl border border-vivugo-sky-200 bg-vivugo-sky-50 p-5">
        <h2 className="text-sm font-semibold text-vivugo-sky-800">Trạng thái tích hợp backend</h2>
        <ul className="mt-3 space-y-2 text-sm leading-6 text-vivugo-sky-700">
          <li>
            Đã nối: claim (<code className="font-mono text-xs">/v1/partner/claims</code>), danh sách
            lưu trú (<code className="font-mono text-xs">/v1/partner/accommodations</code>),
            readiness và phòng của listing (
            <code className="font-mono text-xs">/v1/partner/accommodations/:id/*</code>), cùng hộp
            thư đặt phòng (<code className="font-mono text-xs">/v1/partner/bookings</code>).
          </li>
          <li>
            Còn thiếu: tải evidence cho claim (
            <code className="font-mono text-xs">/v1/partner/claims/:id/evidence</code>) và tìm Place
            để claim (<code className="font-mono text-xs">/v1/partner/places/search</code>).
          </li>
        </ul>
      </section>
    </div>
  );
}
