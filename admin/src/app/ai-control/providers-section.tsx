'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { describeAiControlError } from './describe-error';

const AI_PROVIDER_TYPES = [
  'OPENAI',
  'ANTHROPIC',
  'GOOGLE',
  'DEEPSEEK',
  'OPENAI_COMPATIBLE',
  'GEMINI_COMPATIBLE',
  'HTTP_CUSTOM',
  'MOCK',
] as const;

type AiProviderType = (typeof AI_PROVIDER_TYPES)[number];

type AiProviderRecord = {
  id: string;
  displayName: string;
  provider: AiProviderType;
  modelId: string;
  baseUrl?: string;
  apiKeyMask?: string;
  hasApiKey: boolean;
  customHeaders?: Record<string, string>;
  enabled: boolean;
  updatedAt: string;
};

type TestResult = { providerId: string; ok: boolean; latencyMs: number; message: string };

const PROVIDER_LABELS: Record<AiProviderType, string> = {
  OPENAI: 'OpenAI',
  ANTHROPIC: 'Claude (Anthropic)',
  GOOGLE: 'Gemini (Google)',
  DEEPSEEK: 'DeepSeek',
  OPENAI_COMPATIBLE: 'OpenAI-compatible',
  GEMINI_COMPATIBLE: 'Gemini-compatible',
  HTTP_CUSTOM: 'HTTP tùy chỉnh',
  MOCK: 'Mock (dev)',
};

const BUILTIN_PROVIDERS: readonly AiProviderType[] = ['OPENAI', 'ANTHROPIC', 'GOOGLE', 'DEEPSEEK', 'MOCK'];

function describeError(caught: unknown, fallback: string): string {
  return describeAiControlError(caught, fallback);
}

export function ProvidersSection({ onNotify }: { onNotify: (message: string) => void }) {
  const [providers, setProviders] = useState<AiProviderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({});

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<AiProviderRecord | null>(null);
  const [formError, setFormError] = useState('');

  // Form state
  const [displayName, setDisplayName] = useState('');
  const [providerType, setProviderType] = useState<AiProviderType>('OPENAI_COMPATIBLE');
  const [modelId, setModelId] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [headersRaw, setHeadersRaw] = useState('');
  const [enabled, setEnabled] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get<{ data: AiProviderRecord[] }>('/ai/control/providers');
      setProviders(response.data);
    } catch (caught) {
      setError(describeError(caught, 'Không thể tải danh sách provider.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function resetForm() {
    setEditing(null);
    setShowForm(false);
    setFormError('');
    setDisplayName('');
    setProviderType('OPENAI_COMPATIBLE');
    setModelId('');
    setBaseUrl('');
    setApiKey('');
    setHeadersRaw('');
    setEnabled(true);
  }

  function startEdit(record: AiProviderRecord) {
    setEditing(record);
    setShowForm(true);
    setFormError('');
    setDisplayName(record.displayName);
    setProviderType(record.provider);
    setModelId(record.modelId);
    setBaseUrl(record.baseUrl ?? '');
    setApiKey('');
    setHeadersRaw(record.customHeaders ? JSON.stringify(record.customHeaders, null, 2) : '');
    setEnabled(record.enabled);
  }

  function parseHeaders(): Record<string, string> | undefined {
    if (!headersRaw.trim()) return undefined;
    const parsed: unknown = JSON.parse(headersRaw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('Headers phải là JSON object.');
    }
    return parsed as Record<string, string>;
  }

  async function submitForm() {
    setFormError('');
    let customHeaders: Record<string, string> | undefined;
    try {
      customHeaders = parseHeaders();
    } catch {
      setFormError('Custom headers phải là JSON object hợp lệ, ví dụ {"X-Tenant":"vivugo"}.');
      return;
    }
    setBusyId('__form__');
    try {
      if (editing) {
        await apiClient.patch(`/ai/control/providers/${editing.id}`, {
          displayName,
          modelId,
          baseUrl: baseUrl || undefined,
          customHeaders,
          enabled,
          // Empty string = remove key; keep undefined when untouched so stored key survives.
          ...(apiKey ? { apiKey } : {}),
        });
        onNotify(`Đã cập nhật provider "${displayName}".`);
      } else {
        await apiClient.post('/ai/control/providers', {
          displayName,
          provider: providerType,
          modelId,
          baseUrl: baseUrl || undefined,
          apiKey: apiKey || undefined,
          customHeaders,
          enabled,
        });
        onNotify(`Đã tạo provider "${displayName}". API key được lưu encrypted phía server.`);
      }
      resetForm();
      await load();
    } catch (caught) {
      setFormError(describeError(caught, 'Không thể lưu provider.'));
    } finally {
      setBusyId(null);
    }
  }

  async function toggleEnabled(record: AiProviderRecord) {
    setBusyId(record.id);
    try {
      await apiClient.patch(`/ai/control/providers/${record.id}`, { enabled: !record.enabled });
      await load();
    } catch (caught) {
      setError(describeError(caught, 'Không thể đổi trạng thái provider.'));
    } finally {
      setBusyId(null);
    }
  }

  async function testConnection(record: AiProviderRecord) {
    setBusyId(record.id);
    try {
      const response = await apiClient.post<{ data: TestResult }>(`/ai/control/providers/${record.id}/test`);
      setTestResults((current) => ({ ...current, [record.id]: response.data }));
    } catch (caught) {
      setError(describeError(caught, 'Không thể test provider.'));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(record: AiProviderRecord) {
    if (!window.confirm(`Xóa provider "${record.displayName}"? Gán tính năng đang trỏ tới nó sẽ về mặc định.`)) return;
    setBusyId(record.id);
    try {
      await apiClient.delete(`/ai/control/providers/${record.id}`);
      onNotify(`Đã xóa provider "${record.displayName}".`);
      await load();
    } catch (caught) {
      setError(describeError(caught, 'Không thể xóa provider.'));
    } finally {
      setBusyId(null);
    }
  }

  const needsBaseUrl = !BUILTIN_PROVIDERS.includes(providerType);

  return (
    <section className="card" aria-labelledby="providers-heading">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-vivugo-neutral-200 p-5">
        <div>
          <h2 id="providers-heading" className="font-semibold text-vivugo-neutral-900">
            Provider LLM registry
          </h2>
          <p className="mt-1 text-sm text-vivugo-neutral-500">
            API key chỉ lưu phía server — sau khi lưu chỉ hiển thị dạng che (sk-••••1234).
          </p>
        </div>
        {!showForm && (
          <button type="button" className="btn-primary text-sm" onClick={() => setShowForm(true)}>
            + Thêm provider
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="m-5 rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
          {error}
        </div>
      )}

      {showForm && (
        <form
          className="space-y-4 border-b border-vivugo-neutral-200 bg-vivugo-neutral-50 p-5"
          onSubmit={(event) => {
            event.preventDefault();
            void submitForm();
          }}
        >
          <p className="text-sm font-semibold text-vivugo-purple-700">
            {editing ? `Chỉnh sửa: ${editing.displayName}` : 'Provider mới'}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Tên hiển thị
              <input
                className="input-field mt-2"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Ví dụ: Xkiro Gateway"
                required
              />
            </label>
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Loại adapter
              <select
                className="input-field mt-2"
                value={providerType}
                onChange={(event) => setProviderType(event.target.value as AiProviderType)}
                disabled={Boolean(editing)}
              >
                {AI_PROVIDER_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {PROVIDER_LABELS[type]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Model ID
              <input
                className="input-field mt-2"
                value={modelId}
                onChange={(event) => setModelId(event.target.value)}
                placeholder="gpt-4o-mini / gemini-2.0-flash / …"
                required
              />
            </label>
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Base URL {needsBaseUrl ? '(bắt buộc)' : '(tùy chọn)'}
              <input
                className="input-field mt-2"
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                placeholder="https://api.xkiro.com/v1"
              />
            </label>
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              API key{' '}
              {editing && <span className="text-xs text-vivugo-neutral-500">(để trống = giữ key cũ)</span>}
              <input
                className="input-field mt-2"
                type="password"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={editing && editing.hasApiKey ? `Đã lưu: ${editing.apiKeyMask ?? '••••'}` : 'sk-…'}
                autoComplete="off"
              />
            </label>
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Custom headers (JSON, tùy chọn)
              <input
                className="input-field mt-2 font-mono text-xs"
                value={headersRaw}
                onChange={(event) => setHeadersRaw(event.target.value)}
                placeholder='{"X-Tenant":"vivugo"}'
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm text-vivugo-neutral-700">
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
            Bật provider này
          </label>
          {formError && <p className="text-sm text-vivugo-red-700">{formError}</p>}
          <div className="flex gap-3">
            <button type="submit" className="btn-primary text-sm" disabled={busyId === '__form__'}>
              {busyId === '__form__' ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Tạo provider'}
            </button>
            <button type="button" className="btn-secondary text-sm" onClick={resetForm}>
              Hủy
            </button>
          </div>
        </form>
      )}

      <div className="divide-y divide-vivugo-neutral-200">
        {loading && providers.length === 0 ? (
          <p className="p-5 text-sm text-vivugo-neutral-500">Đang tải providers…</p>
        ) : providers.length === 0 ? (
          <p className="p-5 text-sm text-vivugo-neutral-500">
            Chưa có provider nào. Thêm provider đầu tiên để gán cho các tính năng AI.
          </p>
        ) : (
          providers.map((record) => {
            const test = testResults[record.id];
            return (
              <div key={record.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-vivugo-neutral-900">
                      {record.displayName}{' '}
                      <span className="ml-1 rounded-full bg-vivugo-purple-50 px-2 py-0.5 text-xs font-semibold text-vivugo-purple-700">
                        {PROVIDER_LABELS[record.provider]}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-vivugo-neutral-500">
                      Model: <code className="font-mono">{record.modelId}</code>
                      {record.baseUrl && (
                        <>
                          {' · '}
                          <code className="font-mono">{record.baseUrl}</code>
                        </>
                      )}
                      {record.hasApiKey && (
                        <>
                          {' · key '}
                          <code className="font-mono">{record.apiKeyMask}</code>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="btn-secondary text-xs"
                      disabled={busyId === record.id}
                      onClick={() => void testConnection(record)}
                    >
                      Test kết nối
                    </button>
                    <button type="button" className="btn-secondary text-xs" onClick={() => startEdit(record)}>
                      Sửa
                    </button>
                    <button
                      type="button"
                      className="btn-secondary text-xs"
                      disabled={busyId === record.id}
                      onClick={() => void toggleEnabled(record)}
                    >
                      {record.enabled ? 'Tắt' : 'Bật'}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary text-xs text-vivugo-red-700"
                      disabled={busyId === record.id}
                      onClick={() => void remove(record)}
                    >
                      Xóa
                    </button>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      record.enabled
                        ? 'bg-vivugo-mint-50 text-vivugo-mint-700'
                        : 'bg-vivugo-neutral-100 text-vivugo-neutral-500'
                    }`}
                  >
                    {record.enabled ? 'Enabled' : 'Disabled'}
                  </span>
                  {test && (
                    <span
                      className={`text-xs font-medium ${
                        test.ok ? 'text-vivugo-mint-700' : 'text-vivugo-red-700'
                      }`}
                    >
                      {test.ok ? '✓' : '✕'} {test.message} ({test.latencyMs} ms)
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
