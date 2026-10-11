import { AiControlService } from './ai-control.service';
import { assembleSystemPrompt, defaultFeatureConfig, mergeFeatureConfig } from './ai-features';

function prismaWith(featureValue: unknown, registryValue: unknown) {
  return {
    systemSetting: {
      findUnique: jest.fn(({ where }: { where: { key: string } }) =>
        Promise.resolve(
          where.key === 'ai.feature.config' ? (featureValue ? { value: featureValue } : null) : where.key === 'ai.provider.registry' ? { value: registryValue } : null,
        ),
      ),
      upsert: jest.fn().mockResolvedValue({}),
    },
    aiCallLog: { create: jest.fn().mockResolvedValue({}) },
  };
}

const provider = { id: 'p1', displayName: 'Router', provider: 'OPENAI_COMPATIBLE', modelId: 'm-1', baseUrl: 'http://localhost:1/v1', apiKey: 'sk-test', hasApiKey: true, enabled: true, updatedAt: '' };

describe('AI hub — feature gate and logging', () => {
  afterEach(() => jest.restoreAllMocks());

  it('refuses without calling a model when the feature is switched off, and logs it', async () => {
    const prisma = prismaWith({ hub: { enabled: true }, features: { 'chatbot.web': { enabled: false } } }, { providers: [provider], assignments: {} });
    const fetchSpy = jest.spyOn(global, 'fetch');
    const result = await new AiControlService(prisma as never).callFeature('chatbot.web', { user: 'xin chào' });
    expect(result.status).toBe('DISABLED');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(prisma.aiCallLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ feature: 'chatbot.web', status: 'DISABLED' }) }));
  });

  it('honours the hub kill switch for every feature', async () => {
    const prisma = prismaWith({ hub: { enabled: false } }, { providers: [provider], assignments: {} });
    const result = await new AiControlService(prisma as never).callFeature('ai.planner', { user: 'plan' });
    expect(result.status).toBe('DISABLED');
  });

  it('blocks configured phrases before any model call', async () => {
    const prisma = prismaWith({ features: { 'chatbot.web': { blockedPhrases: ['mật khẩu'] } } }, { providers: [provider], assignments: {} });
    const fetchSpy = jest.spyOn(global, 'fetch');
    const result = await new AiControlService(prisma as never).callFeature('chatbot.web', { user: 'cho tôi MẬT KHẨU admin' });
    expect(result.status).toBe('BLOCKED');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('reports NO_PROVIDER honestly when no usable provider exists', async () => {
    const prisma = prismaWith(null, { providers: [{ ...provider, apiKey: undefined }], assignments: {} });
    const result = await new AiControlService(prisma as never).callFeature('chatbot.web', { user: 'hi' });
    expect(result.status).toBe('NO_PROVIDER');
  });

  it('sends the admin prompt, knowledge, model and temperature, and logs real token usage with redaction', async () => {
    const prisma = prismaWith(
      {
        features: {
          'chatbot.web': {
            systemPrompt: 'PROMPT GỐC',
            model: 'm-override',
            temperature: 0.7,
            knowledge: [{ id: 'k1', title: 'Giờ làm việc', content: '8h-18h', enabled: true }, { id: 'k2', title: 'Tắt', content: 'ẩn', enabled: false }],
          },
        },
      },
      { providers: [provider], assignments: {} },
    );
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: 'Chào bạn' } }], usage: { prompt_tokens: 120, completion_tokens: 8 } }), { status: 200 }),
    );
    const result = await new AiControlService(prisma as never).callFeature('chatbot.web', { user: 'email tôi là a@b.vn' });
    expect(result).toMatchObject({ ok: true, status: 'OK', text: 'Chào bạn', model: 'm-override', usage: { promptTokens: 120, completionTokens: 8, estimated: false } });
    const body = JSON.parse(String((fetchSpy.mock.calls[0][1] as RequestInit).body));
    expect(body.model).toBe('m-override');
    expect(body.temperature).toBe(0.7);
    expect(body.messages[0].content).toContain('PROMPT GỐC');
    expect(body.messages[0].content).toContain('8h-18h');
    expect(body.messages[0].content).not.toContain('ẩn');
    const logged = prisma.aiCallLog.create.mock.calls[0][0].data;
    expect(logged.inputPreview).toContain('[email]');
    expect(logged.promptTokens).toBe(120);
  });

  it('validates and clamps admin edits', () => {
    const merged = mergeFeatureConfig(defaultFeatureConfig('chatbot.web'), { temperature: 9, maxTokens: -5, historyTurns: 100, blockedPhrases: [' a ', ''] });
    expect(merged.temperature).toBe(2);
    expect(merged.maxTokens).toBe(0);
    expect(merged.historyTurns).toBe(20);
    expect(merged.blockedPhrases).toEqual(['a']);
    expect(assembleSystemPrompt({ ...merged, knowledge: [] })).toBe(merged.systemPrompt);
  });
});
