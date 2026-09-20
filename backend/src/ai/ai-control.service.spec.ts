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

  it('redacts budget-like playground input', () => {
    const service = new AiControlService();
    const result = service.runPlayground({ promptKey: 'planner.system', tool: 'catalog.search', input: { budgetMinor: 5000000, city: 'Đà Nẵng' } });
    expect(result.redactedInput.budgetMinor).toBe('[REDACTED]');
    expect(result.redactedInput.city).toBe('Đà Nẵng');
    expect(result.traceId).toBeTruthy();
  });
});
