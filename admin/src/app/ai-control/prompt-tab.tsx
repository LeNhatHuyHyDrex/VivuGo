'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowCounterClockwise, BookOpen, FloppyDisk, PencilSimple, Plus, ShieldCheck, Sliders, Trash, Robot, ChatCircleText } from '@phosphor-icons/react';
import { apiClient } from '@/lib/api-client';
import { Toggle } from '@/components/ui/admin-ui';
import { describeError, type FeatureConfig, type FeatureKey, type Hub, type KnowledgeBlock } from './types';

interface Props {
  hub: Hub;
  feature: FeatureKey;
  setFeature: (key: FeatureKey) => void;
  reload: () => Promise<void>;
  notify: (message: string) => void;
  fail: (message: string) => void;
}

const tokens = (text: string) => Math.ceil(text.length / 4);

function SectionTitle({ n, title, subtitle, right }: { n: string; title: string; subtitle: string; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-vivugo-mint-600 text-xs font-black text-white">{n}</span>
        <div>
          <h3 className="text-base font-extrabold text-vivugo-neutral-900">{title}</h3>
          <p className="text-xs text-vivugo-neutral-500">{subtitle}</p>
        </div>
      </div>
      {right}
    </div>
  );
}

export default function PromptTab({ hub, feature, setFeature, reload, notify, fail }: Props) {
  const modelFeatures = hub.features.filter((f) => f.kind !== 'RULES');
  const current = modelFeatures.find((f) => f.key === feature) ?? modelFeatures[0];
  const [draft, setDraft] = useState<FeatureConfig>(current.config);
  const [saving, setSaving] = useState(false);
  const [kbFilter, setKbFilter] = useState<'all' | 'on' | 'off'>('all');
  const [editing, setEditing] = useState<KnowledgeBlock | null>(null);
  const [phrases, setPhrases] = useState(current.config.blockedPhrases.join('\n'));
  const [site, setSite] = useState<{ chatbotGreeting: string; noDataFallbackMessage: string } | null>(null);

  useEffect(() => {
    setDraft(current.config);
    setPhrases(current.config.blockedPhrases.join('\n'));
    setEditing(null);
  }, [current.key, current.config]);

  useEffect(() => {
    if (current.key !== 'chatbot.web') return;
    apiClient
      .get<{ data: { chatbotGreeting: string; noDataFallbackMessage: string } }>('/settings/website')
      .then((res) => setSite({ chatbotGreeting: res.data.chatbotGreeting, noDataFallbackMessage: res.data.noDataFallbackMessage }))
      .catch(() => setSite(null));
  }, [current.key]);

  const save = async (body: Partial<FeatureConfig>, done: string) => {
    setSaving(true);
    try {
      await apiClient.patch(`/ai/control/features/${current.key}`, body);
      await reload();
      notify(done);
    } catch (caught) {
      fail(describeError(caught, 'Không lưu được.'));
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    if (!window.confirm('Khôi phục prompt, kiến thức và giới hạn về mặc định của hệ thống? Lựa chọn mô hình được giữ nguyên.')) return;
    setSaving(true);
    try {
      await apiClient.post(`/ai/control/features/${current.key}/reset`);
      await reload();
      notify('Đã khôi phục mặc định.');
    } catch (caught) {
      fail(describeError(caught, 'Không khôi phục được.'));
    } finally {
      setSaving(false);
    }
  };

  const saveKnowledge = (knowledge: KnowledgeBlock[], done: string) => {
    setDraft((d) => ({ ...d, knowledge }));
    void save({ knowledge }, done);
  };

  const blocks = draft.knowledge;
  const visible = useMemo(() => blocks.filter((b) => (kbFilter === 'all' ? true : kbFilter === 'on' ? b.enabled : !b.enabled)), [blocks, kbFilter]);
  const activeBlocks = blocks.filter((b) => b.enabled).length;
  const promptDirty = draft.systemPrompt !== current.config.systemPrompt;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {modelFeatures.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFeature(f.key)}
            className={`rounded-2xl border px-4 py-2.5 text-sm font-bold transition ${f.key === current.key ? 'border-vivugo-purple-300 bg-vivugo-purple-50 text-vivugo-purple-700 shadow-sm' : 'border-vivugo-neutral-200 bg-white text-vivugo-neutral-600 hover:border-vivugo-neutral-300'}`}
          >
            {f.name}
          </button>
        ))}
      </div>

      <div className="card flex flex-wrap items-center gap-2 p-4 text-xs font-semibold">
        <span className="mr-1 text-vivugo-neutral-500">Prompt gửi cho AI:</span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-vivugo-neutral-200 bg-white px-3 py-1.5 text-vivugo-neutral-700"><ShieldCheck size={14} className="text-vivugo-mint-600" /> Quy tắc an toàn của hệ thống</span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-vivugo-mint-200 bg-vivugo-mint-50 px-3 py-1.5 text-vivugo-mint-700"><Robot size={14} /> 1. Cách AI cư xử</span>
        {current.supports.knowledge && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-vivugo-sky-200 bg-vivugo-sky-50 px-3 py-1.5 text-vivugo-sky-700"><BookOpen size={14} /> 2. Kiến thức ({activeBlocks} khối đang bật)</span>
        )}
        {current.key === 'chatbot.web' && <span className="inline-flex items-center gap-1.5 rounded-full border border-vivugo-amber-200 bg-vivugo-amber-50 px-3 py-1.5 text-vivugo-amber-700">+ danh sách địa điểm thật tìm được</span>}
        {current.key === 'ai.planner' && <span className="inline-flex items-center gap-1.5 rounded-full border border-vivugo-amber-200 bg-vivugo-amber-50 px-3 py-1.5 text-vivugo-amber-700">+ định dạng JSON bắt buộc (cố định)</span>}
      </div>

      <section className="card p-6 sm:p-7">
        <SectionTitle
          n="1"
          title="Cách AI cư xử"
          subtitle="Vai trò, giọng điệu, cách xưng hô và quy tắc trả lời của tính năng này."
          right={<span className="badge badge-slate">~{tokens(draft.systemPrompt)} tokens</span>}
        />
        <p className="mb-2 text-xs font-bold text-vivugo-mint-700">Prompt nền — {current.name}</p>
        <textarea
          className="code-area min-h-[260px]"
          value={draft.systemPrompt}
          onChange={(e) => setDraft((d) => ({ ...d, systemPrompt: e.target.value }))}
          spellCheck={false}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-vivugo-neutral-400">
            {current.key === 'ai.planner'
              ? '* Hệ thống luôn tự thêm định dạng JSON đầu ra và tự kiểm tra lại mọi địa điểm, giờ và giá — prompt không thể làm lịch trình bịa dữ liệu.'
              : '* AI chỉ được dùng dữ liệu thật do hệ thống cung cấp; prompt không mở được quyền truy cập dữ liệu khác.'}
          </p>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary text-xs" onClick={() => void reset()} disabled={saving}>
              <ArrowCounterClockwise size={14} /> Khôi phục mặc định
            </button>
            <button type="button" className="btn-primary text-xs" onClick={() => void save({ systemPrompt: draft.systemPrompt }, 'Đã lưu prompt nền.')} disabled={saving || !promptDirty}>
              <FloppyDisk size={14} /> Lưu prompt nền
            </button>
          </div>
        </div>
      </section>

      {current.supports.knowledge && (
        <section className="card p-6 sm:p-7">
          <SectionTitle
            n="2"
            title="Kiến thức bổ sung"
            subtitle="Các khối thông tin AI được dùng để trả lời, nộp theo thứ tự từ trên xuống. Tắt khối nào thì AI không thấy khối đó."
            right={
              <button type="button" className="btn-primary text-xs" onClick={() => setEditing({ id: '', title: '', content: '', enabled: true })}>
                <Plus size={14} weight="bold" /> Thêm khối kiến thức
              </button>
            }
          />
          <div className="seg mb-4">
            {([['all', `Tất cả (${blocks.length})`], ['on', `Đang dùng (${activeBlocks})`], ['off', `Đang tắt (${blocks.length - activeBlocks})`]] as const).map(([id, label]) => (
              <button key={id} type="button" className="seg-item" aria-pressed={kbFilter === id} onClick={() => setKbFilter(id)}>{label}</button>
            ))}
          </div>

          {editing && (
            <div className="mb-4 space-y-3 rounded-2xl border border-vivugo-purple-200 bg-vivugo-purple-50/40 p-4">
              <input className="input-field" placeholder="Tiêu đề, ví dụ: Chính sách hủy phòng" value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              <textarea className="code-area min-h-[140px]" placeholder="Nội dung AI cần biết…" value={editing.content} onChange={(e) => setEditing({ ...editing, content: e.target.value })} />
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-secondary text-xs" onClick={() => setEditing(null)}>Hủy</button>
                <button
                  type="button"
                  className="btn-violet text-xs"
                  disabled={!editing.content.trim() || saving}
                  onClick={() => {
                    const next = editing.id
                      ? blocks.map((b) => (b.id === editing.id ? editing : b))
                      : [...blocks, { ...editing, id: `kb_${Date.now().toString(36)}` }];
                    setEditing(null);
                    saveKnowledge(next, editing.id ? 'Đã cập nhật khối kiến thức.' : 'Đã thêm khối kiến thức.');
                  }}
                >
                  <FloppyDisk size={14} /> Lưu khối
                </button>
              </div>
            </div>
          )}

          {visible.length === 0 && !editing ? (
            <p className="rounded-2xl border border-dashed border-vivugo-neutral-300 p-8 text-center text-sm text-vivugo-neutral-500">
              Chưa có khối kiến thức nào. Thêm giờ làm việc, kênh liên hệ, chính sách… để AI trả lời đúng thông tin của VivuGo.
            </p>
          ) : (
            <ul className="space-y-3">
              {visible.map((block) => (
                <li key={block.id} className="rounded-2xl border border-vivugo-neutral-200 p-4">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${block.enabled ? 'bg-vivugo-mint-500' : 'bg-vivugo-neutral-300'}`} />
                    <p className="min-w-[120px] flex-1 truncate text-sm font-bold text-vivugo-neutral-900">{block.title}</p>
                    <div className="flex items-center gap-2">
                      <span className="badge badge-slate">~{tokens(block.content)} tokens</span>
                      <Toggle checked={block.enabled} label={`Bật/tắt ${block.title}`} onChange={(enabled) => saveKnowledge(blocks.map((b) => (b.id === block.id ? { ...b, enabled } : b)), enabled ? 'Đã bật khối.' : 'Đã tắt khối.')} />
                      <button type="button" className="btn-icon h-8 w-8" aria-label="Sửa" onClick={() => setEditing(block)}><PencilSimple size={14} /></button>
                      <button
                        type="button"
                        className="btn-icon danger h-8 w-8"
                        aria-label="Xóa"
                        onClick={() => window.confirm(`Xóa khối "${block.title}"?`) && saveKnowledge(blocks.filter((b) => b.id !== block.id), 'Đã xóa khối.')}
                      >
                        <Trash size={14} />
                      </button>
                    </div>
                  </div>
                  <pre className="mt-3 line-clamp-4 max-h-28 overflow-hidden whitespace-pre-wrap rounded-xl bg-vivugo-neutral-50 p-3 font-mono text-xs text-vivugo-neutral-600">{block.content}</pre>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="card p-6 sm:p-7">
        <SectionTitle n={current.supports.knowledge ? '3' : '2'} title="Giới hạn & an toàn" subtitle="Kiểm soát đầu vào và đầu ra của mô hình cho tính năng này." right={<Sliders size={20} className="text-vivugo-neutral-400" />} />
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <label>
            <span className="field-label">Độ sáng tạo (temperature): {draft.temperature.toFixed(1)}</span>
            <input type="range" min={0} max={1.5} step={0.1} value={draft.temperature} onChange={(e) => setDraft((d) => ({ ...d, temperature: Number(e.target.value) }))} className="w-full accent-[#0F9D94]" />
            <span className="field-hint">Thấp = bám sát dữ liệu, cao = diễn đạt đa dạng hơn.</span>
          </label>
          <label>
            <span className="field-label">Tối đa token mỗi câu trả lời</span>
            <input type="number" className="input-field" min={50} max={8192} value={draft.maxTokens} onChange={(e) => setDraft((d) => ({ ...d, maxTokens: Number(e.target.value) }))} />
            <span className="field-hint">Giới hạn độ dài đầu ra (và chi phí).</span>
          </label>
          <label>
            <span className="field-label">Thời gian chờ tối đa (giây)</span>
            <input type="number" className="input-field" min={3} max={120} value={Math.round(draft.timeoutMs / 1000)} onChange={(e) => setDraft((d) => ({ ...d, timeoutMs: Number(e.target.value) * 1000 }))} />
            <span className="field-hint">Quá thời gian thì web dùng chế độ dự phòng.</span>
          </label>
          <label>
            <span className="field-label">Độ dài đầu vào tối đa (ký tự)</span>
            <input type="number" className="input-field" min={100} max={20000} value={draft.maxInputChars} onChange={(e) => setDraft((d) => ({ ...d, maxInputChars: Number(e.target.value) }))} />
            <span className="field-hint">Phần dài hơn sẽ bị cắt trước khi gửi.</span>
          </label>
          {current.supports.history && (
            <label>
              <span className="field-label">Số lượt hội thoại nhớ</span>
              <input type="number" className="input-field" min={0} max={20} value={draft.historyTurns} onChange={(e) => setDraft((d) => ({ ...d, historyTurns: Number(e.target.value) }))} />
              <span className="field-hint">Số tin nhắn trước đó gửi kèm câu hỏi.</span>
            </label>
          )}
          <label className="md:col-span-2 xl:col-span-1">
            <span className="field-label">Cụm từ bị chặn (mỗi dòng một cụm)</span>
            <textarea className="input-field min-h-[96px]" value={phrases} onChange={(e) => setPhrases(e.target.value)} placeholder={'mật khẩu\nsố thẻ'} />
            <span className="field-hint">Câu hỏi chứa cụm này bị từ chối, không gửi tới mô hình.</span>
          </label>
        </div>
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            className="btn-primary text-xs"
            disabled={saving}
            onClick={() =>
              void save(
                {
                  temperature: draft.temperature,
                  maxTokens: draft.maxTokens,
                  timeoutMs: draft.timeoutMs,
                  maxInputChars: draft.maxInputChars,
                  historyTurns: draft.historyTurns,
                  blockedPhrases: phrases.split('\n').map((p) => p.trim()).filter(Boolean),
                },
                'Đã lưu giới hạn & an toàn.'
              )
            }
          >
            <FloppyDisk size={14} /> Lưu giới hạn
          </button>
        </div>
      </section>

      {current.key === 'chatbot.web' && site && (
        <section className="card p-6 sm:p-7">
          <SectionTitle n="★" title="Lời chào & câu trả lời dự phòng" subtitle="Hiển thị trong khung chat trên web (dùng chung với Cài đặt website)." right={<ChatCircleText size={20} className="text-vivugo-neutral-400" />} />
          <div className="grid gap-5 md:grid-cols-2">
            <label>
              <span className="field-label">Lời chào khi mở chat</span>
              <textarea className="input-field min-h-[90px]" value={site.chatbotGreeting} onChange={(e) => setSite({ ...site, chatbotGreeting: e.target.value })} />
            </label>
            <label>
              <span className="field-label">Câu trả lời khi thiếu dữ liệu</span>
              <textarea className="input-field min-h-[90px]" value={site.noDataFallbackMessage} onChange={(e) => setSite({ ...site, noDataFallbackMessage: e.target.value })} />
            </label>
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              className="btn-primary text-xs"
              onClick={async () => {
                try {
                  await apiClient.patch('/settings/website', site);
                  notify('Đã lưu lời chào chatbot.');
                } catch (caught) {
                  fail(describeError(caught, 'Không lưu được lời chào.'));
                }
              }}
            >
              <FloppyDisk size={14} /> Lưu lời chào
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
