import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { AuthenticatedUser } from '../auth/auth.types';
import { CatalogService } from '../catalog/catalog.service';
import { PrismaService } from '../database/prisma.service';
import { auditCuration } from './content-audit';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ['ACTIVE', 'INACTIVE'] as const;
const MAX_IMAGES = 8;

export interface PlaceInput {
  name: string;
  category: string | null;
  description: string | null;
  addressLine: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  status: (typeof STATUSES)[number];
  imageUrls: string[] | undefined;
}

export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function optText(raw: unknown, field: string, max: number): string | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string') throw new BadRequestException(`${field} không hợp lệ.`);
  const text = raw.trim();
  if (text.length > max) throw new BadRequestException(`${field} tối đa ${max} ký tự.`);
  return text || null;
}

function optCoord(raw: unknown, field: string, limit: number): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || Math.abs(n) > limit) throw new BadRequestException(`${field} không hợp lệ (|giá trị| ≤ ${limit}).`);
  return n;
}

/** Validates an admin Place payload. `partial` skips required checks for PATCH. */
export function parsePlaceInput(body: Record<string, unknown>, partial = false): Partial<PlaceInput> {
  const out: Partial<PlaceInput> = {};
  if (!partial || body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 2 || name.length > 160) throw new BadRequestException('Tên điểm đến phải từ 2 đến 160 ký tự.');
    out.name = name;
  }
  if (!partial || body.category !== undefined) out.category = optText(body.category, 'Danh mục', 80);
  if (!partial || body.description !== undefined) out.description = optText(body.description, 'Mô tả', 5000);
  if (!partial || body.addressLine !== undefined) out.addressLine = optText(body.addressLine, 'Địa chỉ', 240);
  if (!partial || body.city !== undefined) out.city = optText(body.city, 'Thành phố', 80);
  if (!partial || body.lat !== undefined) out.lat = optCoord(body.lat, 'Vĩ độ', 90);
  if (!partial || body.lng !== undefined) out.lng = optCoord(body.lng, 'Kinh độ', 180);
  if (!partial || body.status !== undefined) {
    const status = body.status ?? 'ACTIVE';
    if (!(STATUSES as readonly unknown[]).includes(status)) throw new BadRequestException('Trạng thái phải là ACTIVE hoặc INACTIVE.');
    out.status = status as PlaceInput['status'];
  }
  if (body.imageUrls !== undefined) {
    if (!Array.isArray(body.imageUrls) || body.imageUrls.length > MAX_IMAGES) throw new BadRequestException(`Tối đa ${MAX_IMAGES} ảnh.`);
    const urls = body.imageUrls.map((url) => String(url).trim()).filter(Boolean);
    for (const url of urls) {
      if (!/^https:\/\/[^\s]+$/i.test(url) || url.length > 1000) throw new BadRequestException('Ảnh phải là đường dẫn https hợp lệ.');
    }
    out.imageUrls = [...new Set(urls)];
  }
  if ((out.lat === null) !== (out.lng === null) && out.lat !== undefined && out.lng !== undefined) {
    throw new BadRequestException('Cần nhập đủ cả vĩ độ và kinh độ.');
  }
  return out;
}

@Injectable()
export class PlacesAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
  ) {}

  private async images(placeIds: string[]) {
    if (placeIds.length === 0) return new Map<string, string[]>();
    const rows = await this.prisma.mediaAsset.findMany({
      where: { ownerType: 'PLACE', ownerId: { in: placeIds }, deletedAt: null },
      orderBy: { sortOrder: 'asc' },
      select: { ownerId: true, secureUrl: true },
    });
    const map = new Map<string, string[]>();
    for (const row of rows) map.set(row.ownerId, [...(map.get(row.ownerId) ?? []), row.secureUrl]);
    return map;
  }

  private view(row: Prisma.PlaceGetPayload<object>, imageUrls: string[]) {
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      category: row.category,
      description: row.description,
      addressLine: row.addressLine,
      city: row.city,
      lat: row.lat === null ? null : Number(row.lat),
      lng: row.lng === null ? null : Number(row.lng),
      status: row.status,
      imageUrls,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async list(query: { q?: string; city?: string; status?: string; page?: string }) {
    const status = (STATUSES as readonly string[]).includes(query.status ?? '') ? (query.status as PlaceInput['status']) : undefined;
    const term = query.q?.trim();
    const where: Prisma.PlaceWhereInput = {
      deletedAt: null,
      ...(status ? { status } : {}),
      ...(query.city?.trim() ? { city: { contains: query.city.trim(), mode: 'insensitive' } } : {}),
      ...(term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { addressLine: { contains: term, mode: 'insensitive' } }] } : {}),
    };
    const page = Math.max(0, Number.parseInt(query.page ?? '0', 10) || 0);
    const [rows, total] = await Promise.all([
      this.prisma.place.findMany({ where, orderBy: { updatedAt: 'desc' }, skip: page * 30, take: 30 }),
      this.prisma.place.count({ where }),
    ]);
    const images = await this.images(rows.map((row) => row.id));
    return { total, page, items: rows.map((row) => this.view(row, images.get(row.id) ?? [])) };
  }

  async get(id: string) {
    const row = await this.find(id);
    return this.view(row, (await this.images([id])).get(id) ?? []);
  }

  private async find(id: string) {
    if (!UUID.test(id)) throw new NotFoundException('Không tìm thấy điểm đến.');
    const row = await this.prisma.place.findFirst({ where: { id, deletedAt: null } });
    if (!row) throw new NotFoundException('Không tìm thấy điểm đến.');
    return row;
  }

  private async uniqueSlug(name: string, excludeId?: string): Promise<string> {
    const base = slugify(name) || 'diem-den';
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const slug = attempt === 0 ? base : `${base}-${attempt + 1}`;
      const clash = await this.prisma.place.findFirst({ where: { slug, ...(excludeId ? { id: { not: excludeId } } : {}) }, select: { id: true } });
      if (!clash) return slug;
    }
    return `${base}-${Date.now().toString(36)}`;
  }

  private async syncImages(placeId: string, urls: string[], actor: AuthenticatedUser) {
    const existing = await this.prisma.mediaAsset.findMany({ where: { ownerType: 'PLACE', ownerId: placeId, deletedAt: null } });
    const keep = new Set(urls);
    const stale = existing.filter((row) => !keep.has(row.secureUrl)).map((row) => row.id);
    if (stale.length) await this.prisma.mediaAsset.updateMany({ where: { id: { in: stale } }, data: { deletedAt: new Date() } });
    const have = new Set(existing.map((row) => row.secureUrl));
    for (const [index, url] of urls.entries()) {
      if (have.has(url)) {
        await this.prisma.mediaAsset.updateMany({ where: { ownerType: 'PLACE', ownerId: placeId, secureUrl: url, deletedAt: null }, data: { sortOrder: index, isCover: index === 0 } });
        continue;
      }
      await this.prisma.mediaAsset.create({
        data: {
          ownerType: 'PLACE',
          ownerId: placeId,
          cloudinaryPublicId: `external:${createHash('sha1').update(url).digest('hex').slice(0, 24)}`,
          secureUrl: url,
          resourceType: 'image',
          sortOrder: index,
          isCover: index === 0,
          moderationState: 'APPROVED',
          moderatedBy: actor.id,
          moderatedAt: new Date(),
          uploadedBy: actor.id,
        },
      });
    }
  }

  async create(actor: AuthenticatedUser, body: Record<string, unknown>) {
    const input = parsePlaceInput(body) as PlaceInput;
    const row = await this.prisma.place.create({
      data: {
        source: 'VIVUGO',
        slug: await this.uniqueSlug(input.name),
        name: input.name,
        nameNormalized: slugify(input.name).replace(/-/g, ' '),
        category: input.category,
        description: input.description,
        addressLine: input.addressLine,
        city: input.city,
        lat: input.lat,
        lng: input.lng,
        status: input.status,
        freshness: 'FRESH',
      },
    });
    if (input.imageUrls?.length) await this.syncImages(row.id, input.imageUrls, actor);
    this.catalog.invalidatePersisted();
    await auditCuration(this.prisma, actor, 'content.curate.global', 'place', row.id, undefined, { name: row.name, status: row.status });
    return this.get(row.id);
  }

  async update(actor: AuthenticatedUser, id: string, body: Record<string, unknown>) {
    const before = await this.find(id);
    const input = parsePlaceInput(body, true);
    const { imageUrls, ...fields } = input;
    const data: Prisma.PlaceUpdateInput = { ...fields };
    if (fields.name && fields.name !== before.name) data.nameNormalized = slugify(fields.name).replace(/-/g, ' ');
    const row = await this.prisma.place.update({ where: { id }, data });
    if (imageUrls) await this.syncImages(id, imageUrls, actor);
    this.catalog.invalidatePersisted();
    await auditCuration(this.prisma, actor, 'content.curate.global', 'place', id, { name: before.name, status: before.status }, { name: row.name, status: row.status });
    return this.get(id);
  }

  async remove(actor: AuthenticatedUser, id: string) {
    const before = await this.find(id);
    await this.prisma.place.update({ where: { id }, data: { deletedAt: new Date(), status: 'INACTIVE' } });
    this.catalog.invalidatePersisted();
    await auditCuration(this.prisma, actor, 'content.curate.global', 'place', id, { name: before.name, status: before.status }, { deleted: true });
    return { id };
  }
}
