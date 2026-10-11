'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, Buildings } from '@phosphor-icons/react';
import ListingProfileForm, { toPayload, valuesFromListing, type ProfileValues } from '@/components/listing-profile-form';
import { PageHeader } from '@/components/ui';
import { describeError, partnerApi } from '@/lib/partner-api';

const STEPS = ['Thông tin cơ sở', 'Ảnh', 'Phòng & giá', 'Chính sách', 'Gửi duyệt'];

export default function NewListingPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function create(values: ProfileValues) {
    setBusy(true);
    setError('');
    try {
      const payload = toPayload(values);
      const created = await partnerApi.createListing(payload);
      // Check-in/out times are part of the editable profile, not the create contract.
      await partnerApi.updateListing(created.id, { checkInTime: payload.checkInTime, checkOutTime: payload.checkOutTime }).catch(() => undefined);
      router.push(`/listings/${created.id}?tab=photos&created=1`);
    } catch (caught) {
      setError(describeError(caught, 'Không tạo được cơ sở. Hãy kiểm tra lại thông tin.'));
      setBusy(false);
    }
  }

  return (
    <div>
      <Link href="/listings" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-vivugo-neutral-500 hover:text-vivugo-teal-700">
        <ArrowLeft size={14} /> Cơ sở lưu trú
      </Link>
      <PageHeader title="Đăng cơ sở mới" subtitle="Bước 1/5 — thông tin cơ bản. Bạn có thể lưu và hoàn thiện các bước sau bất cứ lúc nào." icon={<Buildings size={24} />} />

      <ol className="mb-8 grid grid-cols-5 gap-2" aria-label="Các bước">
        {STEPS.map((step, i) => (
          <li key={step} className="min-w-0">
            <div className={`h-1.5 rounded-full ${i === 0 ? 'bg-vivugo-teal-500' : 'bg-vivugo-neutral-200'}`} />
            <p className={`mt-2 truncate text-xs font-bold ${i === 0 ? 'text-vivugo-teal-700' : 'text-vivugo-neutral-400'}`}>{i + 1}. {step}</p>
          </li>
        ))}
      </ol>

      <div className="card p-6 sm:p-8">
        <ListingProfileForm initial={valuesFromListing(null)} submitLabel="Tạo cơ sở & tiếp tục" busy={busy} error={error} onSubmit={(v) => void create(v)} />
      </div>
    </div>
  );
}
