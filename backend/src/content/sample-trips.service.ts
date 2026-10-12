import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../database/prisma.service';
import { TripService } from '../trips/trip.service';
import { Trip } from '../trips/trip.types';
import { auditCuration } from './content-audit';

/**
 * Sample itineraries ("Lịch trình mẫu"). Policy: when at least one visible pinned trip exists the web
 * shows ONLY pinned trips (in admin order); otherwise it falls back to all approved public trips.
 */
@Injectable()
export class SampleTripsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly trips: TripService,
  ) {}

  async publicList(): Promise<{ data: Trip[]; curated: boolean }> {
    const pinned = await this.trips.listSamples();
    if (pinned.length > 0) return { data: pinned, curated: true };
    return { data: await this.trips.listPublic(), curated: false };
  }

  async adminList(filter: unknown, q?: string) {
    const mode = filter === 'candidates' ? 'candidates' : filter === 'all' ? 'all' : 'pinned';
    const term = q?.trim();
    const rows = await this.prisma.trip.findMany({
      where: {
        deletedAt: null,
        visibility: 'PUBLIC',
        moderationState: 'APPROVED',
        ...(mode === 'pinned' ? { isSample: true } : mode === 'candidates' ? { isSample: false } : {}),
        ...(term
          ? {
              OR: [
                { title: { contains: term, mode: 'insensitive' as const } },
                { destinationSummary: { contains: term, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      },
      include: { owner: { select: { displayName: true } }, days: { select: { id: true } } },
      orderBy: mode === 'pinned' ? [{ sampleOrder: 'asc' as const }] : [{ publishedAt: 'desc' as const }],
      take: 100,
    });
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      destination: row.destinationSummary ?? '',
      ownerName: row.owner?.displayName ?? null,
      days: row.days.length,
      likeCount: row.likeCount,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      isSample: row.isSample,
      sampleOrder: row.sampleOrder,
      sampleHidden: row.sampleHidden,
    }));
  }

  private async load(id: string) {
    const row = await this.prisma.trip.findFirst({ where: { id, deletedAt: null } });
    if (!row) throw new NotFoundException('Không tìm thấy lịch trình.');
    return row;
  }

  async pin(actor: AuthenticatedUser, id: string) {
    const row = await this.load(id);
    if (row.visibility !== 'PUBLIC' || row.moderationState !== 'APPROVED') {
      throw new BadRequestException('Chỉ ghim được lịch trình công khai đã được duyệt.');
    }
    if (row.isSample) return { id, isSample: true };
    const last = await this.prisma.trip.findFirst({ where: { isSample: true }, orderBy: { sampleOrder: 'desc' }, select: { sampleOrder: true } });
    await this.prisma.trip.update({ where: { id }, data: { isSample: true, sampleHidden: false, sampleOrder: (last?.sampleOrder ?? -1) + 1 } });
    await auditCuration(this.prisma, actor, 'content.curate.global', 'trip', id, { isSample: false }, { isSample: true });
    return { id, isSample: true };
  }

  async unpin(actor: AuthenticatedUser, id: string) {
    await this.load(id);
    await this.prisma.trip.update({ where: { id }, data: { isSample: false, sampleOrder: null, sampleHidden: false } });
    await auditCuration(this.prisma, actor, 'content.curate.global', 'trip', id, { isSample: true }, { isSample: false });
    return { id, isSample: false };
  }

  async setHidden(actor: AuthenticatedUser, id: string, body: Record<string, unknown>) {
    if (typeof body.hidden !== 'boolean') throw new BadRequestException('Thiếu trạng thái ẩn/hiện.');
    const row = await this.load(id);
    if (!row.isSample) throw new BadRequestException('Lịch trình chưa được ghim làm mẫu.');
    await this.prisma.trip.update({ where: { id }, data: { sampleHidden: body.hidden } });
    await auditCuration(this.prisma, actor, 'content.curate.global', 'trip', id, { sampleHidden: row.sampleHidden }, { sampleHidden: body.hidden });
    return { id, sampleHidden: body.hidden };
  }

  /** `ids` is the full desired order of pinned trips. */
  async reorder(actor: AuthenticatedUser, body: Record<string, unknown>) {
    const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
    if (ids.length === 0 || new Set(ids).size !== ids.length) throw new BadRequestException('Danh sách thứ tự không hợp lệ.');
    const rows = await this.prisma.trip.findMany({ where: { id: { in: ids }, isSample: true }, select: { id: true } });
    if (rows.length !== ids.length) throw new BadRequestException('Danh sách thứ tự chứa lịch trình chưa được ghim.');
    await this.prisma.$transaction(ids.map((id, index) => this.prisma.trip.update({ where: { id }, data: { sampleOrder: index } })));
    await auditCuration(this.prisma, actor, 'content.curate.global', 'trip', ids[0], undefined, { order: ids });
    return { ids };
  }
}
