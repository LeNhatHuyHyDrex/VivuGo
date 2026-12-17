import { Injectable, Logger, Optional } from '@nestjs/common';
import { AiControlService, FeatureCallResult } from './ai-control.service';
import { AiToolService } from './ai-tool.service';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatReply {
  reply: string;
  sources: Array<{ type: string; id: string; name: string; slug?: string }>;
  provider: string | null;
  /** Call details for the admin playground (stripped from the public /ai/chat response). */
  meta?: Pick<FeatureCallResult, 'status' | 'model' | 'latencyMs' | 'usage' | 'error'> & { grounded: number };
}

const VI_STOPWORDS = new Set(
  'là,và,của,cho,các,những,như,thế,này,đó,gì,không,có,ở,tại,với,để,được,một,hai,cho,i,ạ,ơi,nhé,cho mình,hỏi,xin,cho tôi,tôi muốn,mình muốn,giúp,giup,hãy,lam,làm,thế nào,nào,ở đâu,bao nhiêu,khi nào,ai,con,cái'.split(',')
);

/**
 * Conversational assistant grounded on the VivuGo catalog. Prompt, model, limits and
 * knowledge blocks come from the admin AI hub (`chatbot.web`).
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly tools: AiToolService,
    @Optional() private readonly control?: AiControlService
  ) {}

  async chat(
    message: string,
    history: ChatMessage[] = [],
    options: { userId?: string; source?: 'WEB' | 'PLAYGROUND' } = {}
  ): Promise<ChatReply> {
    const question = message?.trim() ?? '';
    if (!question) {
      return { reply: 'Bạn hỏi gì về chuyến đi nào?', sources: [], provider: null };
    }
    let grounded: any[] = [];
    try {
      grounded = await this.ground(question);
    } catch (error) {
      this.logger.warn(`chat grounding failed: ${error instanceof Error ? error.message : 'unknown'}`);
    }
    if (!this.control) return this.fallbackReply(grounded);
    try {
      const contextLines = grounded.map(
        (item: any, index: number) =>
          `[${index + 1}] ${item.type} | ${item.name} | ${item.location?.addressLine ?? ''} ${item.location?.city ?? ''} | rating:${item.rating?.avg ?? '?'} (${item.rating?.count ?? 0}) | ${item.description ?? ''}`.slice(0, 300)
      );
      const result = await this.control.callFeature('chatbot.web', {
        user: `Câu hỏi: ${question}\nDANH SÁCH:\n${contextLines.join('\n') || '(trống)'}`,
        history,
        inputPreview: question,
        userId: options.userId,
        source: options.source,
      });
      const meta = { status: result.status, model: result.model, latencyMs: result.latencyMs, usage: result.usage, error: result.error, grounded: grounded.length };
      if (result.status === 'DISABLED') {
        return { reply: 'Trợ lý AI đang tạm nghỉ. Bạn vẫn có thể dùng tính năng Lên kế hoạch để tạo lịch trình nhé!', sources: [], provider: null, meta };
      }
      if (result.status === 'BLOCKED') {
        return { reply: 'Xin lỗi, mình không thể hỗ trợ nội dung này. Bạn hỏi về địa điểm, lịch trình hay chỗ ở nhé?', sources: [], provider: null, meta };
      }
      if (!result.ok || !result.text) {
        return { ...this.fallbackReply(grounded, result.status === 'NO_PROVIDER' ? undefined : 'AI chưa phản hồi kịp.'), meta };
      }
      return {
        reply: result.text.slice(0, 2000),
        sources: grounded.map((item: any) => ({
          type: item.type,
          id: String(item.id),
          name: item.name,
          slug: item.slug,
        })),
        provider: result.providerId ?? null,
        meta,
      };
    } catch (error) {
      this.logger.warn(`chat failed: ${error instanceof Error ? error.message : 'unknown'}`);
      return this.fallbackReply(grounded);
    }
  }

  private fallbackReply(grounded: any[], note?: string): ChatReply {
    const names = grounded.slice(0, 3).map((item: any) => item.name).filter(Boolean);
    const reply = names.length > 0
      ? `${note ? `${note} ` : ''}Mình tìm thấy ${names.join(', ')} liên quan. Bạn hỏi cụ thể hơn về địa điểm nào nhé?`
      : 'Mình chưa tìm thấy địa điểm phù hợp. Bạn thử hỏi về Đà Nẵng, Hội An hoặc Huế nhé?';
    return {
      reply,
      sources: grounded.slice(0, 3).map((item: any) => ({
        type: item.type,
        id: String(item.id),
        name: item.name,
        slug: item.slug,
      })),
      provider: null,
    };
  }

  /**
   * Picks catalog rows for the prompt. A whole sentence never matches as one substring, so
   * filter by the city/type named in the question and rank that pool by word overlap.
   * No `city`/`q` is passed down: it would call the paid map providers on every message.
   */
  private async ground(question: string): Promise<any[]> {
    const text = this.plain(question);
    const city = ['da nang', 'hoi an', 'hue'].find((name) => new RegExp(`\\b${name}\\b`).test(text));
    const type = /\b(khach san|homestay|resort|cho o|phong nghi|luu tru)\b/.test(text)
      ? 'ACCOMMODATION'
      : /\b(an gi|an o dau|quan an|nha hang|hai san|am thuc|cafe|ca phe)\b/.test(text)
        ? 'RESTAURANT'
        : /\b(di dau|choi gi|di choi|dia diem|tham quan|canh dep)\b/.test(text)
          ? 'PLACE'
          : undefined;
    const result = await this.tools.execute<any[]>('catalog.search', { type, all: true });
    let pool = result.data ?? [];
    if (city) {
      pool = pool.filter((item) =>
        this.plain(`${item.location?.city ?? ''} ${item.location?.addressLine ?? ''}`).includes(city)
      );
    }
    const words = this.keywords(question);
    const score = (item: any) => {
      const name = ` ${this.plain(item.name ?? '')} `;
      const about = ` ${this.plain(item.description ?? '')} `;
      return words.reduce(
        (sum, word) => sum + (name.includes(` ${word} `) ? 3 : 0) + (about.includes(` ${word} `) ? 1 : 0),
        0
      );
    };
    // Array sort is stable, so ties keep the catalog ranking order.
    return [...pool].sort((a, b) => score(b) - score(a)).slice(0, 6);
  }

  private plain(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private keywords(question: string): string[] {
    return question
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 1 && !VI_STOPWORDS.has(word))
      .map((word) => this.plain(word))
      .filter((word) => word.length > 1);
  }
}
