'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CalendarCheck, CheckCircle, Circle, Clock, Gauge, Images, Info, MapPin, PaperPlaneTilt, Plus, ShieldCheck, Trash, WarningCircle } from '@phosphor-icons/react';
import { RESTAURANT_STATUS, WEB_URL, describeError, partnerApi, type ReservationSettings, type Restaurant } from '@/lib/partner-api';
import { Panel, Skeleton, Spinner } from '@/components/ui';
import PhotosPanel from '@/components/photos-panel';
import RestaurantForm, { restaurantPayload, restaurantValues, type RestaurantValues } from '@/components/restaurant-form';

const TABS = [
  { key: 'overview', label: 'Tổng quan & gửi duyệt', icon: Gauge },
  { key: 'info', label: 'Thông tin', icon: Info },
  { key: 'photos', label: 'Ảnh', icon: Images },
  { key: 'booking', label: 'Đặt bàn', icon: CalendarCheck },
] as const;
type TabKey = (typeof TABS)[number]['key'];

const PRESETS: Record<string, string[]> = {
  'Trưa & tối': ['11:00', '11:30', '12:00', '12:30', '13:00', '18:00', '18:30', '19:00', '19:30', '20:00'],
  'Cả ngày (mỗi giờ)': ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00'],
  'Chỉ buổi tối': ['17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30'],
};

function BookingSettings({ restaurant, onSaved }: { restaurant: Restaurant; onSaved: () => Promise<void> }) {
  const [s, setS] = useState<ReservationSettings>(restaurant.reservationSettings);
  const [newSlot, setNewSlot] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = <K extends keyof ReservationSettings>(k: K, v: ReservationSettings[K]) => setS((c) => ({ ...c, [k]: v }));

  async function save() {
    if (s.enabled && s.slots.length === 0) return setMsg({ ok: false, text: 'Cần ít nhất một khung giờ.' });
    if (s.enabled && (s.seatsPerSlot < 1 || s.maxPartySize < 1)) return setMsg({ ok: false, text: 'Số chỗ mỗi khung giờ và tối đa mỗi bàn phải từ 1 trở lên.' });
    setBusy(true);
    try {
      await partnerApi.updateRestaurant(restaurant.id, { reservationSettings: s });
      setMsg({ ok: true, text: 'Đã lưu cài đặt đặt bàn.' });
      await onSaved();
    } catch (caught) {
      setMsg({ ok: false, text: describeError(caught, 'Không lưu được cài đặt.') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Cài đặt đặt bàn" subtitle="Khách chọn ngày, khung giờ và số người; bạn xác nhận hoặc từ chối từng yêu cầu ở mục “Đặt bàn”." actions={<label className="flex items-center gap-3 text-sm font-bold text-vivugo-neutral-700">Nhận đặt bàn <button type="button" role="switch" aria-checked={s.enabled} onClick={() => set('enabled', !s.enabled)} className={`relative inline-flex h-7 w-12 items-center rounded-full transition ${s.enabled ? 'bg-vivugo-teal-600' : 'bg-vivugo-neutral-300'}`}><span className={`absolute left-1 h-5 w-5 rounded-full bg-white shadow transition ${s.enabled ? 'translate-x-5' : ''}`} /></button></label>}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div>
          <p className="field-label">Khung giờ nhận khách</p>
          <div className="mb-3 flex flex-wrap gap-2">
            {Object.entries(PRESETS).map(([label, slots]) => <button key={label} type="button" className="btn-secondary btn-sm" onClick={() => set('slots', slots)}>{label}</button>)}
          </div>
          <div className="flex flex-wrap gap-2">
            {s.slots.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 rounded-xl border border-vivugo-teal-200 bg-vivugo-teal-50 py-1.5 pl-3 pr-1.5 text-sm font-bold text-vivugo-teal-800">
                <Clock size={14} /> {t}
                <button type="button" className="rounded-lg p-1 text-vivugo-teal-600 hover:bg-white hover:text-vivugo-red-500" onClick={() => set('slots', s.slots.filter((x) => x !== t))} aria-label={`Bỏ ${t}`}><Trash size={12} /></button>
              </span>
            ))}
            {s.slots.length === 0 && <span className="text-sm text-vivugo-neutral-500">Chưa có khung giờ nào.</span>}
          </div>
          <div className="mt-3 flex max-w-xs gap-2">
            <input type="time" className="input-field" value={newSlot} onChange={(e) => setNewSlot(e.target.value)} />
            <button type="button" className="btn-secondary shrink-0" onClick={() => { if (/^\d{2}:\d{2}$/.test(newSlot) && !s.slots.includes(newSlot)) set('slots', [...s.slots, newSlot].sort()); setNewSlot(''); }}><Plus size={14} /> Thêm</button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <label className="block"><span className="field-label">Số chỗ / khung giờ</span><input className="input-field" inputMode="numeric" value={s.seatsPerSlot} onChange={(e) => set('seatsPerSlot', Number(e.target.value.replace(/\D/g, '')) || 0)} /><span className="field-hint">Tổng số khách tối đa nhận trong 1 khung giờ.</span></label>
          <label className="block"><span className="field-label">Tối đa / bàn</span><input className="input-field" inputMode="numeric" value={s.maxPartySize} onChange={(e) => set('maxPartySize', Number(e.target.value.replace(/\D/g, '')) || 0)} /><span className="field-hint">Số người tối đa của một yêu cầu.</span></label>
          <label className="block"><span className="field-label">Đặt trước tối đa</span><select className="input-field" value={s.daysAhead} onChange={(e) => set('daysAhead', Number(e.target.value))}>{[7, 14, 30, 60, 90].map((d) => <option key={d} value={d}>{d} ngày</option>)}</select></label>
          <label className="block"><span className="field-label">Báo trước ít nhất</span><select className="input-field" value={s.minNoticeHours} onChange={(e) => set('minNoticeHours', Number(e.target.value))}>{[0, 1, 2, 3, 6, 12, 24].map((h) => <option key={h} value={h}>{h === 0 ? 'Không cần' : `${h} giờ`}</option>)}</select></label>
        </div>
      </div>
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`alert mt-5 ${msg.ok ? 'alert-ok' : 'alert-error'}`}>{msg.text}</p>}
      <div className="mt-5 flex justify-end"><button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>{busy && <Spinner />} Lưu cài đặt</button></div>
    </Panel>
  );
}

function RestaurantDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const [tab, setTab] = useState<TabKey>((TABS.find((t) => t.key === search.get('tab'))?.key ?? 'overview') as TabKey);
  const [r, setR] = useState<Restaurant | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState(search.get('created') ? 'Đã tạo nhà hàng (bản nháp). Tiếp theo: thêm ảnh nhà hàng.' : '');

  const refresh = useCallback(async () => {
    try {
      setR(await partnerApi.restaurant(id));
    } catch (caught) {
      setError(describeError(caught, 'Không tìm thấy nhà hàng này.'));
    }
  }, [id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const go = (k: TabKey) => {
    setSaveError('');
    setTab(k);
    router.replace(`/restaurants/${id}?tab=${k}`, { scroll: false });
  };

  async function save(v: RestaurantValues) {
    setBusy(true);
    setSaveError('');
    try {
      await partnerApi.updateRestaurant(id, restaurantPayload(v));
      setNotice('Đã lưu thông tin nhà hàng.');
      await refresh();
    } catch (caught) {
      setSaveError(describeError(caught, 'Không lưu được.'));
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setBusy(true);
    setSaveError('');
    try {
      await partnerApi.submitRestaurant(id);
      setNotice('Đã gửi duyệt. Quản trị viên sẽ xem xét sớm.');
      await refresh();
    } catch (caught) {
      setSaveError(describeError(caught, 'Chưa gửi duyệt được.'));
    } finally {
      setBusy(false);
    }
  }

  if (error) return <div className="space-y-4"><p className="alert alert-error">{error}</p><Link href="/restaurants" className="btn-secondary">Về danh sách</Link></div>;
  if (!r) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-80" /></div>;

  const checks = (r.checks ?? []).filter((c) => c.key !== 'APPROVED_PHOTO' || r.status === 'PENDING_REVIEW' || r.status === 'ACTIVE');
  const blocking = (r.checks ?? []).filter((c) => !c.passed && c.key !== 'APPROVED_PHOTO');
  const canSubmit = r.status === 'DRAFT' || r.status === 'REJECTED';
  const status = RESTAURANT_STATUS[r.status] ?? { label: r.status, tone: 'badge-slate' };

  return (
    <div>
      <Link href="/restaurants" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-vivugo-neutral-500 hover:text-vivugo-teal-700"><ArrowLeft size={14} /> Nhà hàng</Link>
      <header className="mb-6">
        <span className={`badge badge-dot ${status.tone}`}>{status.label}</span>
        <h1 className="page-title mt-2">{r.name}</h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-vivugo-neutral-500"><MapPin size={14} className="shrink-0" /> <span className="min-w-0 break-words">{r.address}, {r.city}</span></p>
      </header>
      {notice && <p role="status" className="alert alert-ok mb-6"><span className="flex-1">{notice}</span><button type="button" className="text-xs font-bold" onClick={() => setNotice('')}>Đóng</button></p>}

      <div className="tab-bar mb-8" role="tablist">
        {TABS.map((t) => { const Icon = t.icon; return <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className="tab" onClick={() => go(t.key)}><Icon size={16} /> {t.label}</button>; })}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <section className="card p-6 sm:p-7">
            {r.status === 'ACTIVE' ? (
              <>
                <p className="flex items-center gap-2 text-lg font-extrabold text-vivugo-mint-700"><ShieldCheck size={22} weight="fill" /> Đang nhận đặt bàn trên VivuGo</p>
                <p className="mt-1 text-sm text-vivugo-neutral-600">{r.reservationSettings.enabled ? `${r.reservationSettings.slots.length} khung giờ · tối đa ${r.reservationSettings.seatsPerSlot} khách mỗi khung.` : 'Bạn đang tắt nhận đặt bàn — bật lại ở tab “Đặt bàn”.'}</p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link href={`/reservations?restaurant=${r.id}`} className="btn-primary"><CalendarCheck size={16} /> Xem yêu cầu đặt bàn</Link>
                  <a className="btn-secondary" href={`${WEB_URL}/catalog/${r.slug}`} target="_blank" rel="noreferrer">Xem trên VivuGo</a>
                </div>
              </>
            ) : r.status === 'PENDING_REVIEW' ? (
              <>
                <p className="flex items-center gap-2 text-lg font-extrabold text-vivugo-amber-700"><Spinner /> Đang chờ quản trị viên duyệt</p>
                <p className="mt-1 text-sm text-vivugo-neutral-600">Trong lúc chờ, bạn vẫn có thể thêm ảnh và chỉnh khung giờ đặt bàn.</p>
              </>
            ) : (
              <>
                <p className="text-lg font-extrabold text-vivugo-neutral-900">{r.status === 'REJECTED' ? 'Bị từ chối — sửa rồi gửi duyệt lại' : r.status === 'SUSPENDED' ? 'Đang bị tạm ngưng' : 'Hoàn thiện rồi gửi duyệt'}</p>
                {r.reviewReason && <p className="alert alert-error mt-3"><WarningCircle size={18} className="shrink-0" /> <span><strong>Ghi chú của quản trị viên:</strong> {r.reviewReason}</span></p>}
                {canSubmit && (
                  <>
                    <p className="mt-2 text-sm text-vivugo-neutral-600">{blocking.length === 0 ? 'Mọi mục đã sẵn sàng.' : `Còn ${blocking.length} mục cần hoàn thiện.`}</p>
                    <button type="button" className="btn-primary mt-5" disabled={busy || blocking.length > 0} onClick={() => void submit()}>{busy ? <Spinner /> : <PaperPlaneTilt size={16} weight="fill" />} Gửi duyệt</button>
                  </>
                )}
                {r.status === 'SUSPENDED' && <p className="mt-2 text-sm text-vivugo-neutral-600">Liên hệ VivuGo để được mở lại.</p>}
              </>
            )}
            {saveError && <p role="alert" className="alert alert-error mt-4">{saveError}</p>}
          </section>
          <Panel title="Điều kiện mở nhận khách">
            <ul className="space-y-2">
              {checks.map((c) => (
                <li key={c.key} className={`flex items-center gap-3 rounded-2xl border p-4 ${c.passed ? 'border-vivugo-mint-100 bg-vivugo-mint-50/50' : 'border-vivugo-neutral-200'}`}>
                  {c.passed ? <CheckCircle size={22} weight="fill" className="shrink-0 text-vivugo-mint-500" /> : <Circle size={22} className="shrink-0 text-vivugo-neutral-300" />}
                  <span className="flex-1 text-sm font-bold text-vivugo-neutral-800">{c.label}</span>
                  {!c.passed && (c.key === 'PROFILE' || c.key === 'PHOTO' || c.key === 'SLOTS') && <button type="button" className="btn-secondary btn-sm" onClick={() => go(c.key === 'PROFILE' ? 'info' : c.key === 'PHOTO' ? 'photos' : 'booking')}>Hoàn thiện</button>}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
      {tab === 'info' && (
        <div className="card p-6 sm:p-8">
          <RestaurantForm key={r.updatedAt} initial={restaurantValues(r)} submitLabel="Lưu thông tin" busy={busy} error={saveError} onSubmit={(v) => void save(v)} lockedNote={r.status === 'PENDING_REVIEW' ? 'Nhà hàng đang chờ duyệt nên chưa sửa được thông tin.' : r.status === 'ACTIVE' ? 'Đổi tên hoặc địa chỉ sẽ phải duyệt lại và tạm dừng nhận đặt bàn.' : undefined} />
        </div>
      )}
      {tab === 'photos' && <PhotosPanel listingId={r.id} ownerType="RESTAURANT" nextLabel="Tiếp: Đặt bàn" onChanged={refresh} onNext={() => go('booking')} />}
      {tab === 'booking' && <BookingSettings key={r.updatedAt} restaurant={r} onSaved={refresh} />}
    </div>
  );
}

export default function RestaurantDetailPage() {
  return (
    <Suspense fallback={<Skeleton className="h-80" />}>
      <RestaurantDetail />
    </Suspense>
  );
}
