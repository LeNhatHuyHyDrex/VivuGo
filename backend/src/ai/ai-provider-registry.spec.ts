import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AiControlService } from './ai-control.service';

/**
 * Registry is exercised without Prisma (optional dependency) so the in-memory
 * state semantics — masking, assignment fallback, validation — are what is tested.
 */
describe('AiControlService provider registry', () => {
  let service: AiControlService;

  beforeEach(() => {
    service = new AiControlService();
  });

  it('creates a custom OpenAI-compatible provider and never returns the raw key', async () => {
    const created = await service.createProvider({
      displayName: 'Xkiro',
      provider: 'OPENAI_COMPATIBLE',
      modelId: 'gpt-4o-mini',
      baseUrl: 'https://api.xkiro.com/v1',
      apiKey: 'sk-secret-value-1234',
    });
    expect(created.id).toMatch(/^provider_/);
    expect(created.hasApiKey).toBe(true);
    expect('apiKey' in created).toBe(false);
    expect(created.apiKeyMask).not.toContain('secret-value');
    expect(created.baseUrl).toBe('https://api.xkiro.com/v1');
  });

  it('rejects compatible providers without an https baseUrl', async () => {
    await expect(
      service.createProvider({ displayName: 'X', provider: 'OPENAI_COMPATIBLE', modelId: 'm', baseUrl: 'http://x' })
    ).rejects.toThrow(BadRequestException);
  });

  it('updates preserve the stored key when apiKey is omitted and remove it on empty string', async () => {
    const created = await service.createProvider({
      displayName: 'A', provider: 'OPENAI', modelId: 'gpt-4o', apiKey: 'sk-aaaabbbbcccc',
    });
    const renamed = await service.updateProvider(created.id, { displayName: 'B' });
    expect(renamed.hasApiKey).toBe(true);
    const cleared = await service.updateProvider(created.id, { apiKey: '' });
    expect(cleared.hasApiKey).toBe(false);
  });

  it('update/delete on unknown id raises NotFound', async () => {
    await expect(service.updateProvider('nope', {})).rejects.toThrow(NotFoundException);
    await expect(service.deleteProvider('nope')).rejects.toThrow(NotFoundException);
  });

  it('deleting a provider drops its feature assignments', async () => {
    const created = await service.createProvider({ displayName: 'P', provider: 'OPENAI', modelId: 'm' });
    await service.assignFeature('ai.planner', created.id);
    await service.deleteProvider(created.id);
    const assignments = await service.listFeatureAssignments();
    const planner = assignments.find((item) => item.feature === 'ai.planner');
    expect(planner?.providerId).toBeNull();
  });

  it('assignment rejects unknown features and disabled providers', async () => {
    await expect(
      service.assignFeature('not.a.feature' as never, null)
    ).rejects.toThrow(BadRequestException);
    const created = await service.createProvider({ displayName: 'P', provider: 'OPENAI', modelId: 'm', enabled: false });
    await expect(service.assignFeature('chatbot.web', created.id)).rejects.toThrow(BadRequestException);
  });

  it('mock provider test always succeeds without network', async () => {
    const created = await service.createProvider({ displayName: 'Mock', provider: 'MOCK', modelId: 'm' });
    const result = await service.testProvider(created.id);
    expect(result.ok).toBe(true);
  });

  it('test reports missing key/baseUrl without throwing', async () => {
    const created = await service.createProvider({ displayName: 'P', provider: 'OPENAI', modelId: 'm' });
    const noKey = await service.testProvider(created.id);
    expect(noKey.ok).toBe(false);
    expect(noKey.message).toContain('API key');
  });
});
