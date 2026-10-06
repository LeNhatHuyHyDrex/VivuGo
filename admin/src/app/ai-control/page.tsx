'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { describeAiControlError } from './describe-error';
import { ProvidersSection } from './providers-section';
import { FeatureAssignmentsSection } from './feature-assignments-section';

type AiProvider = 'OPENAI' | 'ANTHROPIC' | 'GOOGLE' | 'MOCK';
type PromptStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

type AiProviderConfig = {
  id: string;
  provider: AiProvider;
  modelRef: string;
  secretRef: string;
  enabled: boolean;
  maxTokens: number;
  temperature: number;
  updatedAt: string;
};

type PromptVersion = {
  id: string;
  key: string;
  version: number;
  status: PromptStatus;
  template: string;
  safetyNotes: string[];
  createdAt: string;
  activatedAt?: string;
};

type AiToolPolicy = {
  tool: string;
  enabled: boolean;
  allowedActors: string[];
  timeoutMs: number;
  maxRetries: number;
  schemaVersion: string;
};

type AiMetricSnapshot = {
  window: string;
  requests: number;
  succeeded: number;
  validationFailures: number;
  averageLatencyMs: number;
  estimatedCostMinor: number;
  currency: string;
};

type AiControlSnapshot = {
  providers: AiProviderConfig[];
  prompts: PromptVersion[];
  toolPolicies: AiToolPolicy[];
  metrics: AiMetricSnapshot;
};

type PlaygroundResponse = {
  traceId: string;
  promptVersion: number;
  tool: string;
  status: 'SUCCEEDED' | 'BLOCKED';
  redactedInput: Record<string, unknown>;
  message: string;
  latencyMs: number;
};

const ENDPOINT = '/ai/control';
const DEFAULT_INPUT = JSON.stringify({ city: 'Đà Nẵng', budgetBucket: 'MID' }, null, 2);

const TABS = [
  { key: 'overview', label: 'Tổng quan' },
  { key: 'providers', label: 'Providers' },
  { key: 'assignments', label: 'Gán tính năng' },
  { key: 'playground', label: 'Playground & Policy' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

function describeError(caught: unknown, fallback: string): string {
  return describeAiControlError(caught, fallback);
}

function formatCost(metrics: AiMetricSnapshot): string {
  const amount = new Intl.NumberFormat('vi-VN').format(metrics.estimatedCostMinor);
  return `${amount} ${metrics.currency}`;
}

/** Playground input must be a JSON object; anything else is rejected before the request. */
function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export default function AiControlPage() {
  const [snapshot, setSnapshot] = useState<AiControlSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [promptKey, setPromptKey] = useState('');
  const [tool, setTool] = useState('');
  const [input, setInput] = useState(DEFAULT_INPUT);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<PlaygroundResponse | null>(null);
  const [tab, setTab] = useState<TabKey>('overview');

  const showNotice = useCallback((message: string) => setNotice(message), []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get<{ data: AiControlSnapshot }>(ENDPOINT);
      setSnapshot(response.data);
    } catch (caught) {
      setSnapshot(null);
      setError(describeError(caught, 'Không thể tải cấu hình AI Control.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activePrompt = useMemo(
    () => snapshot?.prompts.find((item) => item.status === 'ACTIVE') ?? null,
    [snapshot]
  );

  // Keep the playground selects pointed at a valid prompt/tool as data arrives.
  useEffect(() => {
    if (!snapshot) return;
    setPromptKey((current) => {
      if (current && snapshot.prompts.some((item) => item.key === current)) return current;
      return activePrompt?.key ?? snapshot.prompts[0]?.key ?? '';
    });
    setTool((current) => {
      if (current && snapshot.toolPolicies.some((item) => item.tool === current)) return current;
      return snapshot.toolPolicies.find((item) => item.enabled)?.tool ?? snapshot.toolPolicies[0]?.tool ?? '';
    });
  }, [snapshot, activePrompt]);

  async function activatePrompt(key: string, version: number) {
    setBusyKey(`${key}:${version}`);
    setNotice('');
    setError('');
    try {
      await apiClient.post(`${ENDPOINT}/prompts/${encodeURIComponent(key)}/${version}/activate`);
      setNotice(`Đã kích hoạt prompt ${key} v${version}. Thay đổi được ghi audit ở backend.`);
      await load();
    } catch (caught) {
      setError(describeError(caught, 'Không thể kích hoạt prompt.'));
    } finally {
      setBusyKey(null);
    }
  }

  async function runPlayground() {
    if (!snapshot) return;
    setRunning(true);
    setResult(null);
    setError('');
    setNotice('');

    const parsedInput = parseJsonObject(input);
    if (!parsedInput) {
      setError('Input playground phải là một JSON object hợp lệ.');
      setRunning(false);
      return;
    }

    try {
      const response = await apiClient.post<{ data: PlaygroundResponse }>(
        `${ENDPOINT}/playground`,
        { promptKey, tool, input: parsedInput }
      );
      setResult(response.data);
    } catch (caught) {
      setError(describeError(caught, 'Không thể chạy playground.'));
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-vivugo-purple-600">
            AC-12 · AI CONTROL CENTER
          </p>
          <h1 className="mt-2 text-3xl font-bold text-vivugo-neutral-900">
            AI vận hành có kiểm soát
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-vivugo-neutral-500">
            Model, prompt, quyền tool và tín hiệu chất lượng được đọc trực tiếp từ backend — không
            phơi raw key, không cho LLM chạm database.
          </p>
        </div>
        <div className="rounded-2xl border border-vivugo-purple-200 bg-vivugo-purple-50 px-4 py-3 text-sm text-vivugo-purple-800">
          <strong>Safety posture</strong>
          <br />
          Grounded · redacted · auditable
        </div>
      </header>

      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn-secondary text-sm" disabled={loading} onClick={() => void load()}>
          {loading ? 'Đang tải…' : 'Tải lại snapshot'}
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
          <p>{error}</p>
          <button type="button" className="btn-secondary mt-3 text-sm" onClick={() => void load()}>
            Thử lại
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className="rounded-xl bg-vivugo-mint-50 p-4 text-sm text-vivugo-mint-700">
          {notice}
        </p>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Tab AI Control">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => setTab(item.key)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              tab === item.key
                ? 'bg-vivugo-purple-600 text-white'
                : 'border border-vivugo-neutral-200 bg-white text-vivugo-neutral-600 hover:bg-vivugo-neutral-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading && !snapshot ? (
        <p role="status" className="text-sm text-vivugo-neutral-500">
          Đang tải AI Control snapshot…
        </p>
      ) : !snapshot ? (
        <section className="card p-6 text-center" role="status">
          <h2 className="text-lg font-semibold text-vivugo-neutral-900">
            Chưa có snapshot AI Control
          </h2>
          <p className="mt-2 text-sm text-vivugo-neutral-500">
            Backend chưa trả về provider, prompt hoặc tool policy. Hãy kiểm tra kết nối tới{' '}
            <code className="font-mono text-xs">GET /v1{ENDPOINT}</code>.
          </p>
        </section>
      ) : (
        <>
          {(tab === 'overview' || tab === 'playground') && (
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="AI metrics">
            {[
              { label: 'Requests / 24h', value: String(snapshot.metrics.requests), meta: snapshot.metrics.window },
              {
                label: 'Success rate',
                value:
                  snapshot.metrics.requests > 0
                    ? `${((snapshot.metrics.succeeded / snapshot.metrics.requests) * 100).toFixed(1)}%`
                    : '—',
                meta: `${snapshot.metrics.succeeded} / ${snapshot.metrics.requests}`,
              },
              {
                label: 'Validation failures',
                value: String(snapshot.metrics.validationFailures),
                meta: 'review queue',
              },
              {
                label: 'Avg latency',
                value: `${snapshot.metrics.averageLatencyMs} ms`,
                meta: `Chi phí ước tính ${formatCost(snapshot.metrics)}`,
              },
            ].map((metric) => (
              <div className="card p-5" key={metric.label}>
                <p className="text-sm text-vivugo-neutral-500">{metric.label}</p>
                <p className="mt-2 text-3xl font-bold text-vivugo-neutral-900">{metric.value}</p>
                <p className="mt-2 text-xs font-medium text-vivugo-teal-700">{metric.meta}</p>
              </div>
            ))}
          </section>
          )}

          <div className={`grid gap-6 ${tab === 'playground' ? '' : 'xl:grid-cols-[1.1fr_0.9fr]'}`}>
            <section className="card" aria-labelledby="registry-heading" hidden={tab !== 'overview'}>
              <div className="border-b border-vivugo-neutral-200 p-5">
                <h2 id="registry-heading" className="font-semibold text-vivugo-neutral-900">
                  Provider &amp; prompt registry
                </h2>
                <p className="mt-1 text-sm text-vivugo-neutral-500">
                  Chỉ hiển thị reference và phiên bản đang lưu. Backend không trả giá trị API key.
                </p>
              </div>
              <div className="space-y-4 p-5">
                {snapshot.providers.length === 0 ? (
                  <p className="rounded-xl border border-vivugo-neutral-200 bg-vivugo-neutral-50 p-4 text-sm text-vivugo-neutral-500">
                    Chưa có provider nào được cấu hình.
                  </p>
                ) : (
                  snapshot.providers.map((provider) => (
                    <div
                      key={provider.id}
                      className="rounded-xl border border-vivugo-neutral-200 bg-vivugo-neutral-50 p-4"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-vivugo-neutral-900">
                            {provider.provider} · {provider.modelRef}
                          </p>
                          <p className="mt-1 text-xs text-vivugo-neutral-500">
                            Secret reference: <code>{provider.secretRef}</code> · {provider.maxTokens}{' '}
                            tokens · temp {provider.temperature}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                            provider.enabled
                              ? 'bg-vivugo-mint-50 text-vivugo-mint-700'
                              : 'bg-vivugo-neutral-100 text-vivugo-neutral-500'
                          }`}
                        >
                          {provider.enabled ? 'Enabled' : 'Disabled'}
                        </span>
                      </div>
                    </div>
                  ))
                )}

                <div className="space-y-3">
                  {snapshot.prompts.length === 0 ? (
                    <p className="rounded-xl border border-vivugo-neutral-200 bg-vivugo-neutral-50 p-4 text-sm text-vivugo-neutral-500">
                      Chưa có prompt version nào trong registry.
                    </p>
                  ) : (
                    snapshot.prompts.map((prompt) => {
                      const isActive = prompt.status === 'ACTIVE';
                      return (
                        <div
                          key={prompt.id}
                          className={`rounded-xl border p-4 ${
                            isActive
                              ? 'border-vivugo-purple-200 bg-vivugo-purple-50'
                              : 'border-vivugo-neutral-200 bg-white'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p
                                className={`font-semibold ${
                                  isActive ? 'text-vivugo-purple-900' : 'text-vivugo-neutral-900'
                                }`}
                              >
                                {prompt.key} · v{prompt.version}
                              </p>
                              <p
                                className={`mt-1 text-xs ${
                                  isActive ? 'text-vivugo-purple-800' : 'text-vivugo-neutral-500'
                                }`}
                              >
                                {prompt.status}
                                {isActive && ' · rollback phải đi qua audit approval'}
                                {prompt.activatedAt
                                  ? ` · kích hoạt ${new Date(prompt.activatedAt).toLocaleString('vi-VN')}`
                                  : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              className="btn-secondary text-xs"
                              disabled={isActive || busyKey === `${prompt.key}:${prompt.version}`}
                              onClick={() => void activatePrompt(prompt.key, prompt.version)}
                            >
                              {isActive
                                ? 'Đang active'
                                : busyKey === `${prompt.key}:${prompt.version}`
                                  ? 'Đang kích hoạt…'
                                  : 'Kích hoạt version'}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </section>

            <section className="card" aria-labelledby="playground-heading" hidden={tab !== 'playground'}>
              <div className="border-b border-vivugo-neutral-200 p-5">
                <h2 id="playground-heading" className="font-semibold text-vivugo-neutral-900">
                  Controlled playground
                </h2>
                <p className="mt-1 text-sm text-vivugo-neutral-500">
                  Request có trace; dữ liệu nhạy cảm được redaction ở backend.
                </p>
              </div>
              <div className="space-y-4 p-5">
                <label className="block text-sm font-medium text-vivugo-neutral-700" htmlFor="prompt">
                  Prompt
                  <select
                    id="prompt"
                    className="input-field mt-2"
                    value={promptKey}
                    onChange={(event) => setPromptKey(event.target.value)}
                    disabled={snapshot.prompts.length === 0}
                  >
                    {snapshot.prompts.length === 0 && <option value="">Không có prompt</option>}
                    {snapshot.prompts.map((prompt) => (
                      <option key={prompt.id} value={prompt.key}>
                        {prompt.key} · v{prompt.version} · {prompt.status}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-vivugo-neutral-700" htmlFor="tool">
                  Tool
                  <select
                    id="tool"
                    className="input-field mt-2"
                    value={tool}
                    onChange={(event) => setTool(event.target.value)}
                    disabled={snapshot.toolPolicies.length === 0}
                  >
                    {snapshot.toolPolicies.length === 0 && <option value="">Không có tool</option>}
                    {snapshot.toolPolicies.map((policy) => (
                      <option key={policy.tool} value={policy.tool}>
                        {policy.tool} · {policy.enabled ? 'enabled' : 'disabled'}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-vivugo-neutral-700" htmlFor="input">
                  Input (JSON)
                  <textarea
                    id="input"
                    rows={6}
                    className="input-field mt-2 resize-none font-mono text-xs"
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                  />
                </label>

                <button
                  className="btn-primary w-full"
                  type="button"
                  disabled={running || !promptKey || !tool}
                  onClick={() => void runPlayground()}
                >
                  {running ? 'Đang chạy…' : 'Run traceable request'}
                </button>

                {result && (
                  <div
                    role="status"
                    className="rounded-xl border border-vivugo-neutral-200 bg-vivugo-neutral-50 p-4 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          result.status === 'SUCCEEDED'
                            ? 'bg-vivugo-mint-50 text-vivugo-mint-700'
                            : 'bg-vivugo-amber-50 text-vivugo-amber-700'
                        }`}
                      >
                        {result.status}
                      </span>
                      <span className="font-mono text-xs text-vivugo-neutral-500">
                        {result.traceId}
                      </span>
                    </div>
                    <p className="mt-2 text-vivugo-neutral-700">{result.message}</p>
                    <p className="mt-1 text-xs text-vivugo-neutral-500">
                      tool {result.tool} · prompt v{result.promptVersion} · {result.latencyMs} ms
                    </p>
                    <pre className="mt-3 overflow-auto rounded-lg bg-vivugo-neutral-900 p-3 text-xs text-white">
                      {JSON.stringify(result.redactedInput, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </section>
          </div>

          <section className="card" aria-labelledby="policy-heading" hidden={tab !== 'playground'}>
            <div className="border-b border-vivugo-neutral-200 p-5">
              <h2 id="policy-heading" className="font-semibold text-vivugo-neutral-900">
                Tool permissions &amp; safety policy
              </h2>
              <p className="mt-1 text-sm text-vivugo-neutral-500">
                Tool bị tắt sẽ bị backend chặn trước khi chạm dữ liệu.
              </p>
            </div>
            {snapshot.toolPolicies.length === 0 ? (
              <p className="p-5 text-sm text-vivugo-neutral-500">
                Chưa có tool policy nào được cấu hình.
              </p>
            ) : (
              <div className="divide-y divide-vivugo-neutral-200">
                {snapshot.toolPolicies.map((policy) => (
                  <div
                    className="grid gap-3 p-4 sm:grid-cols-[1.3fr_0.8fr_0.8fr_1fr] sm:items-center"
                    key={policy.tool}
                  >
                    <div>
                      <p className="font-medium text-vivugo-neutral-900">{policy.tool}</p>
                      <p className="text-xs text-vivugo-neutral-500">{policy.schemaVersion}</p>
                    </div>
                    <span
                      className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${
                        policy.enabled
                          ? 'bg-vivugo-mint-50 text-vivugo-mint-700'
                          : 'bg-vivugo-amber-50 text-vivugo-amber-700'
                      }`}
                    >
                      {policy.enabled ? 'Enabled' : 'Disabled'}
                    </span>
                    <span className="text-sm text-vivugo-neutral-600">{policy.timeoutMs} ms timeout</span>
                    <span className="text-sm text-vivugo-neutral-500">
                      {policy.allowedActors.join(', ')} · {policy.maxRetries} retry
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
          {tab === 'providers' && <ProvidersSection onNotify={showNotice} />}
          {tab === 'assignments' && <FeatureAssignmentsSection onNotify={showNotice} />}
        </>
      )}
    </div>
  );
}
