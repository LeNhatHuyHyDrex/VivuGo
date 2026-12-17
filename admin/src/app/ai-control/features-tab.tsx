'use client';

import { useState } from 'react';
import { ArrowRight, ChatCircleDots, Lightning, MapTrifold, PencilSimple, ShuffleAngular, Sparkle, Tag, Wallet } from '@phosphor-icons/react';
import { apiClient } from '@/lib/api-client';
import { Toggle } from '@/components/ui/admin-ui';
import { KIND_LABEL, describeError, fmt, type Feature, type FeatureKey, type Hub } from './types';

const ICON: Record<FeatureKey, typeof ChatCircleDots> = {
  'chatbot.web': ChatCircleDots,
  'ai.planner': MapTrifold,
  'plan.review_budget': Wallet,
  'plan.suggest_replacements': ShuffleAngular,
  'plan.estimate_price': Tag,
  'personalization.ranker': Sparkle,
};

interface Props {
  hub: Hub;
  reload: () => Promise<void>;
  notify: (message: string) => void;
  fail: (message: string) => void;
  onOpen: (key: FeatureKey, tab?: 'prompt' | 'playground' | 'history') => void;
}

export default function FeaturesTab({ hub, reload, notify, fail, onOpen }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [bulkProvider, setBulkProvider] = useState(hub.settings.defaultProviderId ?? '');
  const usable = hub.providers.filter((p) => p.enabled && p.hasApiKey && p.provider !== 'MOCK');
  const defaultProvider = hub.providers.find((p) => p.id === hub.settings.defaultProviderId) ?? usable[0];

  const patch = async (feature: Feature, body: Record<string, unknown>, done: string) => {
    setBusy(feature.key);
    try {
      await apiClient.patch(`/ai/control/features/${feature.key}`, body);
      await reload();
      notify(done);
    } catch (caught) {
      fail(describeError(caught, 'Không lưu được cấu hình.'));
    } finally {
      setBusy(null);
    }
  };

  /** "One model for everything": set the default and clear every per-feature assignment. */
  const applyToAll = async () => {
    if (!bulkProvider) return;
    setBusy('bulk');
    try {
      await apiClient.patch('/ai/control/hub/settings', { defaultProviderId: bulkProvider });
      for (const feature of hub.features.filter((f) => f.kind !== 'RULES')) {
        await apiClient.patch(`/ai/control/features/${feature.key}`, { providerId: null, model: null });
      }
      await reload();
      notify('Đã dùng một nhà cung cấp cho mọi tính năng AI.');
    } catch (caught) {
      fail(describeError(caught, 'Không áp dụng được.'));
    } finally {
      setBusy(null);
    }
  };

  const saveDefault = async (providerId: string) => {
    setBulkProvider(providerId);
    try {
      await apiClient.patch('/ai/control/hub/settings', { defaultProviderId: providerId || null });
      await reload();
      notify('Đã đổi nhà cung cấp mặc định.');
    } catch (caught) {
      setBulkProvider(hub.settings.defaultProviderId ?? '');
      fail(describeError(caught, 'Không đổi được mặc định.'));
    }
  };

  return (
    <div className="space-y-6">
      <section className="card grid gap-5 p-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="label text-vivugo-purple-600">Cách gắn AI</p>
          <h2 className="mt-1 text-lg font-extrabold text-vivugo-neutral-900">Một AI cho tất cả, hoặc mỗi tính năng một AI</h2>
          <p className="mt-1 text-sm text-vivugo-neutral-500">
            Tính năng để “Dùng mặc định” sẽ chạy bằng nhà cung cấp mặc định. Chọn riêng ở từng thẻ bên dưới để tách tính năng đó sang mô hình khác.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 sm:min-w-[240px]">
            <span className="field-label">Nhà cung cấp mặc định</span>
            <select className="input-field" value={bulkProvider} onChange={(e) => void saveDefault(e.target.value)}>
              <option value="">Tự chọn nhà cung cấp khả dụng đầu tiên</option>
              {hub.providers.map((p) => (
                <option key={p.id} value={p.id} disabled={!p.enabled}>
                  {p.displayName} · {p.modelId}{!p.hasApiKey ? ' (chưa có key)' : ''}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn-violet" onClick={() => void applyToAll()} disabled={!bulkProvider || busy === 'bulk'}>
            <Lightning size={16} weight="fill" /> Dùng cho tất cả
          </button>
        </div>
      </section>

      {usable.length === 0 && (
        <div className="alert alert-warn">
          Chưa có nhà cung cấp nào bật và có API key, nên các tính năng AI đang chạy chế độ dự phòng (không gọi mô hình). Thêm ở tab “Nhà cung cấp LLM”.
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        {hub.features.map((feature) => {
          const Icon = ICON[feature.key] ?? Sparkle;
          const kind = KIND_LABEL[feature.kind];
          const off = !feature.config.enabled || !hub.settings.enabled;
          return (
            <article key={feature.key} className={`card card-hover flex flex-col p-6 ${off ? 'opacity-80' : ''}`}>
              <div className="flex items-start gap-4">
                <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${feature.kind === 'RULES' ? 'bg-vivugo-neutral-100 text-vivugo-neutral-600' : 'bg-vivugo-purple-50 text-vivugo-purple-600'}`}>
                  <Icon size={24} weight="duotone" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-extrabold text-vivugo-neutral-900">{feature.name}</h3>
                    <span className={`badge ${kind.badge}`}>{kind.text}</span>
                  </div>
                  <p className="mt-1 text-sm text-vivugo-neutral-500">{feature.description}</p>
                  <p className="mt-1 text-xs font-semibold text-vivugo-sky-600">📍 {feature.location}</p>
                </div>
                <Toggle
                  checked={feature.config.enabled}
                  disabled={busy === feature.key}
                  label={`Bật/tắt ${feature.name}`}
                  onChange={(enabled) => void patch(feature, { enabled }, enabled ? `Đã bật ${feature.name}.` : `Đã tắt ${feature.name}.`)}
                />
              </div>

              {feature.kind !== 'RULES' ? (
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <label>
                    <span className="field-label">Nhà cung cấp</span>
                    <select
                      className="input-field"
                      value={feature.config.providerId ?? ''}
                      disabled={busy === feature.key}
                      onChange={(e) => void patch(feature, { providerId: e.target.value || null }, `Đã gắn AI cho ${feature.name}.`)}
                    >
                      <option value="">Dùng mặc định{defaultProvider ? ` (${defaultProvider.displayName})` : ''}</option>
                      {hub.providers.map((p) => (
                        <option key={p.id} value={p.id} disabled={!p.enabled}>
                          {p.displayName}{!p.hasApiKey ? ' (chưa có key)' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className="field-label">Model riêng (không bắt buộc)</span>
                    <input
                      key={`${feature.key}:${feature.config.model ?? ''}`}
                      className="input-field font-mono text-xs"
                      defaultValue={feature.config.model ?? ''}
                      placeholder={feature.effectiveProvider?.model ?? 'model-id của nhà cung cấp'}
                      onBlur={(e) => {
                        const next = e.target.value.trim();
                        if (next !== (feature.config.model ?? '')) void patch(feature, { model: next || null }, 'Đã đổi model.');
                      }}
                    />
                  </label>
                  <p className="text-xs text-vivugo-neutral-500 sm:col-span-2">
                    {feature.effectiveProvider ? (
                      <>
                        Đang chạy bằng <strong className="text-vivugo-neutral-800">{feature.effectiveProvider.name}</strong> ·{' '}
                        <code className="rounded bg-vivugo-neutral-100 px-1.5 py-0.5 font-mono text-[0.6875rem] text-vivugo-purple-700">{feature.effectiveProvider.model}</code>
                        {feature.effectiveProvider.inherited && ' (theo mặc định)'}
                      </>
                    ) : (
                      'Chưa có mô hình khả dụng — tính năng dùng chế độ dự phòng.'
                    )}
                  </p>
                </div>
              ) : (
                <p className="mt-5 rounded-2xl bg-vivugo-neutral-50 p-4 text-sm text-vivugo-neutral-600">
                  Chạy bằng quy tắc và dữ liệu catalog, không gọi mô hình nên không tốn token. Tắt công tắc để ẩn tính năng này trên web.
                </p>
              )}

              <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl border border-vivugo-neutral-100 bg-vivugo-neutral-50/70 p-3 text-center sm:grid-cols-4">
                {[
                  { label: 'Lượt gọi 7 ngày', value: fmt(feature.stats7d.calls) },
                  { label: 'Thành công', value: feature.stats7d.successRate === null ? '—' : `${feature.stats7d.successRate}%` },
                  { label: 'Token', value: fmt(feature.stats7d.tokens) },
                  { label: 'Độ trễ TB', value: feature.stats7d.avgLatencyMs === null ? '—' : `${(feature.stats7d.avgLatencyMs / 1000).toFixed(1)}s` },
                ].map((s) => (
                  <div key={s.label}>
                    <p className="text-base font-extrabold text-vivugo-neutral-900">{s.value}</p>
                    <p className="text-[0.625rem] font-bold uppercase tracking-wider text-vivugo-neutral-400">{s.label}</p>
                  </div>
                ))}
              </div>

              {feature.kind !== 'RULES' && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className="btn-secondary text-xs" onClick={() => onOpen(feature.key, 'prompt')}>
                    <PencilSimple size={14} /> Prompt & giới hạn
                  </button>
                  <button type="button" className="btn-secondary text-xs" onClick={() => onOpen(feature.key, 'playground')}>
                    Thử ngay <ArrowRight size={14} />
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
