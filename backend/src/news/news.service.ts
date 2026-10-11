import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { NewsItem, NewsPage } from './news.types';

const MAX_PAGE_SIZE = 100;

/** Public travel news. Reads are unauthenticated; content is managed via seed/admin later. */
@Injectable()
export class NewsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(page = 0, size = 20): Promise<NewsPage> {
    return this.pageWhere({}, page, size);
  }

  async search(keyword: string, page = 0, size = 20): Promise<NewsPage> {
    const term = keyword.trim();
    if (!term) return this.list(page, size);
    return this.pageWhere(
      {
        OR: [
          { title: { contains: term, mode: 'insensitive' } },
          { excerpt: { contains: term, mode: 'insensitive' } },
          { content: { contains: term, mode: 'insensitive' } },
        ],
      },
      page,
      size
    );
  }

  async listByCategory(category: string, page = 0, size = 20): Promise<NewsPage> {
    return this.pageWhere({ category }, page, size);
  }

  async listFeatured(page = 0, size = 5): Promise<NewsPage> {
    return this.pageWhere({ isFeatured: true }, page, size);
  }

  async getById(id: number): Promise<NewsItem> {
    if (!Number.isInteger(id)) throw new NotFoundException('Không tìm thấy tin tức.');
    const row = await this.prisma.newsArticle.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Không tìm thấy tin tức.');
    return this.toItem(row);
  }

  private async pageWhere(
    where: Record<string, unknown>,
    page: number,
    size: number
  ): Promise<NewsPage> {
    const safePage = Number.isInteger(page) && page >= 0 ? page : 0;
    const safeSize = Number.isInteger(size) && size > 0 ? Math.min(size, MAX_PAGE_SIZE) : 20;
    const [totalElements, rows] = await Promise.all([
      this.prisma.newsArticle.count({ where: where as never }),
      this.prisma.newsArticle.findMany({
        where: where as never,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip: safePage * safeSize,
        take: safeSize,
      }),
    ]);
    return {
      content: rows.map((row) => this.toItem(row)),
      page: {
        size: safeSize,
        number: safePage,
        totalElements,
        totalPages: Math.ceil(totalElements / safeSize),
      },
    };
  }

  private toItem(row: {
    id: number;
    title: string;
    excerpt: string;
    content: string;
    image: string | null;
    category: string;
    readTime: string | null;
    isFeatured: boolean;
    authorName: string | null;
    viewCount: number;
    status: string;
    createdAt: Date;
    updatedAt: Date;
  }): NewsItem {
    return {
      id: row.id,
      title: row.title,
      excerpt: row.excerpt,
      content: row.content,
      image: row.image,
      category: row.category,
      readTime: row.readTime,
      isFeatured: row.isFeatured,
      authorName: row.authorName,
      viewCount: row.viewCount,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
