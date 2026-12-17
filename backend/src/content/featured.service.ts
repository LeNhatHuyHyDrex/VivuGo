import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CatalogService } from '../catalog/catalog.service';
import { CatalogEntityType, CatalogItem } from '../catalog/catalog.types';
import { mixPopular } from './featured-popular';
import { PrismaService } from '../database/prisma.service';
import { auditCuration } from './content-audit';

export const FEATURED_SECTIONS = ['HOME_HIGHLIGHTS'] as const;
export type FeaturedSectionKey = (typeof FEATURED_SECTIONS)[number];
export const FEATURED_TYPES: CatalogEntityType[] = ['PLACE', 'RESTAURANT', 'ACCOMMODATION'];
export const DEFAULT_MAX_ITEMS = 8;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class FeaturedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
  ) {}

  private section(raw: unknown): FeaturedSectionKey {
    if (!(FEATURED_SECTIONS as readonly string[]).includes(String(raw))) {
      throw new BadRequestException('Khu vực nội dung không hợp lệ.');
    }
    return raw as FeaturedSectionKey;
  }

  private async maxItems(section: string): Promise<number> {
    const row = await this.prisma.featuredSection.findUnique({ where: { key: section } });
    return row?.maxItems ?? DEFAULT_MAX_ITEMS;
  }

  /** Public: the admin's picks when there are any; otherwise the best known sights, stays and restaurants, alternating. */
  async publicList(section: FeaturedSectionKey = 'HOME_HIGHLIGHTS'): Promise<{ data: CatalogItem[]; curated: boolean; maxItems: number }> {
    const [max, rows] = await Promise.all([
      this.maxItems(section),
      this.prisma.featuredItem.findMany({
        where: { sectionKey: section, active: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);
    const items = await this.catalog.resolvePersisted(rows.map((row) => ({ type: row.entityType, id: row.entityId })));
    if (items.length > 0) return { data: items.slice(0, max), curated: true, maxItems: max };
    const [PLACE, ACCOMMODATION, RESTAURANT] = await Promise.all(
      (['PLACE', 'ACCOMMODATION', 'RESTAURANT'] as const).map(async (type) => (await this.catalog.listAllPersisted({ type })).data),
    );
    return { data: mixPopular({ PLACE, ACCOMMODATION, RESTAURANT }, max), curated: false, maxItems: max };
  }

  async adminList(sectionRaw: unknown) {
    const section = this.section(sectionRaw ?? 'HOME_HIGHLIGHTS');
    const [maxItems, rows] = await Promise.all([
      this.maxItems(section),
      this.prisma.featuredItem.findMany({ where: { sectionKey: section }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
    ]);
    const resolved = await this.catalog.resolvePersisted(rows.map((row) => ({ type: row.entityType, id: row.entityId })));
    const byKey = new Map(resolved.map((item) => [`${item.type}:${item.id}`, item]));
    return {
      maxItems,
      items: rows.map((row) => {
        const item = byKey.get(`${row.entityType}:${row.entityId}`);
        return {
          id: row.id,
          entityType: row.entityType,
          entityId: row.entityId,
          sortOrder: row.sortOrder,
          active: row.active,
          // Not available => entity was deleted/deactivated; it is skipped publicly until restored.
          available: Boolean(item),
          name: item?.name ?? null,
          city: item?.location?.city ?? null,
          imageUrl: item?.media?.[0]?.url ?? null,
        };
      }),
    };
  }

  async adminSearch(query: { q?: string; type?: string; city?: string }) {
    if (query.type && !(FEATURED_TYPES as string[]).includes(query.type)) {
      throw new BadRequestException('Loại địa điểm không hợp lệ.');
    }
    const res = await this.catalog.searchPersisted({
      q: query.q?.trim() || undefined,
      city: query.city?.trim() || undefined,
      type: (query.type as CatalogEntityType | undefined) || undefined,
      limit: 30,
    });
    return res.data
      .filter((item) => UUID.test(item.id))
      .map((item) => ({
        entityType: item.type,
        entityId: item.id,
        name: item.name,
        city: item.location?.city ?? '',
        imageUrl: item.media?.[0]?.url ?? null,
      }));
  }

  private async entityExists(type: string, id: string): Promise<boolean> {
    const where = { id, status: 'ACTIVE' as const, deletedAt: null };
    if (type === 'PLACE') return Boolean(await this.prisma.place.findFirst({ where, select: { id: true } }));
    if (type === 'RESTAURANT') return Boolean(await this.prisma.restaurant.findFirst({ where, select: { id: true } }));
    return Boolean(await this.prisma.accommodation.findFirst({ where, select: { id: true } }));
  }

  async add(actor: AuthenticatedUser, body: Record<string, unknown>) {
    const section = this.section(body.sectionKey ?? 'HOME_HIGHLIGHTS');
    const entityType = String(body.entityType ?? '');
    const entityId = String(body.entityId ?? '');
    if (!FEATURED_TYPES.includes(entityType as CatalogEntityType)) throw new BadRequestException('Loại địa điểm không hợp lệ.');
    if (!UUID.test(entityId)) throw new BadRequestException('Mã địa điểm không hợp lệ.');
    if (!(await this.entityExists(entityType, entityId))) throw new NotFoundException('Không tìm thấy địa điểm đang hoạt động.');
    const dup = await this.prisma.featuredItem.findFirst({ where: { sectionKey: section, entityType, entityId } });
    if (dup) throw new BadRequestException('Địa điểm này đã có trong danh sách gợi ý.');
    const last = await this.prisma.featuredItem.findFirst({ where: { sectionKey: section }, orderBy: { sortOrder: 'desc' }, select: { sortOrder: true } });
    const row = await this.prisma.featuredItem.create({
      data: { sectionKey: section, entityType, entityId, sortOrder: (last?.sortOrder ?? -1) + 1, active: true, createdBy: actor.id },
    });
    await auditCuration(this.prisma, actor, 'content.curate.global', 'featured_item', row.id, undefined, { section, entityType, entityId });
    return row;
  }

  async update(actor: AuthenticatedUser, id: string, body: Record<string, unknown>) {
    if (typeof body.active !== 'boolean') throw new BadRequestException('Thiếu trạng thái hiển thị.');
    const before = await this.prisma.featuredItem.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Không tìm thấy mục gợi ý.');
    const row = await this.prisma.featuredItem.update({ where: { id }, data: { active: body.active } });
    await auditCuration(this.prisma, actor, 'content.curate.global', 'featured_item', id, { active: before.active }, { active: row.active });
    return row;
  }

  async remove(actor: AuthenticatedUser, id: string) {
    const before = await this.prisma.featuredItem.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Không tìm thấy mục gợi ý.');
    await this.prisma.featuredItem.delete({ where: { id } });
    await auditCuration(this.prisma, actor, 'content.curate.global', 'featured_item', id, { entityType: before.entityType, entityId: before.entityId }, undefined);
    return { id };
  }

  /** `ids` is the full desired order of the section's items. */
  async reorder(actor: AuthenticatedUser, body: Record<string, unknown>) {
    const section = this.section(body.sectionKey ?? 'HOME_HIGHLIGHTS');
    const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
    if (ids.length === 0 || new Set(ids).size !== ids.length) throw new BadRequestException('Danh sách thứ tự không hợp lệ.');
    const rows = await this.prisma.featuredItem.findMany({ where: { sectionKey: section, id: { in: ids } }, select: { id: true } });
    if (rows.length !== ids.length) throw new BadRequestException('Danh sách thứ tự chứa mục không tồn tại.');
    await this.prisma.$transaction(ids.map((id, index) => this.prisma.featuredItem.update({ where: { id }, data: { sortOrder: index } })));
    await auditCuration(this.prisma, actor, 'content.curate.global', 'featured_section', actor.id, undefined, { section, order: ids });
    return { ids };
  }

  async setMax(actor: AuthenticatedUser, body: Record<string, unknown>) {
    const section = this.section(body.sectionKey ?? 'HOME_HIGHLIGHTS');
    const max = Number(body.maxItems);
    if (!Number.isInteger(max) || max < 1 || max > 24) throw new BadRequestException('Số lượng hiển thị phải từ 1 đến 24.');
    const before = await this.maxItems(section);
    await this.prisma.featuredSection.upsert({
      where: { key: section },
      update: { maxItems: max, updatedBy: actor.id },
      create: { key: section, maxItems: max, updatedBy: actor.id },
    });
    await auditCuration(this.prisma, actor, 'content.curate.global', 'featured_section', actor.id, { section, maxItems: before }, { section, maxItems: max });
    return { maxItems: max };
  }
}
