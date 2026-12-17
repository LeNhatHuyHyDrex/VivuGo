'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bed, CaretLeft, CaretRight, PencilSimple, Plus, Users } from '@phosphor-icons/react';
import { addDays, describeError, partnerApi, todayIso, type RoomCalendar, type RoomType } from '@/lib/partner-api';
import { EmptyState, Modal, Panel, Skeleton, Spinner, formatVnd } from '@/components/ui';

type RoomForm = { name: string; description: string; maxAdults: string; maxChildren: string; totalUnits: string; price: string; openDays: string };

const EMPTY: RoomForm = { name: '', description: '', maxAdults: '2', maxChildren: '1', totalUnits: '5', price: '', openDays: '90' };
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const SPAN = 42;

const digits = (s: string) => Number(s.replace(/[^\d]/g, '')) || 0;
const shortVnd = (v: number) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(v % 1_000_000 ? 1 : 0)}tr` : `${Math.round(v / 1000)}k`);

function RoomModal({ listingId, room, onClose, onSaved }: { listingId: string; room: RoomType | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<RoomForm>(
    room
      ? { name: room.name, description: room.description, maxAdults: String(room.maxAdults), maxChildren: String(room.maxChildren), totalUnits: String(room.totalUnits), price: room.basePriceMinor ? String(room.basePriceMinor) : '', openDays: '0' }
      : EMPTY
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof RoomForm, v: string) => setF((c) => ({ ...c, [k]: v }));

  async function save() {
    const adults = digits(f.maxAdults);
    const children = digits(f.maxChildren);
    const units = digits(f.totalUnits);
    const price = digits(f.price);
    if (f.name.trim().length < 2) return setError('Đặt tên cho loại phòng (VD: Deluxe hướng biển).');
    if (adults < 1) return setError('Cần ít nhất 1 người lớn.');
    if (units < 1) return setError('Số phòng loại này phải từ 1 trở lên.');
    if (!room && price < 10_000) return setError('Nhập giá mỗi đêm (VND).');
    setBusy(true);
    setError('');
    try {
      const body = { name: f.name.trim(), description: f.description.trim(), max_adults: adults, max_children: children, max_occupancy: adults + children, total_units: units };
      if (room) {
        await partnerApi.updateRoom(room.id, body);
      } else {
        const created = await partnerApi.createRoom(listingId, { ...body, base_price_minor: price });
        const days = Math.min(400, digits(f.openDays));
        if (days > 0) {
          const from = todayIso();
          await partnerApi.setCalendar(created.id, { from, to: addDays(from, days - 1), price_minor: price, total_units: units, status: 'OPEN' });
        }
      }
      onSaved();
    } catch (caught) {
      setError(describeError(caught, 'Không lưu được loại phòng.'));
      setBusy(false);
    }
  }

  return (
    <Modal
      title={room ? 'Sửa loại phòng' : 'Thêm loại phòng'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>Huỷ</button>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>{busy && <Spinner />} {room ? 'Lưu' : 'Tạo loại phòng'}</button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="field-label">Tên loại phòng *</span>
          <input className="input-field" value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="Deluxe giường đôi hướng biển" maxLength={120} />
        </label>
        <label className="block sm:col-span-2">
          <span className="field-label">Mô tả</span>
          <textarea className="input-field min-h-[90px]" value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="Diện tích, loại giường, view, tiện nghi trong phòng…" maxLength={2000} />
        </label>
        <label className="block">
          <span className="field-label">Người lớn tối đa *</span>
          <input className="input-field" inputMode="numeric" value={f.maxAdults} onChange={(e) => set('maxAdults', e.target.value)} />
        </label>
        <label className="block">
          <span className="field-label">Trẻ em tối đa</span>
          <input className="input-field" inputMode="numeric" value={f.maxChildren} onChange={(e) => set('maxChildren', e.target.value)} />
        </label>
        <label className="block">
          <span className="field-label">Số phòng loại này *</span>
          <input className="input-field" inputMode="numeric" value={f.totalUnits} onChange={(e) => set('totalUnits', e.target.value)} />
        </label>
        {!room && (
          <label className="block">
            <span className="field-label">Giá mỗi đêm (VND) *</span>
            <input className="input-field" inputMode="numeric" value={f.price ? digits(f.price).toLocaleString('vi-VN') : ''} onChange={(e) => set('price', e.target.value)} placeholder="850.000" />
          </label>
        )}
        {!room && (
          <label className="block sm:col-span-2">
            <span className="field-label">Mở bán ngay cho</span>
            <select className="input-field" value={f.openDays} onChange={(e) => set('openDays', e.target.value)}>
              <option value="30">30 ngày tới</option>
              <option value="90">90 ngày tới</option>
              <option value="180">180 ngày tới</option>
              <option value="365">1 năm tới</option>
              <option value="0">Chưa mở — tôi sẽ tự đặt lịch</option>
            </select>
            <span className="field-hint">Dùng giá và số phòng ở trên. Bạn chỉnh từng ngày ở lịch bên dưới (cuối tuần, lễ Tết…).</span>
          </label>
        )}
      </div>
      {error && <p role="alert" className="alert alert-error mt-4">{error}</p>}
    </Modal>
  );
}

function RoomCalendarCard({ room, onChanged }: { room: RoomType; onChanged: () => Promise<void> }) {
  const [from, setFrom] = useState(todayIso());
  const [cal, setCal] = useState<RoomCalendar | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selStart, setSelStart] = useState<string | null>(null);
  const [selEnd, setSelEnd] = useState<string | null>(null);
  const [price, setPrice] = useState('');
  const [units, setUnits] = useState('');
  const [mode, setMode] = useState<'OPEN' | 'CLOSED'>('OPEN');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setCal(await partnerApi.calendar(room.id, from, SPAN));
    } catch (caught) {
      setLoadError(describeError(caught, 'Không tải được lịch.'));
    } finally {
      setLoading(false);
    }
  }, [room.id, from]);

  useEffect(() => {
    void load();
  }, [load]);

  const today = todayIso();
  const lo = selStart && selEnd ? (selStart < selEnd ? selStart : selEnd) : selStart;
  const hi = selStart && selEnd ? (selStart < selEnd ? selEnd : selStart) : selStart;
  const hasDays = Boolean(cal && cal.days.length > 0);
  const leading = useMemo(() => (cal && cal.days.length > 0 ? (new Date(`${cal.days[0].date}T00:00:00Z`).getUTCDay() + 6) % 7 : 0), [cal]);

  function pick(date: string) {
    if (date < today) return;
    setMsg(null);
    if (!selStart || (selStart && selEnd)) {
      setSelStart(date);
      setSelEnd(null);
    } else setSelEnd(date);
  }

  async function apply() {
    if (!lo || !hi) return;
    const p = digits(price);
    const u = units.trim() === '' ? undefined : digits(units);
    if (mode === 'OPEN' && !p && u === undefined) {
      setMsg({ ok: false, text: 'Nhập giá và/hoặc số phòng trống cho các ngày đã chọn.' });
      return;
    }
    setBusy(true);
    try {
      const res = await partnerApi.setCalendar(room.id, mode === 'CLOSED' ? { from: lo, to: hi, status: 'CLOSED' } : { from: lo, to: hi, ...(p ? { price_minor: p } : {}), ...(u !== undefined ? { total_units: u } : {}), status: 'OPEN' });
      setMsg({ ok: true, text: `Đã cập nhật ${res.nights} đêm${res.skippedNights ? ` (bỏ qua ${res.skippedNights} đêm vì đã có khách đặt nhiều hơn số phòng mới)` : ''}.` });
      setSelStart(null);
      setSelEnd(null);
      await load();
      await onChanged();
    } catch (caught) {
      setMsg({ ok: false, text: describeError(caught, 'Không cập nhật được lịch.') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0">
        <div className="mb-3 flex items-center justify-between gap-2">
          <button type="button" className="btn-icon h-9 w-9 shrink-0" disabled={from <= today} onClick={() => setFrom((f) => { const n = addDays(f, -SPAN); return n < today ? today : n; })} aria-label="Lùi"><CaretLeft size={14} /></button>
          <p className="truncate text-sm font-bold text-vivugo-neutral-700">
            {hasDays && cal ? `${new Date(`${cal.days[0].date}T00:00:00`).toLocaleDateString('vi-VN')} – ${new Date(`${cal.days[cal.days.length - 1].date}T00:00:00`).toLocaleDateString('vi-VN')}` : '…'}
          </p>
          <button type="button" className="btn-icon h-9 w-9 shrink-0" onClick={() => setFrom((f) => addDays(f, SPAN))} aria-label="Tiến"><CaretRight size={14} /></button>
        </div>
        {loadError && !hasDays ? (
          <div role="alert" className="alert alert-error items-center justify-between">
            <span>{loadError}</span>
            <button type="button" className="btn-secondary btn-sm shrink-0" onClick={() => void load()}>Thử lại</button>
          </div>
        ) : (
          <div className="overflow-x-auto pb-1">
            <div className="grid min-w-[260px] grid-cols-7 gap-1 text-center sm:gap-1.5">
              {WEEKDAYS.map((d) => <span key={d} className="label py-1">{d}</span>)}
              {Array.from({ length: leading }, (_, i) => <span key={`b${i}`} />)}
              {loading && !hasDays
                ? Array.from({ length: 35 }, (_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)
                : (cal?.days ?? []).map((d) => {
                    const past = d.date < today;
                    const selected = lo && hi ? d.date >= lo && d.date <= hi : d.date === selStart;
                    const closed = d.status === 'CLOSED' || d.status === 'STOP_SELL';
                    const free = d.totalUnits == null ? null : Math.max(0, d.totalUnits - d.bookedUnits - d.heldUnits);
                    const unset = d.priceMinor == null || d.totalUnits == null;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        disabled={past}
                        onClick={() => pick(d.date)}
                        className={`flex h-16 min-w-0 flex-col items-center justify-center overflow-hidden rounded-xl border px-0.5 text-[10px] leading-tight transition sm:text-[11px] ${
                          selected
                            ? 'border-vivugo-teal-500 bg-vivugo-teal-500 text-white'
                            : past
                              ? 'border-transparent bg-vivugo-neutral-50 text-vivugo-neutral-400'
                              : closed
                                ? 'border-vivugo-red-100 bg-vivugo-red-50 text-vivugo-red-700 hover:border-vivugo-red-200'
                                : unset
                                  ? 'border-dashed border-vivugo-neutral-300 bg-white text-vivugo-neutral-500 hover:border-vivugo-teal-300'
                                  : 'border-vivugo-neutral-200 bg-white text-vivugo-neutral-700 hover:border-vivugo-teal-300'
                        }`}
                        title={`${d.date}${d.priceMinor ? ` · ${formatVnd(d.priceMinor)}` : ''}${free != null ? ` · còn ${free}/${d.totalUnits}` : ''}`}
                      >
                        <span className="text-xs font-extrabold sm:text-sm">{Number(d.date.slice(8))}</span>
                        {closed ? <span className="max-w-full truncate">Đóng</span> : <span className="max-w-full truncate font-semibold">{d.priceMinor ? shortVnd(d.priceMinor) : '—'}</span>}
                        {!closed && free != null && <span className={`max-w-full truncate ${selected ? 'text-white/90' : free === 0 ? 'text-vivugo-red-600' : 'text-vivugo-neutral-500'}`}>còn {free}</span>}
                      </button>
                    );
                  })}
            </div>
          </div>
        )}
        {loadError && hasDays && <p role="alert" className="alert alert-error mt-3">{loadError}</p>}
        <div className="mt-3 flex flex-wrap gap-4 text-[11px] font-semibold text-vivugo-neutral-500">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-vivugo-neutral-200 bg-white" /> Đang bán</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-dashed border-vivugo-neutral-300" /> Chưa đặt giá/phòng</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-vivugo-red-50" /> Đóng bán</span>
        </div>
      </div>

      <div className="rounded-3xl border border-vivugo-neutral-200 bg-vivugo-neutral-50 p-5">
        <p className="font-extrabold text-vivugo-neutral-900">Cập nhật hàng loạt</p>
        <p className="mt-1 text-xs text-vivugo-neutral-500">
          {lo ? (hi && hi !== lo ? `Đã chọn ${new Date(`${lo}T00:00:00`).toLocaleDateString('vi-VN')} → ${new Date(`${hi}T00:00:00`).toLocaleDateString('vi-VN')}` : `Đã chọn ${new Date(`${lo}T00:00:00`).toLocaleDateString('vi-VN')} — bấm thêm một ngày để chọn khoảng`) : 'Bấm ngày bắt đầu rồi ngày kết thúc trên lịch.'}
        </p>
        <div className="seg mt-4 w-full" role="group">
          <button type="button" className="seg-item flex-1" aria-pressed={mode === 'OPEN'} onClick={() => setMode('OPEN')}>Mở bán</button>
          <button type="button" className="seg-item flex-1" aria-pressed={mode === 'CLOSED'} onClick={() => setMode('CLOSED')}>Đóng bán</button>
        </div>
        {mode === 'OPEN' && (
          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="label">Giá / đêm (VND)</span>
              <input className="input-field mt-1 bg-white" inputMode="numeric" value={price ? digits(price).toLocaleString('vi-VN') : ''} onChange={(e) => setPrice(e.target.value)} placeholder={room.basePriceMinor ? room.basePriceMinor.toLocaleString('vi-VN') : '850.000'} />
            </label>
            <label className="block">
              <span className="label">Số phòng mở bán</span>
              <input className="input-field mt-1 bg-white" inputMode="numeric" value={units} onChange={(e) => setUnits(e.target.value)} placeholder={String(room.totalUnits)} />
            </label>
          </div>
        )}
        <button type="button" className="btn-primary mt-4 w-full" disabled={!lo || busy} onClick={() => void apply()}>{busy && <Spinner />} Áp dụng</button>
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={`alert mt-3 ${msg.ok ? 'alert-ok' : 'alert-error'}`}>{msg.text}</p>}
      </div>
    </div>
  );
}

export default function RoomsTab({ listingId, onChanged, onNext }: { listingId: string; onChanged: () => Promise<void>; onNext: () => void }) {
  const [rooms, setRooms] = useState<RoomType[] | null>(null);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<{ room: RoomType | null } | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const list = await partnerApi.rooms(listingId);
      setRooms(list);
      setOpen((current) => current ?? list[0]?.id ?? null);
    } catch (caught) {
      setRooms([]);
      setError(describeError(caught, 'Không tải được loại phòng.'));
    }
  }, [listingId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <Panel
        title="Loại phòng"
        subtitle="Mỗi loại phòng có giá và số phòng trống riêng theo từng ngày."
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={() => setModal({ room: null })}><Plus size={16} /> Thêm loại phòng</button>
            <button type="button" className="btn-primary" onClick={onNext}>Tiếp: Chính sách <ArrowRight size={16} /></button>
          </div>
        }
      >
        {error && (
          <div role="alert" className="alert alert-error mb-4 items-center justify-between">
            <span>{error}</span>
            <button type="button" className="btn-secondary btn-sm shrink-0" onClick={() => void load()}>Thử lại</button>
          </div>
        )}
        {rooms === null ? (
          <div className="space-y-3"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
        ) : error && rooms.length === 0 ? null : rooms.length === 0 ? (
          <EmptyState icon={<Bed size={26} />} title="Chưa có loại phòng" text="Thêm loại phòng đầu tiên kèm giá — hệ thống sẽ mở bán sẵn cho các ngày tới." action={<button type="button" className="btn-primary" onClick={() => setModal({ room: null })}><Plus size={16} /> Thêm loại phòng</button>} />
        ) : (
          <ul className="space-y-3">
            {rooms.map((room) => (
              <li key={room.id} className={`rounded-3xl border transition ${open === room.id ? 'border-vivugo-teal-200 bg-white shadow-soft' : 'border-vivugo-neutral-200 bg-white'}`}>
                <div className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-vivugo-teal-50 text-vivugo-teal-600"><Bed size={22} /></span>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === room.id ? null : room.id)}>
                    <p className="truncate font-extrabold text-vivugo-neutral-900">{room.name}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-vivugo-neutral-500">
                      <span className="inline-flex items-center gap-1"><Users size={12} /> {room.maxAdults} người lớn{room.maxChildren ? ` + ${room.maxChildren} trẻ em` : ''}</span>
                      <span>{room.totalUnits} phòng</span>
                      {room.basePriceMinor ? <span className="font-bold text-vivugo-teal-700">từ {formatVnd(room.basePriceMinor)}/đêm</span> : null}
                    </p>
                  </button>
                  <button type="button" className="btn-icon h-9 w-9 shrink-0" onClick={() => setModal({ room })} aria-label="Sửa loại phòng"><PencilSimple size={14} /></button>
                  <button type="button" className="btn-secondary btn-sm shrink-0" onClick={() => setOpen(open === room.id ? null : room.id)}>{open === room.id ? 'Ẩn lịch' : 'Lịch giá & phòng'}</button>
                </div>
                {open === room.id && (
                  <div className="border-t border-vivugo-neutral-100 p-3 sm:p-5">
                    <RoomCalendarCard room={room} onChanged={onChanged} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {modal && (
        <RoomModal
          listingId={listingId}
          room={modal.room}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            void load();
            void onChanged();
          }}
        />
      )}
    </div>
  );
}
