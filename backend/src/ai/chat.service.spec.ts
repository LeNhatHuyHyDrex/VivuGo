import { CatalogService } from '../catalog/catalog.service';
import { AiToolService } from './ai-tool.service';
import { ChatService } from './chat.service';

describe('ChatService', () => {
  const catalogItems = [
    {
      id: 'place-son-tra-001',
      slug: 'ban-dao-son-tra',
      name: 'Bán đảo Sơn Trà',
      type: 'PLACE',
      description: 'Điểm khám phá thiên nhiên.',
      location: { lat: 16.12, lng: 108.28, addressLine: 'Sơn Trà', city: 'Đà Nẵng' },
      media: [],
      rating: { avg: 4.8, count: 240, provenance: 'GOOGLE_PLACES' },
      provenance: {
        source: { kind: 'GOOGLE_PLACES', freshness: 'FRESH', fetchedAt: new Date().toISOString() },
        ownership: 'EXTERNAL_DISCOVERY',
        attributionRequired: true,
      },
    },
  ];

  function serviceWith(
    chatText: string | null,
    providerId: string | null = 'provider-claude'
  ) {
    const list = jest.fn().mockResolvedValue({ data: catalogItems });
    const catalog = { listPersisted: list, listAllPersisted: list } as never;
    const tools = new AiToolService(catalog as never, { weather: jest.fn() } as never);
    // callFeature applies the admin config (prompt, model, limits) and resolves the provider.
    const control = {
      callFeature: jest.fn().mockResolvedValue(
        !providerId
          ? { ok: false, status: 'NO_PROVIDER', latencyMs: 0 }
          : chatText === null
            ? { ok: false, status: 'ERROR', latencyMs: 1, error: 'down', providerId }
            : { ok: true, status: 'OK', latencyMs: 1, text: chatText, providerId }
      ),
    };
    return new ChatService(tools, control as never);
  }

  it('answers from grounded catalog context through the assigned provider', async () => {
    const chat = serviceWith('Bán đảo Sơn Trà rất đẹp vào sáng sớm.');
    const result = await chat.chat('Sơn Trà có gì chơi?', []);

    expect(result.reply).toContain('Sơn Trà');
    expect(result.sources[0]).toMatchObject({ id: 'place-son-tra-001', name: 'Bán đảo Sơn Trà' });
    expect(result.provider).toBe('provider-claude');
  });

  it('falls back honestly when no provider is assigned', async () => {
    const chat = serviceWith('unused', null);
    const result = await chat.chat('Sơn Trà có gì chơi?', []);

    expect(result.provider).toBeNull();
    expect(result.reply).toContain('Bán đảo Sơn Trà');
  });

  it('falls back honestly when the provider fails', async () => {
    const chat = serviceWith(null);
    const result = await chat.chat('Sơn Trà có gì chơi?', []);

    expect(result.provider).toBeNull();
    expect(result.reply).toContain('AI chưa phản hồi');
  });

  it('says the assistant is paused when the admin switched it off', async () => {
    const list = jest.fn().mockResolvedValue({ data: catalogItems });
    const catalog = { listPersisted: list, listAllPersisted: list } as never;
    const tools = new AiToolService(catalog as never, { weather: jest.fn() } as never);
    const control = { callFeature: jest.fn().mockResolvedValue({ ok: false, status: 'DISABLED', latencyMs: 0 }) };
    const result = await new ChatService(tools, control as never).chat('Sơn Trà có gì chơi?', []);
    expect(result.reply).toContain('tạm nghỉ');
    expect(result.provider).toBeNull();
  });

  it('asks a question instead of inventing when nothing matches', async () => {
    const catalog = { listPersisted: jest.fn().mockResolvedValue({ data: [] }) } as never;
    const tools = new AiToolService(catalog as never, { weather: jest.fn() } as never);
    const chat = new ChatService(tools);

    const result = await chat.chat('xyz không tồn tại?', []);

    expect(result.sources).toHaveLength(0);
    expect(result.reply).toContain('chưa tìm thấy');
  });

  it('grounds a natural sentence that matches no item as one substring', async () => {
    const chat = serviceWith('Bạn ghé Bán đảo Sơn Trà nhé.');
    const result = await chat.chat('Gợi ý địa điểm ở Đà Nẵng khi trời mưa', []);

    expect(result.sources[0]).toMatchObject({ name: 'Bán đảo Sơn Trà' });
  });

  it('keeps only the city named in the question', async () => {
    const chat = serviceWith('unused', null);
    const result = await chat.chat('Huế có gì chơi?', []);

    expect(result.sources).toHaveLength(0);
  });
});
