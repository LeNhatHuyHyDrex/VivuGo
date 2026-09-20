'use client';

import { useMemo, useState } from 'react';

type Tool = { tool: string; enabled: boolean; allowedActors: string[]; timeoutMs: number; maxRetries: number; schemaVersion: string };
const tools: Tool[] = [
  { tool: 'catalog.search', enabled: true, allowedActors: ['ai-planner', 'admin'], timeoutMs: 1500, maxRetries: 1, schemaVersion: 'catalog-search.v1' },
  { tool: 'catalog.get', enabled: true, allowedActors: ['ai-planner', 'admin'], timeoutMs: 1200, maxRetries: 1, schemaVersion: 'catalog-get.v1' },
  { tool: 'weather.get', enabled: true, allowedActors: ['ai-planner', 'admin'], timeoutMs: 2500, maxRetries: 1, schemaVersion: 'weather.v1' },
  { tool: 'availability.get', enabled: false, allowedActors: ['admin'], timeoutMs: 1500, maxRetries: 0, schemaVersion: 'availability.v1' },
  { tool: 'ranking.score', enabled: true, allowedActors: ['ai-planner', 'admin'], timeoutMs: 900, maxRetries: 0, schemaVersion: 'ranking.v1' },
];

export default function AiControlPage() {
  const [selectedTool, setSelectedTool] = useState('catalog.search');
  const [notice, setNotice] = useState('');
  const selected = useMemo(() => tools.find((tool) => tool.tool === selectedTool) ?? tools[0], [selectedTool]);
  function runPlayground() { setNotice(selected.enabled ? `Request đã được trace với ${selected.schemaVersion}. Secret chỉ được tham chiếu ở backend.` : 'Request bị chặn: tool đang tắt trong safety policy.'); }

  return <div className="space-y-6">
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div><p className="text-xs font-semibold tracking-[0.16em] text-vivugo-purple-600">AC-12 · AI CONTROL CENTER</p><h1 className="mt-2 text-3xl font-bold text-vivugo-neutral-900">AI vận hành có kiểm soát</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-vivugo-neutral-500">Một nơi để nhìn thấy model, prompt, quyền tool và tín hiệu chất lượng — không phơi raw key, không cho LLM chạm database.</p></div>
      <div className="rounded-2xl border border-vivugo-purple-200 bg-vivugo-purple-50 px-4 py-3 text-sm text-vivugo-purple-800"><strong>Safety posture</strong><br />Grounded · redacted · auditable</div>
    </header>

    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="AI metrics">
      {[['Requests / 24h', '42', '↑ 12%'], ['Success rate', '92.9%', '39 / 42'], ['Validation failures', '3', 'review queue'], ['Avg latency', '486 ms', 'within budget']].map(([label, value, meta]) => <div className="card p-5" key={label}><p className="text-sm text-vivugo-neutral-500">{label}</p><p className="mt-2 text-3xl font-bold text-vivugo-neutral-900">{value}</p><p className="mt-2 text-xs font-medium text-vivugo-teal-700">{meta}</p></div>)}
    </section>

    <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
      <section className="card" aria-labelledby="providers-heading"><div className="border-b border-vivugo-neutral-200 p-5"><h2 id="providers-heading" className="font-semibold text-vivugo-neutral-900">Provider & prompt registry</h2><p className="mt-1 text-sm text-vivugo-neutral-500">Chỉ hiển thị reference và phiên bản đang active.</p></div><div className="space-y-4 p-5"><div className="rounded-xl border border-vivugo-neutral-200 bg-vivugo-neutral-50 p-4"><div className="flex items-center justify-between"><div><p className="font-semibold text-vivugo-neutral-900">MOCK · mock-grounded-v1</p><p className="mt-1 text-xs text-vivugo-neutral-500">Secret reference: <code>AI_MOCK_SECRET</code></p></div><span className="rounded-full bg-vivugo-mint-50 px-2.5 py-1 text-xs font-semibold text-vivugo-mint-700">Enabled</span></div></div><div className="rounded-xl border border-vivugo-purple-200 bg-vivugo-purple-50 p-4"><div className="flex items-center justify-between"><div><p className="font-semibold text-vivugo-purple-900">planner.system · v3</p><p className="mt-1 text-xs text-vivugo-purple-800">Active · rollback available · no raw prompt inputs stored</p></div><button className="btn-secondary bg-white text-xs" type="button" onClick={() => setNotice('Prompt v3 đang active; rollback phải đi qua audit approval.')}>Review version</button></div></div></div></section>

      <section className="card" aria-labelledby="playground-heading"><div className="border-b border-vivugo-neutral-200 p-5"><h2 id="playground-heading" className="font-semibold text-vivugo-neutral-900">Controlled playground</h2><p className="mt-1 text-sm text-vivugo-neutral-500">Test request có trace; dữ liệu nhạy cảm được redaction.</p></div><div className="space-y-4 p-5"><label className="block text-sm font-medium text-vivugo-neutral-700" htmlFor="tool">Tool<select id="tool" className="input-field mt-2" value={selectedTool} onChange={(event) => setSelectedTool(event.target.value)}>{tools.map((tool) => <option key={tool.tool} value={tool.tool}>{tool.tool} · {tool.enabled ? 'enabled' : 'disabled'}</option>)}</select></label><div className="rounded-xl bg-vivugo-neutral-900 p-4 text-xs text-white"><p className="text-vivugo-neutral-400">Request preview</p><pre className="mt-2 overflow-auto">{JSON.stringify({ tool: selected.tool, actor: 'admin', input: { city: 'Đà Nẵng', budgetMinor: '[REDACTED]' } }, null, 2)}</pre></div><button className="btn-primary w-full" type="button" onClick={runPlayground}>Run traceable request</button>{notice && <p role="status" className="rounded-lg bg-vivugo-teal-50 p-3 text-sm text-vivugo-teal-800">{notice}</p>}</div></section>
    </div>

    <section className="card" aria-labelledby="policy-heading"><div className="border-b border-vivugo-neutral-200 p-5"><h2 id="policy-heading" className="font-semibold text-vivugo-neutral-900">Tool permissions & safety policy</h2><p className="mt-1 text-sm text-vivugo-neutral-500">Availability đang tắt vì adapter persistence chưa đủ điều kiện demo.</p></div><div className="divide-y divide-vivugo-neutral-200">{tools.map((tool) => <div className="grid gap-3 p-4 sm:grid-cols-[1.3fr_0.8fr_0.8fr_1fr] sm:items-center" key={tool.tool}><div><p className="font-medium text-vivugo-neutral-900">{tool.tool}</p><p className="text-xs text-vivugo-neutral-500">{tool.schemaVersion}</p></div><span className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${tool.enabled ? 'bg-vivugo-mint-50 text-vivugo-mint-700' : 'bg-vivugo-amber-50 text-vivugo-amber-700'}`}>{tool.enabled ? 'Enabled' : 'Disabled'}</span><span className="text-sm text-vivugo-neutral-600">{tool.timeoutMs} ms timeout</span><span className="text-sm text-vivugo-neutral-500">{tool.allowedActors.join(', ')} · {tool.maxRetries} retry</span></div>)}</div></section>
  </div>;
}
