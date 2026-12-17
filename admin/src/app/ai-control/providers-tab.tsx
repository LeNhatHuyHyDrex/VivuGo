'use client';

import { useState } from 'react';
import { CheckCircle, Eye, EyeSlash, FloppyDisk, Lightning, PencilSimple, Plus, Trash, WarningCircle, X } from '@phosphor-icons/react';
import { apiClient } from '@/lib/api-client';
import { Toggle } from '@/components/ui/admin-ui';
import { BUILTIN_PROVIDERS, PROVIDER_LABEL, PROVIDER_TYPES, describeError, type Hub, type Provider, type ProviderType } from './types';

interface Props {
  hub: Hub;
  reload: () => Promise<void>;
  notify: (message: string) => void;
  fail: (message: string) => void;
}

type Form = {
  id?: string;
  displayName: string;
  provider: ProviderType;
  modelId: string;
  baseUrl: string;
  apiKey: string;
  headers: string;
  inputPrice: string;
  outputPrice: string;
};

const EMPTY: Form = { displayName: '', provider: 'OPENAI_COMPATIBLE', modelId: '', baseUrl: '', apiKey: '', headers: '', inputPrice: '', outputPrice: '' };

function parseHeaders(raw: string): Record<string, string> | undefined {
  const entries = raw
    .split('\n')
    .map((line) => line.split(':'))
    .filter((parts) => parts.length >= 2 && parts[0].trim())
    .map((parts) => [parts[0].trim(), parts.slice(1).join(':').trim()] as const);
  return entries.length ? Object.fromEntries(entries) : undefined;
}

export default function ProvidersTab({ hub, reload, notify, fail }: Props) {
  const [form, setForm] = useState<Form | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [tests, setTests] = useState<Record<string, { ok: boolean; message: string; latencyMs: number }>>({});
  const [formError, setFormError] = useState('');

  const edit = (p: Provider) => {
    setFormError('');
    setShowKey(false);
    setForm({
      id: p.id,
      displayName: p.displayName,
      provider: p.provider,
      modelId: p.modelId,
      baseUrl: p.baseUrl ?? '',
      apiKey: '',
      headers: Object.entries(p.customHeaders ?? {}).map(([k, v]) => `${k}: ${v}`).join('\n'),
      inputPrice: p.inputPricePer1M?.toString() ?? '',
      outputPrice: p.outputPricePer1M?.toString() ?? '',
    });
  };

  const submit = async () => {
    if (!form) return;
    setFormError('');
    if (!form.displayName.trim() || !form.modelId.trim()) return setFormError('Cần tên hiển thị và model.');
    const inputPrice = form.inputPrice.trim() === '' ? null : Number(form.inputPrice);
    const outputPrice = form.outputPrice.trim() === '' ? null : Number(form.outputPrice);
    if ((inputPrice !== null && (!Number.isFinite(inputPrice) || inputPrice < 0)) || (outputPrice !== null && (!Number.isFinite(outputPrice) || outputPrice < 0))) {
      return setFormError('Giá mỗi 1M token phải là số không âm.');
    }
    const body: Record<string, unknown> = {
      displayName: form.displayName.trim(),
      modelId: form.modelId.trim(),
      baseUrl: form.baseUrl.trim(),
      customHeaders: parseHeaders(form.headers) ?? {},
      inputPricePer1M: inputPrice,
      outputPricePer1M: outputPrice,
    };
    // An empty key field on edit keeps the stored key.
    if (form.apiKey) body.apiKey = form.apiKey;
    setBusy('form');
    try {
      if (form.id) await apiClient.patch(`/ai/control/providers/${form.id}`, body);
      else await apiClient.post('/ai/control/providers', { ...body, provider: form.provider, inputPricePer1M: body.inputPricePer1M ?? undefined, outputPricePer1M: body.outputPricePer1M ?? undefined });
      setForm(null);
      await reload();
      notify(form.id ? 'Đã cập nhật nhà cung cấp.' : 'Đã thêm nhà cung cấp.');
    } catch (caught) {
      setFormError(describeError(caught, 'Không lưu được nhà cung cấp.'));
    } finally {
      setBusy(null);
    }
  };

  const run = async (id: string, request: () => Promise<unknown>, done?: string) => {
    setBusy(id);
    try {
      await request();
      await reload();
      if (done) notify(done);
    } catch (caught) {
      fail(describeError(caught, 'Thao tác thất bại.'));
    } finally {
      setBusy(null);
    }
  };

  const test = async (p: Provider) => {
    setBusy(p.id);
    try {
      const res = await apiClient.post<{ data: { ok: boolean; message: string; latencyMs: number } }>(`/ai/control/providers/${p.id}/test`);
      setTests((t) => ({ ...t, [p.id]: res.data }));
    } catch (caught) {
      setTests((t) => ({ ...t, [p.id]: { ok: false, message: describeError(caught, 'Kiểm tra thất bại.'), latencyMs: 0 } }));
    } finally {
      setBusy(null);
    }
  };

  const needsBaseUrl = form && !BUILTIN_PROVIDERS.includes(form.provider);

  return (
    <div className="space-y-5">
      <section className="card flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <h2 className="text-lg font-extrabold text-vivugo-neutral-900">Nhà cung cấp mô hình LLM</h2>
          <p className="text-sm text-vivugo-neutral-500">API key được giữ ở máy chủ và chỉ hiển thị dạng che. Chọn nút tròn để đặt làm mặc định cho mọi tính năng.</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => { setFormError(''); setShowKey(false); setForm({ ...EMPTY }); }}>
          <Plus size={16} weight="bold" /> Thêm nhà cung cấp
        </button>
      </section>

      {hub.providers.length === 0 && (
        <div className="card p-10 text-center text-sm text-vivugo-neutral-500">Chưa có nhà cung cấp nào. Thêm một nhà cung cấp để các tính năng AI bắt đầu gọi mô hình.</div>
      )}

      {hub.providers.map((p) => {
        const isDefault = hub.settings.defaultProviderId === p.id;
        const result = tests[p.id];
        const usedBy = hub.features.filter((f) => f.effectiveProvider?.id === p.id).map((f) => f.name);
        return (
          <article key={p.id} className={`card p-6 ${isDefault ? 'ring-2 ring-vivugo-mint-500/60' : ''}`}>
            <div className="flex flex-wrap items-start gap-4">
              <button
                type="button"
                role="radio"
                aria-checked={isDefault}
                aria-label={`Đặt ${p.displayName} làm mặc định`}
                onClick={() => void run(p.id, () => apiClient.patch('/ai/control/hub/settings', { defaultProviderId: p.id }), `Đã đặt ${p.displayName} làm mặc định.`)}
                className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${isDefault ? 'border-vivugo-mint-600' : 'border-vivugo-neutral-300'}`}
              >
                {isDefault && <span className="h-2.5 w-2.5 rounded-full bg-vivugo-mint-600" />}
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-extrabold text-vivugo-neutral-900">{p.displayName}</h3>
                  <span className="badge badge-slate">{p.provider}</span>
                  {isDefault && <span className="badge badge-green">Mặc định</span>}
                  {!p.enabled && <span className="badge badge-red">Đang tắt</span>}
                </div>
                <p className="mt-1 break-all text-xs text-vivugo-neutral-500">
                  Model ID: <code className="font-mono font-semibold text-vivugo-mint-700">{p.modelId}</code>
                  {p.baseUrl && <> · <span className="font-mono">{p.baseUrl}</span></>}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Toggle checked={p.enabled} label={`Bật/tắt ${p.displayName}`} disabled={busy === p.id} onChange={(enabled) => void run(p.id, () => apiClient.patch(`/ai/control/providers/${p.id}`, { enabled }))} />
                <button type="button" className="btn-secondary text-xs" onClick={() => void test(p)} disabled={busy === p.id}>
                  <Lightning size={14} weight="fill" className="text-vivugo-amber-500" /> Test kết nối
                </button>
                <button type="button" className="btn-icon h-9 w-9" aria-label="Sửa" onClick={() => edit(p)}><PencilSimple size={15} /></button>
                <button
                  type="button"
                  className="btn-icon danger h-9 w-9"
                  aria-label="Xóa"
                  onClick={() => window.confirm(`Xóa nhà cung cấp "${p.displayName}"? Tính năng đang gắn sẽ quay về mặc định.`) && void run(p.id, () => apiClient.delete(`/ai/control/providers/${p.id}`), 'Đã xóa nhà cung cấp.')}
                >
                  <Trash size={15} />
                </button>
              </div>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              <div>
                <p className="label mb-1">API key</p>
                <p className="rounded-xl border border-vivugo-neutral-200 bg-vivugo-neutral-50 px-3.5 py-2.5 font-mono text-xs text-vivugo-neutral-700">{p.hasApiKey ? p.apiKeyMask : 'Chưa có key'}</p>
              </div>
              <div>
                <p className="label mb-1">Giá / 1 triệu token (USD)</p>
                <p className="rounded-xl border border-vivugo-neutral-200 bg-vivugo-neutral-50 px-3.5 py-2.5 text-xs text-vivugo-neutral-700">
                  {p.inputPricePer1M !== undefined || p.outputPricePer1M !== undefined ? `Vào ${p.inputPricePer1M ?? 0}$ · Ra ${p.outputPricePer1M ?? 0}$` : 'Chưa khai báo (không tính chi phí)'}
                </p>
              </div>
              <div>
                <p className="label mb-1">Đang phục vụ</p>
                <p className="rounded-xl border border-vivugo-neutral-200 bg-vivugo-neutral-50 px-3.5 py-2.5 text-xs text-vivugo-neutral-700">{usedBy.length ? usedBy.join(', ') : 'Chưa có tính năng nào'}</p>
              </div>
            </div>

            {result && (
              <div className={`mt-4 ${result.ok ? 'alert alert-ok' : 'alert alert-error'}`}>
                {result.ok ? <CheckCircle size={18} weight="fill" /> : <WarningCircle size={18} weight="fill" />}
                {result.message} {result.latencyMs > 0 && `· ${result.latencyMs} ms`}
              </div>
            )}
          </article>
        );
      })}

      {form && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="my-10 w-full max-w-2xl animate-fade-up rounded-3xl bg-white p-7 shadow-2xl">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-extrabold text-vivugo-neutral-900">{form.id ? 'Sửa nhà cung cấp' : 'Thêm nhà cung cấp'}</h2>
                <p className="text-sm text-vivugo-neutral-500">Dùng OpenAI-compatible cho 9Router, OpenRouter hoặc proxy nội bộ.</p>
              </div>
              <button type="button" className="btn-icon" onClick={() => setForm(null)} aria-label="Đóng"><X size={16} /></button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="sm:col-span-2">
                <span className="field-label">Tên hiển thị</span>
                <input className="input-field" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} placeholder="Ví dụ: 9Router · Claude" />
              </label>
              <label>
                <span className="field-label">Loại</span>
                <select className="input-field" value={form.provider} disabled={!!form.id} onChange={(e) => setForm({ ...form, provider: e.target.value as ProviderType })}>
                  {PROVIDER_TYPES.map((t) => <option key={t} value={t}>{PROVIDER_LABEL[t]}</option>)}
                </select>
              </label>
              <label>
                <span className="field-label">Model ID</span>
                <input className="input-field font-mono text-xs" value={form.modelId} onChange={(e) => setForm({ ...form, modelId: e.target.value })} placeholder="gpt-4o-mini, claude-sonnet…" />
              </label>
              {needsBaseUrl && (
                <label className="sm:col-span-2">
                  <span className="field-label">Base URL</span>
                  <input className="input-field font-mono text-xs" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} placeholder="https://… hoặc http://localhost:20128/v1" />
                </label>
              )}
              <label className="sm:col-span-2">
                <span className="field-label">API key {form.id && <span className="font-normal text-vivugo-neutral-400">(để trống = giữ key cũ)</span>}</span>
                <div className="relative">
                  <input className="input-field pr-10 font-mono text-xs" type={showKey ? 'text' : 'password'} autoComplete="off" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
                  <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-vivugo-neutral-400" onClick={() => setShowKey((v) => !v)} aria-label={showKey ? 'Ẩn key' : 'Hiện key'}>
                    {showKey ? <EyeSlash size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              <label>
                <span className="field-label">Giá vào / 1M token (USD)</span>
                <input className="input-field" inputMode="decimal" value={form.inputPrice} onChange={(e) => setForm({ ...form, inputPrice: e.target.value })} placeholder="không bắt buộc" />
              </label>
              <label>
                <span className="field-label">Giá ra / 1M token (USD)</span>
                <input className="input-field" inputMode="decimal" value={form.outputPrice} onChange={(e) => setForm({ ...form, outputPrice: e.target.value })} placeholder="không bắt buộc" />
              </label>
              <label className="sm:col-span-2">
                <span className="field-label">Header bổ sung (mỗi dòng “Tên: giá trị”)</span>
                <textarea className="input-field min-h-[70px] font-mono text-xs" value={form.headers} onChange={(e) => setForm({ ...form, headers: e.target.value })} />
              </label>
            </div>
            {formError && <p className="alert alert-error mt-4">{formError}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" className="btn-secondary" onClick={() => setForm(null)}>Hủy</button>
              <button type="button" className="btn-primary" onClick={() => void submit()} disabled={busy === 'form'}>
                <FloppyDisk size={16} /> {form.id ? 'Lưu thay đổi' : 'Thêm nhà cung cấp'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
