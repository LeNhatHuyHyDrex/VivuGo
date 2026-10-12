import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../database/prisma.service';
import { recommendedScore } from './news.ranking';
import { NewsService } from './news.service';

const NOW = new Date('2026-05-10T08:00:00.000Z');
const BODY = 'Nội dung bài viết đủ dài để vượt qua giới hạn tối thiểu năm mươi ký tự của hệ thống.';

function row(over: Record<string, unknown> = {}) {
  return {
    id: 1,
    slug: 'bai-viet',
    title: 'Một bài viết hay',
    excerpt: 'Excerpt',
    content: BODY,
    image: null,
    category: 'Điểm đến',
    destination: null,
    readTime: '1 phút đọc',
    isFeatured: false,
    authorName: 'VivuGo',
    authorType: 'EDITORIAL',
    authorId: null,
    accommodationId: null,
    restaurantId: null,
    viewCount: 0,
    likeCount: 0,
    status: 'PUBLISHED',
    moderationNote: null,
    attachedTripIds: [] as string[],
    publishedAt: NOW,
    submittedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
  };
}

const user = (over: Partial<AuthenticatedUser> = {}): AuthenticatedUser => ({
  id: '11111111-1111-4111-8111-111111111111',
  firebaseUid: 'f',
  email: null,
  displayName: 'Lan',
  status: 'ACTIVE',
  roles: ['USER'],
  partnerId: null,
  ...over,
});

describe('NewsService', () => {
  let prisma: Record<string, any>;
  let news: NewsService;

  beforeEach(() => {
    prisma = {
      newsArticle: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn(async ({ data }: any) => row({ id: 7, ...data })),
        update: jest.fn(async ({ where, data }: any) => row({ id: where.id, ...data })),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        groupBy: jest.fn(),
      },
      newsLike: { createMany: jest.fn(), deleteMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      user: { findMany: jest.fn().mockResolvedValue([]) },
      accommodation: { findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      restaurant: { findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      partnerProfile: { findUnique: jest.fn().mockResolvedValue({ businessName: 'Biển Xanh Resort' }) },
      trip: { findMany: jest.fn().mockResolvedValue([]) },
      userPreference: { findUnique: jest.fn().mockResolvedValue(null) },
      auditLog: { create: jest.fn() },
      $transaction: jest.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
    };
    news = new NewsService(prisma as unknown as PrismaService);
  });

  describe('public reads', () => {
    it('only ever queries PUBLISHED rows and applies the author tab filter', async () => {
      await news.list({ authorType: 'partner', sort: 'latest' });
      expect(prisma.newsArticle.findMany.mock.calls[0][0].where).toMatchObject({
        status: 'PUBLISHED',
        authorType: 'PARTNER',
      });
      expect(prisma.newsArticle.count.mock.calls[0][0].where.status).toBe('PUBLISHED');
    });

    it('hides non-published detail from everyone except the author', async () => {
      prisma.newsArticle.findUnique.mockResolvedValue(row({ status: 'PENDING', authorId: 'owner' }));
      await expect(news.getById(1, null)).rejects.toBeInstanceOf(NotFoundException);
      await expect(news.getById(1, user({ id: 'stranger' }))).rejects.toBeInstanceOf(NotFoundException);
      await expect(news.getById(1, user({ id: 'owner' }))).resolves.toMatchObject({ status: 'PENDING' });
    });

    it('orders recommended by score: engagement beats raw recency, decay beats old hits', async () => {
      const day = 86_400_000;
      prisma.newsArticle.findMany.mockResolvedValue([
        row({ id: 1, publishedAt: new Date(NOW.getTime() - 30 * day), likeCount: 40, viewCount: 900 }),
        row({ id: 2, publishedAt: new Date(NOW.getTime() - 1 * day), likeCount: 5, viewCount: 100 }),
        row({ id: 3, publishedAt: new Date(NOW.getTime() - 1 * day), likeCount: 0, viewCount: 0 }),
      ]);
      prisma.newsArticle.count.mockResolvedValue(3);
      jest.useFakeTimers().setSystemTime(NOW);
      try {
        const page = await news.list({ sort: 'recommended' });
        expect(page.content.map((c) => c.id)).toEqual([2, 3, 1]);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('recommendedScore', () => {
    const base = { likeCount: 2, viewCount: 20, isFeatured: false, publishedAt: NOW, createdAt: NOW };
    it('halves every ~3 days', () => {
      const old = { ...base, publishedAt: new Date(NOW.getTime() - 3 * 86_400_000) };
      expect(recommendedScore(old, NOW) / recommendedScore(base, NOW)).toBeCloseTo(0.5, 5);
    });
    it('rewards likes, featured and preference match', () => {
      expect(recommendedScore({ ...base, likeCount: 5 }, NOW)).toBeGreaterThan(recommendedScore(base, NOW));
      expect(recommendedScore({ ...base, isFeatured: true }, NOW)).toBeGreaterThan(recommendedScore(base, NOW));
      expect(recommendedScore(base, NOW, true)).toBeCloseTo(recommendedScore(base, NOW) * 1.3, 5);
    });
  });

  describe('likes', () => {
    beforeEach(() => prisma.newsArticle.findUnique.mockResolvedValue({ status: 'PUBLISHED', likeCount: 3 }));

    it('increments the counter only when a new like row was created', async () => {
      prisma.newsLike.createMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
      await news.like(1, 'u');
      await news.like(1, 'u');
      expect(prisma.newsArticle.update).toHaveBeenCalledTimes(1);
      expect(prisma.newsArticle.update.mock.calls[0][0].data).toEqual({ likeCount: { increment: 1 } });
    });

    it('unlike is idempotent and never goes below zero', async () => {
      prisma.newsLike.deleteMany.mockResolvedValueOnce({ count: 0 });
      await news.unlike(1, 'u');
      expect(prisma.newsArticle.updateMany).not.toHaveBeenCalled();
      prisma.newsLike.deleteMany.mockResolvedValueOnce({ count: 1 });
      await news.unlike(1, 'u');
      expect(prisma.newsArticle.updateMany.mock.calls[0][0].where).toMatchObject({ likeCount: { gt: 0 } });
    });

    it('cannot like an unpublished post', async () => {
      prisma.newsArticle.findUnique.mockResolvedValue({ status: 'PENDING' });
      await expect(news.like(1, 'u')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('view counting', () => {
    it('counts once per viewer per hour', async () => {
      prisma.newsArticle.findUnique.mockResolvedValue({ status: 'PUBLISHED', viewCount: 4 });
      prisma.newsArticle.update.mockResolvedValue({ viewCount: 5 });
      const t = 1_000_000;
      expect((await news.recordView(1, 'u:a', t)).counted).toBe(true);
      expect((await news.recordView(1, 'u:a', t + 60_000)).counted).toBe(false);
      expect((await news.recordView(1, 'u:b', t + 60_000)).counted).toBe(true);
      expect((await news.recordView(1, 'u:a', t + 3_700_000)).counted).toBe(true);
      expect(prisma.newsArticle.update).toHaveBeenCalledTimes(3);
    });
  });

  describe('submissions', () => {
    it('stores user posts as PENDING and sanitises markup', async () => {
      const item = await news.submitUserPost(user(), {
        title: '  <b>Ba ngày ở Đà Lạt</b> ',
        content: `<script>alert(1)</script>${BODY}`,
        image: 'https://example.com/a.jpg',
      });
      const data = prisma.newsArticle.create.mock.calls[0][0].data;
      expect(data).toMatchObject({ status: 'PENDING', authorType: 'USER', title: 'Ba ngày ở Đà Lạt' });
      expect(data.content).not.toContain('<script>');
      expect(item.status).toBe('PENDING');
    });

    it('rejects non-http(s) image URLs and short content', async () => {
      await expect(news.submitUserPost(user(), { title: 'Tiêu đề hợp lệ', content: BODY, image: 'javascript:alert(1)' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(news.submitUserPost(user(), { title: 'Tiêu đề hợp lệ', content: 'ngắn' })).rejects.toBeInstanceOf(BadRequestException);
    });

    it('only attaches the author own shared trips', async () => {
      prisma.trip.findMany.mockResolvedValue([{ id: 'a' }]);
      await expect(
        news.submitUserPost(user(), { title: 'Tiêu đề hợp lệ', content: BODY, attachedTripIds: ['a', 'b'] })
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.trip.findMany.mock.calls[0][0].where).toMatchObject({ ownerId: user().id, moderationState: 'APPROVED' });
    });

    it('editing sends a post back to PENDING and clears the rejection note', async () => {
      prisma.newsArticle.findUnique.mockResolvedValue(row({ authorType: 'USER', authorId: user().id, status: 'REJECTED', moderationNote: 'sai' }));
      await news.updateOwn(user(), 1, { title: 'Tiêu đề mới đã sửa', content: BODY });
      expect(prisma.newsArticle.update.mock.calls[0][0].data).toMatchObject({ status: 'PENDING', moderationNote: null });
    });

    it('does not let someone else edit a post', async () => {
      prisma.newsArticle.findUnique.mockResolvedValue(row({ authorType: 'USER', authorId: 'someone-else' }));
      await expect(news.updateOwn(user(), 1, { title: 'Tiêu đề mới đã sửa', content: BODY })).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('partner listing ownership', () => {
    const partner = user({ roles: ['PARTNER'], partnerId: 'partner-1' });
    const input = { title: 'Ưu đãi mùa hè rực rỡ', content: BODY };

    it('takes partnerId from the principal and rejects a listing it does not own', async () => {
      prisma.accommodation.findFirst.mockResolvedValue(null);
      await expect(news.submitPartnerPost(partner, { ...input, accommodationId: 'stay-of-other' })).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.accommodation.findFirst.mock.calls[0][0].where).toMatchObject({ id: 'stay-of-other', partnerId: 'partner-1', status: 'ACTIVE' });
      expect(prisma.newsArticle.create).not.toHaveBeenCalled();
    });

    it('creates a PENDING partner post linked to an owned listing', async () => {
      prisma.accommodation.findFirst.mockResolvedValue({ id: 'stay-1' });
      await news.submitPartnerPost(partner, { ...input, accommodationId: 'stay-1' });
      expect(prisma.newsArticle.create.mock.calls[0][0].data).toMatchObject({
        authorType: 'PARTNER',
        status: 'PENDING',
        accommodationId: 'stay-1',
        authorName: 'Biển Xanh Resort',
      });
    });

    it('requires exactly one listing and a partner principal', async () => {
      await expect(news.submitPartnerPost(partner, input)).rejects.toBeInstanceOf(BadRequestException);
      await expect(news.submitPartnerPost(partner, { ...input, accommodationId: 'a', restaurantId: 'b' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(news.submitPartnerPost(user(), { ...input, accommodationId: 'a' })).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('checks restaurants against partnerStatus ACTIVE for the same partner', async () => {
      prisma.restaurant.findFirst.mockResolvedValue(null);
      await expect(news.submitPartnerPost(partner, { ...input, restaurantId: 'r1' })).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.restaurant.findFirst.mock.calls[0][0].where).toMatchObject({ partnerId: 'partner-1', partnerStatus: 'ACTIVE' });
    });
  });

  describe('moderation transitions', () => {
    const admin = user({ roles: ['ADMIN'] });

    it('approve publishes a pending post and stamps publishedAt', async () => {
      prisma.newsArticle.findUnique.mockResolvedValue(row({ status: 'PENDING', publishedAt: null }));
      await news.approve(admin, 1);
      const data = prisma.newsArticle.update.mock.calls[0][0].data;
      expect(data.status).toBe('PUBLISHED');
      expect(data.publishedAt).toBeInstanceOf(Date);
    });

    it('cannot approve an already published post', async () => {
      prisma.newsArticle.findUnique.mockResolvedValue(row({ status: 'PUBLISHED' }));
      await expect(news.approve(admin, 1)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('reject needs a reason of at least 5 characters and a PENDING post', async () => {
      prisma.newsArticle.findUnique.mockResolvedValue(row({ status: 'PENDING' }));
      await expect(news.reject(admin, 1, 'no')).rejects.toBeInstanceOf(BadRequestException);
      await expect(news.reject(admin, 1, undefined)).rejects.toBeInstanceOf(BadRequestException);
      await news.reject(admin, 1, 'Nội dung chưa phù hợp');
      expect(prisma.newsArticle.update.mock.calls[0][0].data).toMatchObject({ status: 'REJECTED', moderationNote: 'Nội dung chưa phù hợp' });
      prisma.newsArticle.findUnique.mockResolvedValue(row({ status: 'PUBLISHED' }));
      await expect(news.reject(admin, 1, 'Nội dung chưa phù hợp')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('hide only applies to published posts', async () => {
      prisma.newsArticle.findUnique.mockResolvedValue(row({ status: 'PENDING' }));
      await expect(news.hide(admin, 1)).rejects.toBeInstanceOf(BadRequestException);
      prisma.newsArticle.findUnique.mockResolvedValue(row({ status: 'PUBLISHED' }));
      await news.hide(admin, 1, 'vi phạm');
      expect(prisma.newsArticle.update.mock.calls[0][0].data.status).toBe('HIDDEN');
    });

    it('an editorial post is published immediately as VivuGo', async () => {
      await news.adminCreateEditorial(admin, { title: 'Cẩm nang mùa lễ hội', content: BODY, isFeatured: true });
      expect(prisma.newsArticle.create.mock.calls[0][0].data).toMatchObject({
        authorType: 'EDITORIAL',
        status: 'PUBLISHED',
        isFeatured: true,
        authorName: 'VivuGo',
      });
    });

    it('aggregates counts per status', async () => {
      prisma.newsArticle.groupBy.mockResolvedValue([
        { status: 'PENDING', _count: { _all: 3 } },
        { status: 'PUBLISHED', _count: { _all: 9 } },
      ]);
      await expect(news.adminCounts()).resolves.toEqual({ PENDING: 3, PUBLISHED: 9, REJECTED: 0, HIDDEN: 0 });
    });
  });
});
