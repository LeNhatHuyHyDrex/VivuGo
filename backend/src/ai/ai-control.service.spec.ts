import { BadRequestException } from '@nestjs/common';
import { AiControlService } from './ai-control.service';

describe('AiControlService', () => {
  it('keeps provider secrets as references only', () => {
    const service = new AiControlService();
    const snapshot = service.snapshot();
    expect(snapshot.providers[0].secretRef).toBe('AI_MOCK_SECRET');
    expect(JSON.stringify(snapshot)).not.toContain('sk-');
  });

  it('activates a prompt version and archives the prior active version', () => {
    const service = new AiControlService();
    const active = service.activatePrompt('planner.system', 3);
    expect(active.status).toBe('ACTIVE');
  });

  it('blocks disabled tools before execution', () => {
    const service = new AiControlService();
    expect(() => service.runPlayground({ promptKey: 'planner.system', tool: 'unknown', input: {} })).toThrow(BadRequestException);
  });

  it('accepts http base URLs only on loopback for custom providers', async () => {
    const service = new AiControlService();
    const created = await service.createProvider({
      displayName: 'Local router',
      provider: 'HTTP_CUSTOM',
      modelId: 'claude',
      baseUrl: 'http://localhost:20128/v1',
      apiKey: 'test-key',
      enabled: true,
    } as never);
    expect(created.baseUrl).toBe('http://localhost:20128/v1');

    await expect(
      service.createProvider({
        displayName: 'Remote http',
        provider: 'HTTP_CUSTOM',
        modelId: 'claude',
        baseUrl: 'http://example.com/v1',
        enabled: true,
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);

    const https = await service.createProvider({
      displayName: 'Remote https',
      provider: 'HTTP_CUSTOM',
      modelId: 'claude',
      baseUrl: 'https://example.com/v1',
      enabled: true,
    } as never);
    expect(https.baseUrl).toBe('https://example.com/v1');
  });

  it('redacts budget-like playground input', () => {
    const service = new AiControlService();
    const result = service.runPlayground({ promptKey: 'planner.system', tool: 'catalog.search', input: { budgetMinor: 5000000, city: 'Đà Nẵng' } });
    expect(result.redactedInput.budgetMinor).toBe('[REDACTED]');
    expect(result.redactedInput.city).toBe('Đà Nẵng');
    expect(result.traceId).toBeTruthy();
  });

  it('rejects a bare usage object as chat content (router echo guard)', async () => {
    const service = new AiControlService();
    const created = await service.createProvider({
      displayName: 'Local router',
      provider: 'HTTP_CUSTOM',
      modelId: 'claude',
      baseUrl: 'http://localhost:20128/v1',
      apiKey: 'test-key',
      enabled: true,
    } as never);
    const usageBody = JSON.stringify({ choices: [{ message: { content: '{"prompt_tokens":92,"completion_tokens":62,"total_tokens":154}' } }] });
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(usageBody, { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );
    try {
      const result = await service.completeChat(created.id, [{ role: 'user', content: 'hi' }], 600, 5_000);
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/usage/i);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

describe('AiControlService — persisted control configuration (system_settings)', () => {
  const prisma = {
    systemSetting: { findUnique: jest.fn(), upsert: jest.fn() },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.systemSetting.upsert.mockResolvedValue({ updatedAt: new Date('2026-09-20T00:00:00.000Z') });
  });

  it('reads the stored snapshot from system_settings', async () => {
    prisma.systemSetting.findUnique.mockResolvedValue({
      value: {
        providers: [
          {
            id: 'provider_openai_v1',
            provider: 'OPENAI',
            modelRef: 'gpt-grounding',
            secretRef: 'AI_OPENAI_KEY',
            enabled: true,
            maxTokens: 4000,
            temperature: 0.1,
            updatedAt: '2026-09-20T00:00:00.000Z',
          },
        ],
        prompts: [
          {
            id: 'prompt_planner_v3',
            key: 'planner.system',
            version: 3,
            status: 'ACTIVE',
            template: 'stored template',
            safetyNotes: [],
            createdAt: '2026-09-20T00:00:00.000Z',
          },
        ],
        toolPolicies: [
          {
            tool: 'catalog.search',
            enabled: false,
            allowedActors: ['admin'],
            timeoutMs: 1500,
            maxRetries: 0,
            schemaVersion: 'catalog-search.v1',
          },
        ],
        metrics: { window: '24H', requests: 7, succeeded: 7, validationFailures: 0, averageLatencyMs: 100, estimatedCostMinor: 10, currency: 'VND' },
      },
    });

    const snapshot = await new AiControlService(prisma as never).snapshotPersisted();

    expect(prisma.systemSetting.findUnique).toHaveBeenCalledWith({ where: { key: 'ai.control.config' } });
    expect(snapshot.providers[0].secretRef).toBe('AI_OPENAI_KEY');
    expect(snapshot.toolPolicies[0].enabled).toBe(false);
    // Metrics are now computed live from ai_call_logs, never read back from a stored snapshot.
    expect(snapshot.metrics.requests).toBe(0);
  });

  it('falls back to the safe defaults when nothing is persisted', async () => {
    prisma.systemSetting.findUnique.mockResolvedValue(null);
    const snapshot = await new AiControlService(prisma as never).snapshotPersisted();
    expect(snapshot.providers[0].secretRef).toBe('AI_MOCK_SECRET');
    expect(snapshot.prompts[0].status).toBe('ACTIVE');
  });

  it('persists a prompt activation and archives the previous active version', async () => {
    prisma.systemSetting.findUnique.mockResolvedValue({
      value: {
        prompts: [
          { id: 'a', key: 'planner.system', version: 2, status: 'ACTIVE', template: 'v2', safetyNotes: [], createdAt: 'x' },
          { id: 'b', key: 'planner.system', version: 3, status: 'DRAFT', template: 'v3', safetyNotes: [], createdAt: 'x' },
        ],
      },
    });

    const service = new AiControlService(prisma as never);
    const active = await service.activatePromptPersisted('planner.system', 3);

    expect(active.status).toBe('ACTIVE');
    expect(prisma.systemSetting.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: 'ai.control.config' } })
    );
    const saved = prisma.systemSetting.upsert.mock.calls[0][0].update.value;
    expect(saved.prompts.find((prompt: { version: number }) => prompt.version === 2).status).toBe('ARCHIVED');
    expect(saved.prompts.find((prompt: { version: number }) => prompt.version === 3).status).toBe('ACTIVE');
  });

  it('keeps the control endpoints working without a database connection', async () => {
    const service = new AiControlService();
    await expect(service.snapshotPersisted()).resolves.toBeDefined();
    await expect(service.activatePromptPersisted('planner.system', 3)).resolves.toMatchObject({ status: 'ACTIVE' });
  });
});
