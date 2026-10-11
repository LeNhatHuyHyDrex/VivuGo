'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, ForkKnife } from '@phosphor-icons/react';
import RestaurantForm, { restaurantPayload, restaurantValues, type RestaurantValues } from '@/components/restaurant-form';
import { PageHeader } from '@/components/ui';
import { describeError, partnerApi } from '@/lib/partner-api';

export default function NewRestaurantPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function create(v: RestaurantValues) {
    setBusy(true);
    setError('');
    try {
      const created = await partnerApi.createRestaurant(restaurantPayload(v));
      router.push(`/restaurants/${created.id}?tab=photos&created=1`);
    } catch (caught) {
      setError(describeError(caught, 'Không tạo được nhà hàng.'));
      setBusy(false);
    }
  }

  return (
    <div>
      <Link href="/restaurants" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-vivugo-neutral-500 hover:text-vivugo-teal-700"><ArrowLeft size={14} /> Nhà hàng</Link>
      <PageHeader title="Thêm nhà hàng" subtitle="Bước 1/4 — thông tin nhà hàng. Tiếp theo: ảnh, khung giờ đặt bàn, gửi duyệt." icon={<ForkKnife size={24} />} />
      <div className="card p-6 sm:p-8">
        <RestaurantForm initial={restaurantValues(null)} submitLabel="Tạo nhà hàng & tiếp tục" busy={busy} error={error} onSubmit={(v) => void create(v)} />
      </div>
    </div>
  );
}
