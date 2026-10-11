import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { NewsService } from './news.service';

const NOW = new Date('2026-05-10T08:00:00.000Z');

function articleRow(over: Record<string, unknown> = {}) {
  return {
    id: 9801,
    slug: 'da-nang-mua-he-2026',
    title: '10 Địa Điểm Đà Nẵng',
    excerpt: 'Excerpt',
    content: 'Content',
    image: null,
    category: 'Điểm đến',
    readTime: '5 phút đọc',
    isFeatured: true,
    authorName: 'Nguyễn Văn Hùng',
    viewCount: 10,
    status: 'PUBLISHED',
    publishedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
  };
}

describe('NewsService', () => {
  let prisma: Record<string, any>;
  let news: NewsService;

  beforeEach(() => {
    prisma = {
      newsArticle: { count: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
    };
    news = new NewsService(prisma as unknown as PrismaService);
  });

  it('pages the list with bounded size', async () => {
    prisma.newsArticle.count.mockResolvedValue(4);
    prisma.newsArticle.findMany.mockResolvedValue([articleRow()]);

    const page = await news.list(0, 200);

    expect(prisma.newsArticle.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 100 }),
    );
    expect(page.page).toMatchObject({ number: 0, size: 100, totalElements: 4, totalPages: 1 });
    expect(page.content[0]).toMatchObject({ id: 9801, createdAt: NOW.toISOString() });
  });

  it('searches title, excerpt and content case-insensitively', async () => {
    prisma.newsArticle.count.mockResolvedValue(1);
    prisma.newsArticle.findMany.mockResolvedValue([articleRow()]);

    await news.search('đà nẵng', 0, 10);

    expect(prisma.newsArticle.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { title: { contains: 'đà nẵng', mode: 'insensitive' } },
            { excerpt: { contains: 'đà nẵng', mode: 'insensitive' } },
            { content: { contains: 'đà nẵng', mode: 'insensitive' } },
          ],
        },
      }),
    );
  });

  it('lists featured only and fetches detail by id', async () => {
    prisma.newsArticle.count.mockResolvedValue(1);
    prisma.newsArticle.findMany.mockResolvedValue([articleRow()]);
    prisma.newsArticle.findUnique.mockResolvedValue(articleRow());

    const featured = await news.listFeatured(0, 3);
    expect(prisma.newsArticle.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isFeatured: true } }),
    );
    expect(featured.content).toHaveLength(1);

    const item = await news.getById(9801);
    expect(item.title).toBe('10 Địa Điểm Đà Nẵng');
  });

  it('404s unknown ids', async () => {
    prisma.newsArticle.findUnique.mockResolvedValue(null);

    await expect(news.getById(999999)).rejects.toBeInstanceOf(NotFoundException);
    await expect(news.getById(Number.NaN)).rejects.toBeInstanceOf(NotFoundException);
  });
});
