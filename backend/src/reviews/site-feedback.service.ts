import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { ReviewStatus } from './review.types';

const MAX_BODY_LENGTH = 2000;
const MIN_BODY_LENGTH = 10;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

const INCLUDE = {
  user: { select: { id: true, displayName: true, avatarUrl: true } },
} satisfies Prisma.SiteFeedbackInclude;
type Row = Prisma.SiteFeedbackGetPayload<{ include: typeof INCLUDE }>;

export interface SiteFeedbackView {
  id: string;
  rating: number;
  body: string;
  status: ReviewStatus;
  author: { id: string; displayName: string | null; avatarUrl: string | null };
  moderationNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SiteFeedbackList {
  data: SiteFeedbackView[];
  summary: { avg: number; count: number; distribution: Record<1 | 2 | 3 | 4 | 5, number> };
  /** The caller's own feedback (any status) so the form can show "edit" instead of "create". */
  mine: SiteFeedbackView | null;
}

/** Count of entries per star (1..5), zero-filled. */
export function distributionOf(groups: Array<{ rating: number; _count: { _all: number } }>): Record<1 | 2 | 3 | 4 | 5, number> {
  const out = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<1 | 2 | 3 | 4 | 5, number>;
  for (const group of groups) if (group.rating >= 1 && group.rating <= 5) out[group.rating as 1 | 2 | 3 | 4 | 5] = group._count._all;
  return out;
}

/**
 * Website-wide feedback. One entry per user (re-submitting edits it), published immediately and
 * hideable by an admin — the average shown publicly is computed only from PUBLISHED rows.
 */
@Injectable()
export class SiteFeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  async list(viewerId?: string, limit?: number): Promise<SiteFeedbackList> {
    const take = !limit || !Number.isInteger(limit) || limit < 1 ? DEFAULT_LIMIT : Math.min(limit, MAX_LIMIT);
    const where: Prisma.SiteFeedbackWhereInput = { status: 'PUBLISHED' };
    const [rows, aggregate, mine, groups] = await Promise.all([
      this.prisma.siteFeedback.findMany({ where, include: INCLUDE, orderBy: { updatedAt: 'desc' }, take }),
      this.prisma.siteFeedback.aggregate({ where, _avg: { rating: true }, _count: { _all: true } }),
      viewerId
        ? this.prisma.siteFeedback.findUnique({ where: { userId: viewerId }, include: INCLUDE })
        : Promise.resolve(null),
      this.prisma.siteFeedback.groupBy({ by: ['rating'], where, _count: { _all: true } }),
    ]);
    return {
      data: rows.map((row) => this.toView(row)),
      summary: {
        avg: Math.round((aggregate._avg.rating ?? 0) * 10) / 10,
        count: aggregate._count._all ?? 0,
        distribution: distributionOf(groups),
      },
      mine: mine ? this.toView(mine) : null,
    };
  }

  async mine(userId: string): Promise<SiteFeedbackView | null> {
    const row = await this.prisma.siteFeedback.findUnique({ where: { userId }, include: INCLUDE });
    return row ? this.toView(row) : null;
  }

  async submit(userId: string, input: { rating: number; body: string }): Promise<SiteFeedbackView> {
    if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5)
      throw new BadRequestException('Rating must be an integer from 1 to 5.');
    const body = (input.body ?? '').trim();
    if (body.length < MIN_BODY_LENGTH || body.length > MAX_BODY_LENGTH)
      throw new BadRequestException(`Feedback must be between ${MIN_BODY_LENGTH} and ${MAX_BODY_LENGTH} characters.`);

    const existing = await this.prisma.siteFeedback.findUnique({ where: { userId }, select: { status: true } });
    // A hidden/removed entry stays hidden when edited: editing must not bypass a moderation decision.
    const keepStatus = existing && existing.status !== 'PUBLISHED' && existing.status !== 'PENDING';
    const row = await this.prisma.siteFeedback.upsert({
      where: { userId },
      create: { userId, rating: input.rating, body, status: 'PUBLISHED' },
      update: { rating: input.rating, body, ...(keepStatus ? {} : { status: 'PUBLISHED' }) },
      include: INCLUDE,
    });
    return this.toView(row);
  }

  async listForModeration(status?: ReviewStatus, limit?: number): Promise<SiteFeedbackView[]> {
    const take = !limit || !Number.isInteger(limit) || limit < 1 ? 50 : Math.min(limit, 100);
    const rows = await this.prisma.siteFeedback.findMany({
      where: status ? { status } : {},
      include: INCLUDE,
      orderBy: { updatedAt: 'desc' },
      take,
    });
    return rows.map((row) => this.toView(row));
  }

  async moderate(id: string, moderatorId: string, action: 'PUBLISH' | 'HIDE', note?: string): Promise<SiteFeedbackView> {
    const trimmed = note?.trim() || null;
    if (action === 'HIDE' && !trimmed) throw new BadRequestException('A moderation note is required when hiding feedback.');
    const row = await this.prisma.siteFeedback.findUnique({ where: { id }, select: { id: true } });
    if (!row) throw new NotFoundException('Feedback not found.');
    const updated = await this.prisma.siteFeedback.update({
      where: { id },
      data: {
        status: action === 'PUBLISH' ? 'PUBLISHED' : 'HIDDEN',
        moderatedBy: moderatorId,
        moderatedAt: new Date(),
        moderationNote: trimmed,
      },
      include: INCLUDE,
    });
    return this.toView(updated);
  }

  private toView(row: Row): SiteFeedbackView {
    return {
      id: row.id,
      rating: row.rating,
      body: row.body,
      status: row.status as ReviewStatus,
      author: { id: row.user.id, displayName: row.user.displayName, avatarUrl: row.user.avatarUrl },
      moderationNote: row.moderationNote,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
