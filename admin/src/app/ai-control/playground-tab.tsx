'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowsClockwise, PaperPlaneRight, Robot, TerminalWindow } from '@phosphor-icons/react';
import { apiClient } from '@/lib/api-client';
import { describeError, fmt, STATUS_LABEL, type FeatureKey, type Hub, type CallLog } from './types';

interface Props {
  hub: Hub;
  feature: FeatureKey;
  setFeature: (key: FeatureKey) => void;
}

type Meta = { status: CallLog['status']; model?: string; latencyMs: number; usage?: { promptTokens: number; completionTokens: number; estimated: boolean }; error?: string; grounded: number } | null;
type Message = { role: 'user' | 'assistant'; content: string; at: string; meta?: Meta; sources?: Array<{ name: string }> };

const SAMPLE: Record<FeatureKey, string> = {
  'chatbot.web': 'Đà Nẵng có quán hải sản nào ngon gần biển không?',
  'ai.planner': 'Gợi ý cách nhóm các địa điểm ven biển Đà Nẵng trong 2 ngày.',
  'plan.review_budget': 'Tổng ước tính: 6.500.000 VND, ngân sách 5.000.000 VND, lưu trú 60%.',
  'plan.suggest_replacements': '',
  'plan.estimate_price': '',
  'personalization.ranker': '',
};

export default function PlaygroundTab({ hub, feature, setFeature }: Props) {
  const modelFeatures = hub.features.filter((f) => f.kind !== 'RULES');
  const current = modelFeatures.find((f) => f.key === feature) ?? modelFeatures[0];
  const [preview, setPreview] = useState<{ system: string; estimatedTokens: number; knowledgeBlocks: number } | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages([]);
    setText(SAMPLE[current.key]);
    apiClient
      .get<{ data: { system: string; estimatedTokens: number; knowledgeBlocks: number } }>(`/ai/control/features/${current.key}/preview`)
      .then((res) => setPreview(res.data))
      .catch((caught) => setError(describeError(caught, 'Không tải được prompt.')));
  }, [current.key]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages]);

  const send = async () => {
    const message = text.trim();
    if (!message || busy) return;
    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((m) => [...m, { role: 'user', content: message, at: new Date().toISOString() }]);
    setText('');
    setBusy(true);
    setError('');
    try {
      const res = await apiClient.post<{ data: { reply: string; sources: Array<{ name: string }>; meta: Meta } }>(`/ai/control/features/${current.key}/try`, { message, history });
      setMessages((m) => [...m, { role: 'assistant', content: res.data.reply, at: new Date().toISOString(), meta: res.data.meta, sources: res.data.sources }]);
    } catch (caught) {
      setError(describeError(caught, 'Gọi thử thất bại.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {modelFeatures.map((f) => (
          <button key={f.key} type="button" onClick={() => setFeature(f.key)} className={`rounded-2xl border px-4 py-2.5 text-sm font-bold transition ${f.key === current.key ? 'border-vivugo-purple-300 bg-vivugo-purple-50 text-vivugo-purple-700' : 'border-vivugo-neutral-200 bg-white text-vivugo-neutral-600'}`}>
            {f.name}
          </button>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="card flex min-w-0 flex-col p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-vivugo-neutral-900"><TerminalWindow size={18} className="text-vivugo-mint-600" /> Prompt AI thực sự nhận</h3>
            {preview && <span className="badge badge-green">~{fmt(preview.estimatedTokens)} tokens ước tính</span>}
          </div>
          <pre className="code-dark h-[520px] overflow-auto whitespace-pre-wrap break-words">{preview ? preview.system : 'Đang tải…'}</pre>
          <p className="mt-2 text-xs text-vivugo-neutral-400">
            {current.key === 'chatbot.web' ? 'Mỗi câu hỏi còn kèm danh sách địa điểm thật tìm được trong catalog.' : current.key === 'ai.planner' ? 'Khi chạy thật, hệ thống thêm danh sách chỗ ở/địa điểm/quán ăn và định dạng JSON bắt buộc.' : 'Khi chạy thật, hệ thống gửi các con số đã tính sẵn.'}
          </p>
        </section>

        <section className="card flex h-[620px] min-w-0 flex-col p-0">
          <div className="flex items-center justify-between gap-2 border-b border-vivugo-neutral-100 px-5 py-4">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Robot size={18} className="shrink-0 text-vivugo-mint-600" />
              <h3 className="text-sm font-extrabold text-vivugo-neutral-900">Thử trực tiếp</h3>
              {current.effectiveProvider && <span className="badge badge-green max-w-full truncate normal-case tracking-normal">Model: {current.effectiveProvider.model}</span>}
            </div>
            <button type="button" className="btn-icon h-8 w-8 shrink-0" onClick={() => setMessages([])} aria-label="Làm mới hội thoại"><ArrowsClockwise size={14} /></button>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {messages.length === 0 && (
              <p className="rounded-2xl bg-vivugo-neutral-50 p-4 text-sm text-vivugo-neutral-500">
                Lệnh thử đi qua đúng đường mà web dùng (cùng prompt, model và giới hạn) và được ghi vào lịch sử với nguồn “Playground”.
              </p>
            )}
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] ${m.role === 'user' ? 'rounded-2xl rounded-br-md bg-vivugo-sky-700 px-4 py-2.5 text-sm text-white' : 'rounded-2xl rounded-bl-md border border-vivugo-neutral-200 bg-white px-4 py-3 text-sm text-vivugo-neutral-800'}`}>
                  <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  {m.sources && m.sources.length > 0 && <p className="mt-2 text-xs text-vivugo-neutral-500">Nguồn: {m.sources.map((s) => s.name).join(', ')}</p>}
                  {m.meta && (
                    <div className="mt-2 flex flex-wrap gap-1.5 border-t border-vivugo-neutral-100 pt-2">
                      <span className={`badge ${STATUS_LABEL[m.meta.status]?.badge ?? 'badge-slate'}`}>{STATUS_LABEL[m.meta.status]?.text ?? m.meta.status}</span>
                      {m.meta.model && <span className="badge badge-slate normal-case">{m.meta.model}</span>}
                      {m.meta.usage && <span className="badge badge-violet normal-case">{m.meta.usage.promptTokens} vào · {m.meta.usage.completionTokens} ra{m.meta.usage.estimated ? ' (ước tính)' : ''}</span>}
                      <span className="badge badge-sky normal-case">{(m.meta.latencyMs / 1000).toFixed(1)}s</span>
                      {m.meta.error && <span className="badge badge-red normal-case">{m.meta.error}</span>}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy && <p className="text-xs font-semibold text-vivugo-neutral-400">AI đang trả lời…</p>}
            <div ref={endRef} />
          </div>
          {error && <p className="alert alert-error mx-5 mb-2">{error}</p>}
          <div className="flex gap-2 border-t border-vivugo-neutral-100 p-4">
            <input
              className="input-field"
              placeholder="Nhập câu hỏi thử nghiệm…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && void send()}
            />
            <button type="button" className="btn-primary px-4" onClick={() => void send()} disabled={busy || !text.trim()} aria-label="Gửi">
              <PaperPlaneRight size={16} weight="fill" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
