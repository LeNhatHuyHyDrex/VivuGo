'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { describeAiControlError } from './describe-error';

const FEATURE_KEYS = [
  'chatbot.web',
  'ai.planner',
  'places.suggest',
  'itinerary.explain',
  'admin.assistant',
  'partner.assistant',
  'content.processing',
  'moderation.review',
] as const;

type FeatureKey = (typeof FEATURE_KEYS)[number];

type ProviderSummary = { id: string; displayName: string; modelId: string; enabled: boolean };
type Assignment = { feature: FeatureKey; providerId: string | null; modelId?: string; updatedAt: string };

const FEATURE_LABELS: Record<FeatureKey, string> = {
  'chatbot.web': 'Chatbot web client',
  'ai.planner': 'AI Planner (lịch trình)',
  'places.suggest': 'Gợi ý địa điểm',
  'itinerary.explain': 'Giải thích lịch trình',
  'admin.assistant': 'Trợ lý Admin',
  'partner.assistant': 'Trợ lý Đối tác',
  'content.processing': 'Xử lý nội dung / tin tức',
  'moderation.review': 'Kiểm duyệt review / cộng đồng',
};

export function FeatureAssignmentsSection({ onNotify }: { onNotify: (message: string) => void }) {
  const [providers, setProviders] = useState<ProviderSummary[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyFeature, setBusyFeature] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [providerRes, assignmentRes] = await Promise.all([
        apiClient.get<{ data: ProviderSummary[] }>('/ai/control/providers'),
        apiClient.get<{ data: Assignment[] }>('/ai/control/feature-assignments'),
      ]);
      setProviders(providerRes.data);
      setAssignments(assignmentRes.data);
    } catch (caught) {
      setError(describeAiControlError(caught, 'Không thể tải gán tính năng.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function assign(feature: FeatureKey, providerId: string | null) {
    setBusyFeature(feature);
    try {
      await apiClient.post(`/ai/control/feature-assignments/${feature}`, { providerId });
      onNotify(
        providerId
          ? `Đã gán ${FEATURE_LABELS[feature]} cho provider được chọn.`
          : `Đã về mặc định cho ${FEATURE_LABELS[feature]}.`
      );
      await load();
    } catch (caught) {
      setError(describeAiControlError(caught, 'Không thể lưu gán tính năng.'));
    } finally {
      setBusyFeature(null);
    }
  }

  const byFeature = new Map(assignments.map((item) => [item.feature, item]));

  return (
    <section className="card" aria-labelledby="assignments-heading">
      <div className="border-b border-vivugo-neutral-200 p-5">
        <h2 id="assignments-heading" className="font-semibold text-vivugo-neutral-900">
          Gán provider theo tính năng AI
        </h2>
        <p className="mt-1 text-sm text-vivugo-neutral-500">
          Mỗi tính năng có thể dùng một provider riêng. &quot;Mặc định&quot; nghĩa là dùng provider-enabled đầu tiên
          trong registry.
        </p>
      </div>

      {error && (
        <div role="alert" className="m-5 rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
          {error}
        </div>
      )}

      {loading && assignments.length === 0 ? (
        <p className="p-5 text-sm text-vivugo-neutral-500">Đang tải…</p>
      ) : (
        <div className="divide-y divide-vivugo-neutral-200">
          {FEATURE_KEYS.map((feature) => {
            const assignment = byFeature.get(feature);
            const current = assignment?.providerId ?? '';
            return (
              <div key={feature} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-medium text-vivugo-neutral-900">{FEATURE_LABELS[feature]}</p>
                  <p className="font-mono text-xs text-vivugo-neutral-500">{feature}</p>
                </div>
                <select
                  className="input-field w-full sm:w-72"
                  value={current}
                  disabled={busyFeature === feature}
                  aria-label={`Provider cho ${FEATURE_LABELS[feature]}`}
                  onChange={(event) => {
                    const value = event.target.value;
                    void assign(feature, value === '' ? null : value);
                  }}
                >
                  <option value="">Mặc định (auto)</option>
                  {providers.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.displayName} · {provider.modelId}
                      {provider.enabled ? '' : ' (disabled)'}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
