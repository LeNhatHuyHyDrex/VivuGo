import instance from "../utils/AxiosCustomize";

export interface AIChatSource {
  type: string;
  id: string;
  name: string;
  slug?: string;
}

export interface AIChatResponse {
  reply: string;
  sources: AIChatSource[];
  provider: string | null;
}

export const chatbotService = {
  /**
   * Canonical grounded chat (POST /v1/ai/chat).
   * Backend grounds on the real catalog and answers honestly.
   */
  aiChat: (
    message: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }> = []
  ): Promise<AIChatResponse> =>
    instance.post('/ai/chat', { message, history }).then((res) => {
      const body: any = res.data;
      return (body && typeof body === 'object' && 'data' in body ? body.data : body) as AIChatResponse;
    }),
};
