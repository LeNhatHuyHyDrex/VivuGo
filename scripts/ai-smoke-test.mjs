#!/usr/bin/env node

const baseUrl = (process.env.AI_BASE_URL ?? '').replace(/\/+$/, '');
const apiKey = process.env.AI_API_KEY ?? '';
const model = process.env.AI_MODEL ?? '';

if (!baseUrl || !apiKey || !model) {
  console.error('AI_API_KEY, AI_BASE_URL, and AI_MODEL are required.');
  process.exit(2);
}

const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 15_000);

try {
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 32,
      messages: [{ role: 'user', content: 'Reply with exactly: VivuGo AI smoke test OK' }],
    }),
    signal: controller.signal,
  });

  if (!response.ok) {
    console.error(`AI provider returned HTTP ${response.status}.`);
    process.exit(1);
  }

  const raw = await response.text();
  let content = '';
  if (response.headers.get('content-type')?.includes('text/event-stream')) {
    for (const line of raw.split(/\r?\n/)) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6).trim();
      if (data === '[DONE]') continue;
      try {
        const chunk = JSON.parse(data)?.choices?.[0]?.delta?.content;
        if (typeof chunk === 'string') content += chunk;
      } catch {
        // Ignore non-JSON SSE lines.
      }
    }
  } else {
    try {
      content = JSON.parse(raw)?.choices?.[0]?.message?.content ?? '';
    } catch {
      content = '';
    }
  }

  if (typeof content !== 'string' || content.trim() === '') {
    console.error('AI provider response did not contain assistant content.');
    process.exit(1);
  }

  console.log(JSON.stringify({ status: 'ok', model, responseReceived: true }));
} catch (error) {
  console.error(
    error instanceof Error && error.name === 'AbortError'
      ? 'AI provider request timed out.'
      : 'AI provider request failed.'
  );
  process.exit(1);
} finally {
  clearTimeout(timeout);
}
