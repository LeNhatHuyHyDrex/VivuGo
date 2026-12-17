'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Bed, ClipboardText, Gauge, Images, Info, MapPin } from '@phosphor-icons/react';
import { LISTING_STATUS, describeError, partnerApi, typeLabel, type Listing, type Readiness } from '@/lib/partner-api';
import { Skeleton } from '@/components/ui';
import ListingProfileForm, { toPayload, valuesFromListing, type ProfileValues } from '@/components/listing-profile-form';
import OverviewTab from './overview-tab';
import PhotosTab from '@/components/photos-panel';
import RoomsTab from './rooms-tab';
import PoliciesTab from './policies-tab';

const TABS = [
  { key: 'overview', label: 'Tổng quan & gửi duyệt', icon: Gauge },
  { key: 'info', label: 'Thông tin', icon: Info },
  { key: 'photos', label: 'Ảnh', icon: Images },
  { key: 'rooms', label: 'Phòng & giá', icon: Bed },
  { key: 'policies', label: 'Chính sách', icon: ClipboardText },
] as const;

type TabKey = (typeof TABS)[number]['key'];

function ListingDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const initialTab = (TABS.find((t) => t.key === search.get('tab'))?.key ?? 'overview') as TabKey;
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [listing, setListing] = useState<Listing | null>(null);
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState(search.get('created') ? 'Đã tạo cơ sở ở dạng bản nháp. Tiếp theo: thêm ảnh thật của cơ sở.' : '');

  const refresh = useCallback(async () => {
    try {
      const [l, r] = await Promise.all([partnerApi.listing(id), partnerApi.readiness(id)]);
      setListing(l);
      setReadiness(r);
    } catch (caught) {
      setError(describeError(caught, 'Không tìm thấy cơ sở này hoặc bạn không có quyền quản lý.'));
    }
  }, [id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const go = (next: TabKey) => {
    setSaveError('');
    setTab(next);
    router.replace(`/listings/${id}?tab=${next}`, { scroll: false });
  };

  async function saveProfile(values: ProfileValues) {
    setSaving(true);
    setSaveError('');
    try {
      const updated = await partnerApi.updateListing(id, toPayload(values));
      setListing(updated);
      setNotice(updated.status === 'PENDING_REVIEW' && listing?.status === 'ACTIVE' ? 'Đã lưu. Vì bạn đổi tên/loại hình/địa chỉ, cơ sở được gửi duyệt lại và tạm ngừng nhận đặt phòng.' : 'Đã lưu thông tin cơ sở.');
      void refresh();
    } catch (caught) {
      setSaveError(describeError(caught, 'Không lưu được thông tin.'));
    } finally {
      setSaving(false);
    }
  }

  if (error) {
    return (
      <div className="space-y-4">
        <p role="alert" className="alert alert-error">{error}</p>
        <Link href="/listings" className="btn-secondary">Về danh sách cơ sở</Link>
      </div>
    );
  }

  if (!listing || !readiness) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-12" />
        <Skeleton className="h-80" />
      </div>
    );
  }

  const status = LISTING_STATUS[listing.status] ?? { label: listing.status, tone: 'badge-slate' };
  const blocking = readiness.failedRules.filter((r) => r.key !== 'VERIFIED_PARTNER').length;

  return (
    <div>
      <Link href="/listings" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-vivugo-neutral-500 hover:text-vivugo-teal-700">
        <ArrowLeft size={14} /> Cơ sở lưu trú
      </Link>

      <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`badge badge-dot ${status.tone}`}>{status.label}</span>
            <span className="badge badge-teal">{typeLabel(listing.type)}</span>
          </div>
          <h1 className="page-title mt-2 truncate">{listing.name}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-vivugo-neutral-500"><MapPin size={14} className="shrink-0" /> <span className="min-w-0 break-words">{listing.address}, {listing.city}</span></p>
        </div>
        <div className="text-sm font-semibold text-vivugo-neutral-500">
          {listing.status === 'ACTIVE' || listing.status === 'PENDING_REVIEW' ? null : blocking === 0 ? <span className="text-vivugo-mint-700">✓ Đủ điều kiện gửi duyệt</span> : <span>Còn {blocking} mục cần hoàn thiện</span>}
        </div>
      </header>

      {notice && (
        <p role="status" className="alert alert-ok mb-6">
          <span className="flex-1">{notice}</span>
          <button type="button" className="text-xs font-bold" onClick={() => setNotice('')}>Đóng</button>
        </p>
      )}

      <div className="tab-bar mb-8" role="tablist">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className="tab" onClick={() => go(t.key)}>
              <Icon size={16} /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'overview' && <OverviewTab listing={listing} readiness={readiness} onGo={(k) => go(k as TabKey)} onChanged={refresh} />}
      {tab === 'info' && (
        <div className="card p-6 sm:p-8">
          <ListingProfileForm
            key={listing.updatedAt}
            initial={valuesFromListing(listing)}
            submitLabel="Lưu thông tin"
            busy={saving}
            error={saveError}
            onSubmit={(v) => void saveProfile(v)}
            lockedNote={
              listing.status === 'PENDING_REVIEW'
                ? 'Cơ sở đang chờ duyệt nên chưa sửa được thông tin. Bạn vẫn có thể thêm ảnh, phòng, giá và chính sách.'
                : listing.status === 'ACTIVE'
                  ? 'Cơ sở đang mở bán. Đổi tên, loại hình, thành phố hoặc địa chỉ sẽ phải duyệt lại (tạm ngừng nhận đặt phòng trong lúc chờ).'
                  : undefined
            }
          />
        </div>
      )}
      {tab === 'photos' && <PhotosTab listingId={listing.id} onChanged={refresh} onNext={() => go('rooms')} />}
      {tab === 'rooms' && <RoomsTab listingId={listing.id} onChanged={refresh} onNext={() => go('policies')} />}
      {tab === 'policies' && <PoliciesTab listingId={listing.id} onChanged={refresh} onNext={() => go('overview')} />}
    </div>
  );
}

export default function ListingDetailPage() {
  return (
    <Suspense fallback={<Skeleton className="h-80" />}>
      <ListingDetail />
    </Suspense>
  );
}
