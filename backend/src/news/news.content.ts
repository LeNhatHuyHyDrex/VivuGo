import { BadRequestException } from '@nestjs/common';

export const NEWS_LIMITS = {
  titleMin: 5,
  titleMax: 150,
  excerptMax: 300,
  contentMin: 50,
  contentMax: 20000,
  categoryMax: 50,
  destinationMax: 100,
  imageMax: 2000,
  maxAttachedTrips: 5,
  reasonMin: 5,
  reasonMax: 1000,
} as const;

/** Plain text only: strips tags and control characters, normalises line breaks. */
export function cleanText(value: unknown, keepNewlines = false): string {
  if (typeof value !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  let text = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  text = text.replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '').replace(/<[^>]*>/g, '');
  text = keepNewlines ? text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n') : text.replace(/\s+/g, ' ');
  return text.trim();
}

export function cleanImageUrl(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new BadRequestException('Ảnh bìa không hợp lệ.');
  const url = value.trim();
  if (url.length > NEWS_LIMITS.imageMax) throw new BadRequestException('Đường dẫn ảnh quá dài.');
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new BadRequestException('Ảnh bìa phải là đường dẫn http(s) hợp lệ.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new BadRequestException('Ảnh bìa phải là đường dẫn http(s) hợp lệ.');
  }
  return parsed.toString();
}

export interface CleanArticleInput {
  title: string;
  excerpt: string;
  content: string;
  image: string | null;
  category: string;
  destination: string | null;
}

export function cleanArticle(input: {
  title?: unknown;
  excerpt?: unknown;
  content?: unknown;
  image?: unknown;
  category?: unknown;
  destination?: unknown;
}): CleanArticleInput {
  const title = cleanText(input.title);
  if (title.length < NEWS_LIMITS.titleMin || title.length > NEWS_LIMITS.titleMax) {
    throw new BadRequestException(`Tiêu đề phải từ ${NEWS_LIMITS.titleMin} đến ${NEWS_LIMITS.titleMax} ký tự.`);
  }
  const content = cleanText(input.content, true);
  if (content.length < NEWS_LIMITS.contentMin || content.length > NEWS_LIMITS.contentMax) {
    throw new BadRequestException(`Nội dung phải từ ${NEWS_LIMITS.contentMin} đến ${NEWS_LIMITS.contentMax} ký tự.`);
  }
  const category = cleanText(input.category) || 'Cảm hứng';
  if (category.length > NEWS_LIMITS.categoryMax) throw new BadRequestException('Chuyên mục quá dài.');
  const destination = cleanText(input.destination) || null;
  if (destination && destination.length > NEWS_LIMITS.destinationMax) throw new BadRequestException('Điểm đến quá dài.');
  const excerptRaw = cleanText(input.excerpt);
  const excerpt = (excerptRaw || content.replace(/\s+/g, ' ')).slice(0, NEWS_LIMITS.excerptMax);
  return { title, excerpt, content, image: cleanImageUrl(input.image), category, destination };
}

export function estimateReadTime(content: string): string {
  const words = content.split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} phút đọc`;
}

export function slugify(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'bai-viet'}-${Math.random().toString(36).slice(2, 8)}`;
}
