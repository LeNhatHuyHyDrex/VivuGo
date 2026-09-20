import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AiControlSnapshot, AiMetricSnapshot, AiProviderConfig, AiToolPolicy, PlaygroundRequest, PlaygroundResponse, PromptVersion } from './control.types';

const now = () => new Date().toISOString();

@Injectable()
export class AiControlService {
  private readonly providers: AiProviderConfig[] = [{ id: 'provider_mock_v1', provider: 'MOCK', modelRef: 'mock-grounded-v1', secretRef: 'AI_MOCK_SECRET', enabled: true, maxTokens: 1200, temperature: 0.2, updatedAt: now() }];
  private readonly prompts: PromptVersion[] = [{ id: 'prompt_planner_v3', key: 'planner.system', version: 3, status: 'ACTIVE', template: 'Ground every entity in controlled VivuGo tools. Never invent availability, price, route or weather.', safetyNotes: ['No direct database access', 'Reject unknown entity_ref', 'Redact budget before telemetry'], createdAt: now(), activatedAt: now() }];
  private readonly policies: AiToolPolicy[] = [
    { tool: 'catalog.search', enabled: true, allowedActors: ['ai-planner', 'admin'], timeoutMs: 1500, maxRetries: 1, schemaVersion: 'catalog-search.v1' },
    { tool: 'catalog.get', enabled: true, allowedActors: ['ai-planner', 'admin'], timeoutMs: 1200, maxRetries: 1, schemaVersion: 'catalog-get.v1' },
    { tool: 'weather.get', enabled: true, allowedActors: ['ai-planner', 'admin'], timeoutMs: 2500, maxRetries: 1, schemaVersion: 'weather.v1' },
    { tool: 'availability.get', enabled: false, allowedActors: ['admin'], timeoutMs: 1500, maxRetries: 0, schemaVersion: 'availability.v1' },
    { tool: 'ranking.score', enabled: true, allowedActors: ['ai-planner', 'admin'], timeoutMs: 900, maxRetries: 0, schemaVersion: 'ranking.v1' },
  ];
  private readonly metrics: AiMetricSnapshot = { window: '24H', requests: 42, succeeded: 39, validationFailures: 3, averageLatencyMs: 486, estimatedCostMinor: 18400, currency: 'VND' };

  snapshot(): AiControlSnapshot { return { providers: this.providers, prompts: this.prompts, toolPolicies: this.policies, metrics: this.metrics }; }

  activatePrompt(key: string, version: number): PromptVersion {
    const target = this.prompts.find((prompt) => prompt.key === key && prompt.version === version);
    if (!target) throw new NotFoundException('Prompt version not found.');
    this.prompts.filter((prompt) => prompt.key === key).forEach((prompt) => { prompt.status = prompt === target ? 'ACTIVE' : 'ARCHIVED'; if (prompt === target) prompt.activatedAt = now(); });
    return target;
  }

  runPlayground(request: PlaygroundRequest): PlaygroundResponse {
    const policy = this.policies.find((item) => item.tool === request.tool);
    const prompt = this.prompts.find((item) => item.key === request.promptKey && item.status === 'ACTIVE');
    if (!policy || !prompt) throw new BadRequestException('Unknown tool or prompt.');
    const traceId = randomUUID();
    const redactedInput = Object.fromEntries(Object.entries(request.input).map(([key, value]) => [key, key.toLowerCase().includes('budget') || key.toLowerCase().includes('token') ? '[REDACTED]' : value]));
    if (!policy.enabled) return { traceId, promptVersion: prompt.version, tool: request.tool, status: 'BLOCKED', redactedInput, message: 'Tool đang bị vô hiệu hóa bởi safety policy.', latencyMs: 0 };
    return { traceId, promptVersion: prompt.version, tool: request.tool, status: 'SUCCEEDED', redactedInput, message: 'Playground request accepted; execution remains controlled by backend tools.', latencyMs: 120 };
  }
}
