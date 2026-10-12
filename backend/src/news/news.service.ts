import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.types';
import { recordAuditLog } from '../common/audit-log';
import { PrismaService } from '../database/prisma.service';
import { cleanArticle, cleanText, estimateReadTime, NEWS_LIMITS, slugify } from './news.content';
import { recommendedScore } from './news.ranking';
import {
  NewsAttachedTrip,
  NewsAuthorType,
  NewsItem,
  NewsListingLink,
  NewsPage,
  NewsSort,
  NewsStatus,
} from './news.types';

const MAX_PAGE_SIZE = 100;
const RECOMMEND_POOL = 300;
const VIEW_WINDOW_MS = 60 * 60 * 1000;
const VIEW_CACHE_MAX = 5000;
const STATUSES: NewsStatus[] = ['PENDING', 'PUBLISHED', 'REJECTED', 'HIDDEN'];
const AUTHOR_TYPES: NewsAuthorType[] = ['EDITORIAL', 'USER', 'PARTNER'];

type Row = Prisma.NewsArticleGetPayload<Record<string, never>>;

export interface ArticleInput {
  title?: unknown;
  excerpt?: unknown;
  content?: unknown;
  image?: unknown;
  category?: unknown;
  destination?: unknown;
  attachedTripIds?: unknown;
  accommodationId?: unknown;
  restaurantId?: unknown;
}

export interface ListOptions {
  page?: number;
  size?: number;
  sort?: NewsSort;
  authorType?: string;
  category?: string;
  keyword?: string;
  featuredOnly?: boolean;
}

/** Moderated news/community feed. Only PUBLISHED rows are ever public. */
@Injectable()
export class NewsService {
  /** `${articleId}:${viewer}` -> last counted time. Cheap in-memory debounce (1 view / viewer / hour). */
  private readonly recentViews = new Map<string, number>();

  constructor(private readonly prisma: PrismaService) {}

  // ───────────── public reads ─────────────

  async list(options: ListOptions = {}, viewer: AuthenticatedUser | null = null): Promise<NewsPage> {
    const size = this.safeSize(options.size, 20);
    const page = Number.isInteger(options.page) && (options.page as number) >= 0 ? (options.page as number) : 0;
    const where: Prisma.NewsArticleWhereInput = { status: 'PUBLISHED' };
    const authorType = AUTHOR_TYPES.find((t) => t === options.authorType?.toUpperCase());
    if (authorType) where.authorType = authorType;
    if (options.category) where.category = options.category;
    if (options.featuredOnly) where.isFeatured = true;
    const term = options.keyword?.trim();
    if (term) {
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { excerpt: { contains: term, mode: 'insensitive' } },
        { content: { contains: term, mode: 'insensitive' } },
      ];
    }
    const sort: NewsSort = options.sort ?? 'latest';
    const totalElements = await this.prisma.newsArticle.count({ where });

    let rows: Row[];
    if (sort === 'recommended') {
      const pool = await this.prisma.newsArticle.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        take: RECOMMEND_POOL,
      });
      const ranked = await this.rankRecommended(pool, viewer);
      rows = ranked.slice(page * size, page * size + size);
    } else {
      rows = await this.prisma.newsArticle.findMany({
        where,
        orderBy:
          sort === 'popular'
            ? [{ likeCount: 'desc' }, { viewCount: 'desc' }, { publishedAt: 'desc' }]
            : [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip: page * size,
        take: size,
      });
    }
    return this.pageOf(await this.toItems(rows, viewer), size, page, totalElements);
  }

  search(keyword: string, page = 0, size = 20, viewer: AuthenticatedUser | null = null) {
    return this.list({ keyword, page, size }, viewer);
  }

  listByCategory(category: string, page = 0, size = 20, viewer: AuthenticatedUser | null = null) {
    return this.list({ category, page, size }, viewer);
  }

  listFeatured(page = 0, size = 5, viewer: AuthenticatedUser | null = null) {
    return this.list({ featuredOnly: true, page, size }, viewer);
  }

  /** Public detail. Non-published rows are visible to their own author only. */
  async getById(id: number, viewer: AuthenticatedUser | null = null): Promise<NewsItem> {
    if (!Number.isInteger(id)) throw new NotFoundException('Không tìm thấy tin tức.');
    const row = await this.prisma.newsArticle.findUnique({ where: { id } });
    const isOwn = !!row && !!viewer && row.authorId === viewer.id;
    if (!row || (row.status !== 'PUBLISHED' && !isOwn)) throw new NotFoundException('Không tìm thấy tin tức.');
    const [item] = await this.toItems([row], viewer);
    return item;
  }

  /** Counts a view at most once per viewer per hour. Returns the (possibly unchanged) count. */
  async recordView(id: number, viewerKey: string, now = Date.now()): Promise<{ viewCount: number; counted: boolean }> {
    const row = await this.prisma.newsArticle.findUnique({ where: { id }, select: { status: true, viewCount: true } });
    if (!row || row.status !== 'PUBLISHED') throw new NotFoundException('Không tìm thấy tin tức.');
    const key = `${id}:${viewerKey}`;
    const last = this.recentViews.get(key);
    if (last !== undefined && now - last < VIEW_WINDOW_MS) return { viewCount: row.viewCount, counted: false };
    if (this.recentViews.size >= VIEW_CACHE_MAX) {
      for (const [k, t] of this.recentViews) if (now - t >= VIEW_WINDOW_MS) this.recentViews.delete(k);
      if (this.recentViews.size >= VIEW_CACHE_MAX) this.recentViews.clear();
    }
    this.recentViews.set(key, now);
    const updated = await this.prisma.newsArticle.update({
      where: { id },
      data: { viewCount: { increment: 1 } },
      select: { viewCount: true },
    });
    return { viewCount: updated.viewCount, counted: true };
  }

  // ───────────── likes ─────────────

  async like(id: number, userId: string): Promise<{ liked: boolean; likeCount: number }> {
    await this.requirePublished(id);
    await this.prisma.$transaction(async (tx) => {
      const created = await tx.newsLike.createMany({ data: [{ userId, articleId: id }], skipDuplicates: true });
      if (created.count > 0) {
        await tx.newsArticle.update({ where: { id }, data: { likeCount: { increment: 1 } } });
      }
    });
    return { liked: true, likeCount: await this.likeCountOf(id) };
  }

  async unlike(id: number, userId: string): Promise<{ liked: boolean; likeCount: number }> {
    await this.requirePublished(id);
    await this.prisma.$transaction(async (tx) => {
      const removed = await tx.newsLike.deleteMany({ where: { userId, articleId: id } });
      if (removed.count > 0) {
        await tx.newsArticle.updateMany({ where: { id, likeCount: { gt: 0 } }, data: { likeCount: { decrement: 1 } } });
      }
    });
    return { liked: false, likeCount: await this.likeCountOf(id) };
  }

  // ───────────── user / partner authoring ─────────────

  async submitUserPost(user: AuthenticatedUser, input: ArticleInput): Promise<NewsItem> {
    const clean = cleanArticle(input);
    const attachedTripIds = await this.resolveAttachedTrips(user.id, input.attachedTripIds);
    const row = await this.prisma.newsArticle.create({
      data: {
        ...clean,
        slug: slugify(clean.title),
        readTime: estimateReadTime(clean.content),
        authorName: user.displayName,
        authorType: 'USER',
        authorId: user.id,
        status: 'PENDING',
        submittedAt: new Date(),
        attachedTripIds,
      },
    });
    return (await this.toItems([row], user))[0];
  }

  async submitPartnerPost(user: AuthenticatedUser, input: ArticleInput): Promise<NewsItem> {
    const clean = cleanArticle(input);
    const link = await this.verifyPartnerListing(user, input.accommodationId, input.restaurantId);
    const row = await this.prisma.newsArticle.create({
      data: {
        ...clean,
        slug: slugify(clean.title),
        readTime: estimateReadTime(clean.content),
        authorName: link.partnerName,
        authorType: 'PARTNER',
        authorId: user.id,
        accommodationId: link.accommodationId,
        restaurantId: link.restaurantId,
        status: 'PENDING',
        submittedAt: new Date(),
      },
    });
    return (await this.toItems([row], user))[0];
  }

  /** Edit own post. Any edit sends it back to PENDING (re-moderation); listing link is immutable. */
  async updateOwn(user: AuthenticatedUser, id: number, input: ArticleInput): Promise<NewsItem> {
    const row = await this.prisma.newsArticle.findUnique({ where: { id } });
    if (!row || row.authorId !== user.id || row.authorType === 'EDITORIAL') {
      throw new NotFoundException('Không tìm thấy bài viết.');
    }
    const clean = cleanArticle({ ...input, title: input.title ?? row.title, content: input.content ?? row.content });
    const attachedTripIds =
      row.authorType === 'USER' && input.attachedTripIds !== undefined
        ? await this.resolveAttachedTrips(user.id, input.attachedTripIds)
        : row.attachedTripIds;
    const updated = await this.prisma.newsArticle.update({
      where: { id },
      data: {
        ...clean,
        readTime: estimateReadTime(clean.content),
        attachedTripIds,
        status: 'PENDING',
        moderationNote: null,
        submittedAt: new Date(),
      },
    });
    return (await this.toItems([updated], user))[0];
  }

  async listMine(user: AuthenticatedUser, authorType?: NewsAuthorType): Promise<NewsItem[]> {
    const rows = await this.prisma.newsArticle.findMany({
      where: { authorId: user.id, ...(authorType ? { authorType } : { authorType: { not: 'EDITORIAL' } }) },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return this.toItems(rows, user);
  }

  /** The author's own trips that are already shared and approved (attachable to a post). */
  async listShareableTrips(user: AuthenticatedUser): Promise<NewsAttachedTrip[]> {
    const rows = await this.prisma.trip.findMany({
      where: { ownerId: user.id, deletedAt: null, visibility: { not: 'PRIVATE' }, moderationState: 'APPROVED' },
      orderBy: { updatedAt: 'desc' },
      take: 50,
      include: { owner: { select: { displayName: true } } },
    });
    return rows.map((t) => this.tripCard(t));
  }

  /** The partner's own ACTIVE listings that a promotional post may link to. */
  async listPartnerListings(user: AuthenticatedUser): Promise<NewsListingLink[]> {
    if (!user.partnerId) return [];
    const [stays, restaurants] = await Promise.all([
      this.prisma.accommodation.findMany({
        where: { partnerId: user.partnerId, status: 'ACTIVE', deletedAt: null },
        select: { id: true, slug: true, name: true, city: true },
        take: 100,
      }),
      this.prisma.restaurant.findMany({
        where: { partnerId: user.partnerId, partnerStatus: 'ACTIVE', status: 'ACTIVE', deletedAt: null },
        select: { id: true, slug: true, name: true, city: true },
        take: 100,
      }),
    ]);
    return [
      ...stays.map((s) => ({ kind: 'ACCOMMODATION' as const, id: s.id, slug: String(s.slug), name: s.name, city: s.city })),
      ...restaurants.map((r) => ({ kind: 'RESTAURANT' as const, id: r.id, slug: String(r.slug), name: r.name, city: r.city })),
    ];
  }

  // ───────────── admin ─────────────

  async adminList(status: string | undefined, page = 0, size = 20): Promise<NewsPage> {
    const picked = STATUSES.find((s) => s === status?.toUpperCase());
    const safeSize = this.safeSize(size, 20);
    const safePage = Number.isInteger(page) && page >= 0 ? page : 0;
    const where: Prisma.NewsArticleWhereInput = picked ? { status: picked } : {};
    const [total, rows] = await Promise.all([
      this.prisma.newsArticle.count({ where }),
      this.prisma.newsArticle.findMany({
        where,
        orderBy: picked === 'PENDING' ? [{ submittedAt: 'asc' }] : [{ updatedAt: 'desc' }],
        skip: safePage * safeSize,
        take: safeSize,
      }),
    ]);
    return this.pageOf(await this.toItems(rows, null), safeSize, safePage, total);
  }

  async adminCounts(): Promise<Record<NewsStatus, number>> {
    const groups = await this.prisma.newsArticle.groupBy({ by: ['status'], _count: { _all: true } });
    const out: Record<NewsStatus, number> = { PENDING: 0, PUBLISHED: 0, REJECTED: 0, HIDDEN: 0 };
    for (const g of groups) if (g.status in out) out[g.status as NewsStatus] = g._count._all;
    return out;
  }

  async adminGet(id: number): Promise<NewsItem> {
    return (await this.toItems([await this.requireRow(id)], null))[0];
  }

  async adminCreateEditorial(admin: AuthenticatedUser, input: ArticleInput & { isFeatured?: unknown }): Promise<NewsItem> {
    const clean = cleanArticle(input);
    const now = new Date();
    const row = await this.prisma.newsArticle.create({
      data: {
        ...clean,
        slug: slugify(clean.title),
        readTime: estimateReadTime(clean.content),
        authorName: 'VivuGo',
        authorType: 'EDITORIAL',
        authorId: admin.id,
        status: 'PUBLISHED',
        isFeatured: input.isFeatured === true,
        publishedAt: now,
        submittedAt: now,
      },
    });
    await this.audit(admin, 'news.manage.global', row.id, null, { status: 'PUBLISHED', editorial: true });
    return (await this.toItems([row], null))[0];
  }

  async adminUpdate(admin: AuthenticatedUser, id: number, input: ArticleInput): Promise<NewsItem> {
    const row = await this.requireRow(id);
    const clean = cleanArticle({ ...input, title: input.title ?? row.title, content: input.content ?? row.content });
    const updated = await this.prisma.newsArticle.update({
      where: { id },
      data: { ...clean, readTime: estimateReadTime(clean.content) },
    });
    await this.audit(admin, 'news.manage.global', id, { title: row.title }, { title: updated.title });
    return (await this.toItems([updated], null))[0];
  }

  /** PENDING|HIDDEN|REJECTED -> PUBLISHED. */
  async approve(admin: AuthenticatedUser, id: number): Promise<NewsItem> {
    const row = await this.requireRow(id);
    if (row.status === 'PUBLISHED') throw new BadRequestException('Bài viết đã được đăng.');
    const updated = await this.prisma.newsArticle.update({
      where: { id },
      data: { status: 'PUBLISHED', moderationNote: null, publishedAt: row.publishedAt ?? new Date() },
    });
    await this.audit(admin, 'news.approve.global', id, { status: row.status }, { status: 'PUBLISHED' });
    return (await this.toItems([updated], null))[0];
  }

  /** PENDING -> REJECTED; the reason (>= 5 chars) is shown to the author. */
  async reject(admin: AuthenticatedUser, id: number, reason: unknown): Promise<NewsItem> {
    const note = cleanText(reason);
    if (note.length < NEWS_LIMITS.reasonMin) throw new BadRequestException('Lý do từ chối cần tối thiểu 5 ký tự.');
    if (note.length > NEWS_LIMITS.reasonMax) throw new BadRequestException('Lý do từ chối quá dài.');
    const row = await this.requireRow(id);
    if (row.status !== 'PENDING') throw new BadRequestException('Chỉ có thể từ chối bài đang chờ duyệt.');
    const updated = await this.prisma.newsArticle.update({
      where: { id },
      data: { status: 'REJECTED', moderationNote: note },
    });
    await this.audit(admin, 'news.reject.global', id, { status: row.status }, { status: 'REJECTED', note });
    return (await this.toItems([updated], null))[0];
  }

  /** PUBLISHED -> HIDDEN. */
  async hide(admin: AuthenticatedUser, id: number, note?: unknown): Promise<NewsItem> {
    const row = await this.requireRow(id);
    if (row.status !== 'PUBLISHED') throw new BadRequestException('Chỉ có thể ẩn bài đã đăng.');
    const reason = cleanText(note) || null;
    const updated = await this.prisma.newsArticle.update({
      where: { id },
      data: { status: 'HIDDEN', moderationNote: reason },
    });
    await this.audit(admin, 'news.manage.global', id, { status: row.status }, { status: 'HIDDEN', note: reason });
    return (await this.toItems([updated], null))[0];
  }

  async setFeatured(admin: AuthenticatedUser, id: number, featured: boolean): Promise<NewsItem> {
    await this.requireRow(id);
    const updated = await this.prisma.newsArticle.update({ where: { id }, data: { isFeatured: featured } });
    await this.audit(admin, 'news.manage.global', id, null, { isFeatured: featured });
    return (await this.toItems([updated], null))[0];
  }

  // ───────────── internals ─────────────

  private async verifyPartnerListing(user: AuthenticatedUser, accommodationId: unknown, restaurantId: unknown) {
    // partnerId always comes from the authenticated principal, never from the request body.
    if (!user.partnerId) throw new ForbiddenException('Chỉ đối tác mới có thể đăng bài quảng bá.');
    const stayId = typeof accommodationId === 'string' && accommodationId ? accommodationId : null;
    const foodId = typeof restaurantId === 'string' && restaurantId ? restaurantId : null;
    if ((stayId ? 1 : 0) + (foodId ? 1 : 0) !== 1) {
      throw new BadRequestException('Bài quảng bá phải gắn với đúng một cơ sở của bạn.');
    }
    const partner = await this.prisma.partnerProfile.findUnique({
      where: { id: user.partnerId },
      select: { businessName: true },
    });
    if (stayId) {
      const stay = await this.prisma.accommodation.findFirst({
        where: { id: stayId, partnerId: user.partnerId, status: 'ACTIVE', deletedAt: null },
        select: { id: true },
      });
      if (!stay) throw new ForbiddenException('Bạn chỉ có thể gắn bài với cơ sở đang hoạt động của chính mình.');
    } else {
      const food = await this.prisma.restaurant.findFirst({
        where: { id: foodId as string, partnerId: user.partnerId, partnerStatus: 'ACTIVE', status: 'ACTIVE', deletedAt: null },
        select: { id: true },
      });
      if (!food) throw new ForbiddenException('Bạn chỉ có thể gắn bài với cơ sở đang hoạt động của chính mình.');
    }
    return { accommodationId: stayId, restaurantId: foodId, partnerName: partner?.businessName ?? user.displayName };
  }

  private async resolveAttachedTrips(userId: string, raw: unknown): Promise<string[]> {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw)) throw new BadRequestException('Danh sách lịch trình không hợp lệ.');
    const ids = [...new Set(raw.filter((v): v is string => typeof v === 'string' && v.length > 0))];
    if (ids.length > NEWS_LIMITS.maxAttachedTrips) {
      throw new BadRequestException(`Chỉ đính kèm tối đa ${NEWS_LIMITS.maxAttachedTrips} lịch trình.`);
    }
    if (ids.length === 0) return [];
    const trips = await this.prisma.trip.findMany({
      where: { id: { in: ids }, ownerId: userId, deletedAt: null, visibility: { not: 'PRIVATE' }, moderationState: 'APPROVED' },
      select: { id: true },
    });
    if (trips.length !== ids.length) {
      throw new BadRequestException('Chỉ có thể đính kèm lịch trình của bạn đã được chia sẻ công khai.');
    }
    return ids;
  }

  private async rankRecommended(pool: Row[], viewer: AuthenticatedUser | null): Promise<Row[]> {
    const terms = await this.viewerTerms(viewer);
    const now = new Date();
    return pool
      .map((row) => {
        const hay = `${row.category} ${row.destination ?? ''} ${row.title}`.toLowerCase();
        const match = terms.some((t) => hay.includes(t));
        return { row, score: recommendedScore(row, now, match) };
      })
      .sort((a, b) => b.score - a.score)
      .map((x) => x.row);
  }

  private async viewerTerms(viewer: AuthenticatedUser | null): Promise<string[]> {
    if (!viewer) return [];
    const [prefs, trips] = await Promise.all([
      this.prisma.userPreference.findUnique({ where: { userId: viewer.id }, select: { travelStyles: true } }),
      this.prisma.trip.findMany({
        where: { ownerId: viewer.id, deletedAt: null, destinationSummary: { not: null } },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { destinationSummary: true },
      }),
    ]);
    return [...(prefs?.travelStyles ?? []), ...trips.map((t) => t.destinationSummary ?? '')]
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length >= 3);
  }

  private async requirePublished(id: number) {
    const row = Number.isInteger(id)
      ? await this.prisma.newsArticle.findUnique({ where: { id }, select: { status: true } })
      : null;
    if (!row || row.status !== 'PUBLISHED') throw new NotFoundException('Không tìm thấy tin tức.');
  }

  private async requireRow(id: number): Promise<Row> {
    const row = Number.isInteger(id) ? await this.prisma.newsArticle.findUnique({ where: { id } }) : null;
    if (!row) throw new NotFoundException('Không tìm thấy bài viết.');
    return row;
  }

  private async likeCountOf(id: number): Promise<number> {
    const row = await this.prisma.newsArticle.findUnique({ where: { id }, select: { likeCount: true } });
    return row?.likeCount ?? 0;
  }

  private async audit(admin: AuthenticatedUser, action: string, id: number, before: unknown, after: unknown) {
    // audit_logs.target_id is a uuid and news ids are ints, so the actor is the target row and
    // the article id travels in the `after` payload.
    await recordAuditLog(this.prisma, {
      actorId: admin.id,
      action,
      targetType: 'NEWS_ARTICLE',
      targetId: admin.id,
      before,
      after: { articleId: id, ...(after as object) },
    }).catch(() => undefined);
  }

  private safeSize(size: number | undefined, fallback: number) {
    return Number.isInteger(size) && (size as number) > 0 ? Math.min(size as number, MAX_PAGE_SIZE) : fallback;
  }

  private pageOf(content: NewsItem[], size: number, number: number, totalElements: number): NewsPage {
    return { content, page: { size, number, totalElements, totalPages: Math.ceil(totalElements / size) } };
  }

  private tripCard(t: {
    id: string;
    title: string;
    destinationSummary: string | null;
    startDate: Date | null;
    endDate: Date | null;
    likeCount: number;
    useCount: number;
    owner?: { displayName: string | null } | null;
  }): NewsAttachedTrip {
    return {
      id: t.id,
      title: t.title,
      destinationSummary: t.destinationSummary,
      startDate: t.startDate ? t.startDate.toISOString().slice(0, 10) : null,
      endDate: t.endDate ? t.endDate.toISOString().slice(0, 10) : null,
      ownerName: t.owner?.displayName ?? null,
      likeCount: t.likeCount,
      useCount: t.useCount,
    };
  }

  /** Batch-hydrates author, listing link, attached trips and the viewer's like flag. */
  private async toItems(rows: Row[], viewer: AuthenticatedUser | null): Promise<NewsItem[]> {
    if (rows.length === 0) return [];
    const authorIds = [...new Set(rows.map((r) => r.authorId).filter((v): v is string => !!v))];
    const stayIds = [...new Set(rows.map((r) => r.accommodationId).filter((v): v is string => !!v))];
    const foodIds = [...new Set(rows.map((r) => r.restaurantId).filter((v): v is string => !!v))];
    const tripIds = [...new Set(rows.flatMap((r) => r.attachedTripIds))];
    const [authors, stays, foods, trips, likes] = await Promise.all([
      authorIds.length
        ? this.prisma.user.findMany({
            where: { id: { in: authorIds } },
            select: { id: true, displayName: true, avatarUrl: true },
          })
        : [],
      stayIds.length
        ? this.prisma.accommodation.findMany({
            where: { id: { in: stayIds } },
            select: { id: true, slug: true, name: true, city: true },
          })
        : [],
      foodIds.length
        ? this.prisma.restaurant.findMany({
            where: { id: { in: foodIds } },
            select: { id: true, slug: true, name: true, city: true },
          })
        : [],
      tripIds.length
        ? this.prisma.trip.findMany({
            where: { id: { in: tripIds }, deletedAt: null, visibility: { not: 'PRIVATE' }, moderationState: 'APPROVED' },
            include: { owner: { select: { displayName: true } } },
          })
        : [],
      viewer
        ? this.prisma.newsLike.findMany({
            where: { userId: viewer.id, articleId: { in: rows.map((r) => r.id) } },
            select: { articleId: true },
          })
        : [],
    ]);
    const authorMap = new Map(authors.map((a) => [a.id, a]));
    const stayMap = new Map(stays.map((s) => [s.id, s]));
    const foodMap = new Map(foods.map((f) => [f.id, f]));
    const tripMap = new Map(trips.map((t) => [t.id, t]));
    const likedSet = new Set(likes.map((l) => l.articleId));

    return rows.map((row) => {
      const user = row.authorId ? authorMap.get(row.authorId) : undefined;
      let listing: NewsListingLink | null = null;
      const stay = row.accommodationId ? stayMap.get(row.accommodationId) : undefined;
      const food = row.restaurantId ? foodMap.get(row.restaurantId) : undefined;
      if (stay) listing = { kind: 'ACCOMMODATION', id: stay.id, slug: String(stay.slug), name: stay.name, city: stay.city };
      else if (food) listing = { kind: 'RESTAURANT', id: food.id, slug: String(food.slug), name: food.name, city: food.city };
      const name =
        row.authorType === 'EDITORIAL' ? 'VivuGo' : row.authorName ?? user?.displayName ?? 'Thành viên VivuGo';
      return {
        id: row.id,
        title: row.title,
        excerpt: row.excerpt,
        content: row.content,
        image: row.image,
        category: row.category,
        destination: row.destination,
        readTime: row.readTime,
        isFeatured: row.isFeatured,
        authorName: row.authorName,
        author: {
          type: row.authorType,
          name,
          avatarUrl: row.authorType === 'USER' ? user?.avatarUrl ?? null : null,
        },
        authorType: row.authorType,
        viewCount: row.viewCount,
        likeCount: row.likeCount,
        liked: likedSet.has(row.id),
        status: row.status,
        moderationNote: row.moderationNote,
        listing,
        attachedTrips: row.attachedTripIds
          .map((id) => tripMap.get(id))
          .filter((t): t is NonNullable<typeof t> => !!t)
          .map((t) => this.tripCard(t)),
        publishedAt: row.publishedAt?.toISOString() ?? null,
        submittedAt: row.submittedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }
}
