import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { InteractionService } from '../interactions/interaction.service';
import {
  UpdatePreferencesInput,
  UpdateProfileInput,
  UserPreferences,
  UserProfile,
} from './profile.types';

const MAX_DISPLAY_NAME = 80;
const MAX_LOCALE = 10;
const MAX_TIMEZONE = 64;
const MAX_BUDGET_LEVEL = 32;
const MAX_LIST_ITEMS = 20;
const MAX_LIST_ITEM_LENGTH = 40;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Legacy UI labels mapped to catalog entity types. */
const FAVORITE_TYPE_ALIASES: Record<string, string> = {
  ATTRACTION: 'PLACE',
  HOTEL: 'ACCOMMODATION',
};

export interface FavoriteRef {
  entityType: string;
  entityId: string;
  createdAt: string;
}

/** `en-US`, `vi`, `vi-VN` — BCP-47 style language tags only. */
const LOCALE_PATTERN = /^[a-z]{2}(-[A-Z]{2})?$/;

type UserRow = Prisma.UserGetPayload<Record<string, never>>;
type PreferenceRow = Prisma.UserPreferenceGetPayload<Record<string, never>>;

/**
 * Account & settings for the authenticated user (API_CONTRACT §2.1).
 *
 * Every method is scoped by the caller's own user id — there is no way to read or write another
 * account, so no ownership check beyond the id itself is needed.
 */
@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly interactions?: InteractionService,
  ) {}

  async getProfile(userId: string): Promise<UserProfile> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    // A soft-deleted account is treated as gone rather than returned.
    if (!user || user.deletedAt) throw new NotFoundException('User profile not found.');
    return this.toProfile(user);
  }

  async updateProfile(userId: string, patch: UpdateProfileInput): Promise<UserProfile> {
    await this.getProfile(userId);

    const data: Prisma.UserUpdateInput = {};
    if (patch.displayName !== undefined) data.displayName = this.optionalText(patch.displayName, MAX_DISPLAY_NAME, 'displayName');
    if (patch.avatarUrl !== undefined) data.avatarUrl = this.optionalUrl(patch.avatarUrl);
    if (patch.locale !== undefined) data.locale = this.locale(patch.locale);
    if (patch.timezone !== undefined) data.timezone = this.timezone(patch.timezone);

    const updated = await this.prisma.user.update({ where: { id: userId }, data });
    return this.toProfile(updated);
  }

  /** Returns schema defaults when the row has not been created yet (first settings visit). */
  async getPreferences(userId: string): Promise<UserPreferences> {
    const preferences = await this.prisma.userPreference.findUnique({ where: { userId } });
    if (!preferences) return this.defaultPreferences();
    return this.toPreferences(preferences);
  }

  async updatePreferences(
    userId: string,
    patch: UpdatePreferencesInput
  ): Promise<UserPreferences> {
    await this.getProfile(userId);

    const data: Prisma.UserPreferenceUpdateInput = {};
    if (patch.travelStyles !== undefined) data.travelStyles = this.stringList(patch.travelStyles, 'travelStyles');
    if (patch.dietary !== undefined) data.dietary = this.stringList(patch.dietary, 'dietary');
    if (patch.preferredTransport !== undefined)
      data.preferredTransport = this.stringList(patch.preferredTransport, 'preferredTransport');
    if (patch.budgetLevel !== undefined)
      data.budgetLevel = this.optionalText(patch.budgetLevel, MAX_BUDGET_LEVEL, 'budgetLevel');
    if (patch.notifyEmail !== undefined) data.notifyEmail = this.boolean(patch.notifyEmail, 'notifyEmail');
    if (patch.notifyPush !== undefined) data.notifyPush = this.boolean(patch.notifyPush, 'notifyPush');

    const saved = await this.prisma.userPreference.upsert({
      where: { userId },
      create: {
        userId,
        travelStyles: patch.travelStyles ? this.stringList(patch.travelStyles, 'travelStyles') : [],
        dietary: patch.dietary ? this.stringList(patch.dietary, 'dietary') : [],
        preferredTransport: patch.preferredTransport
          ? this.stringList(patch.preferredTransport, 'preferredTransport')
          : [],
        budgetLevel: patch.budgetLevel
          ? this.optionalText(patch.budgetLevel, MAX_BUDGET_LEVEL, 'budgetLevel')
          : null,
        notifyEmail: patch.notifyEmail ?? true,
        notifyPush: patch.notifyPush ?? true,
      },
      update: data,
    });
    return this.toPreferences(saved);
  }

  // ─── Saved places (favorites) ───

  /** Only persisted catalog rows can be favorited — never synthetic slugs. */
  private favoriteRef(entityType: string, entityId: string): { entityType: string; entityId: string } {
    const type = FAVORITE_TYPE_ALIASES[entityType?.trim().toUpperCase()] ?? entityType?.trim().toUpperCase();
    if (type !== 'PLACE' && type !== 'RESTAURANT' && type !== 'ACCOMMODATION') {
      throw new BadRequestException('entityType must be PLACE, RESTAURANT or ACCOMMODATION.');
    }
    if (typeof entityId !== 'string' || !UUID_PATTERN.test(entityId)) {
      throw new BadRequestException('entityId must be a catalog record id.');
    }
    return { entityType: type, entityId };
  }

  async listFavorites(userId: string): Promise<FavoriteRef[]> {
    const rows = await this.prisma.favorite.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { entityType: true, entityId: true, createdAt: true },
    });
    return rows.map((row) => ({
      entityType: row.entityType,
      entityId: row.entityId,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async addFavorite(userId: string, entityType: string, entityId: string): Promise<FavoriteRef> {
    const ref = this.favoriteRef(entityType, entityId);
    const existed = this.interactions
      ? await this.prisma.favorite
          .findUnique({ where: { userId_entityType_entityId: { userId, entityType: ref.entityType, entityId: ref.entityId } }, select: { userId: true } })
          .catch(() => null)
      : null;
    const row = await this.prisma.favorite.upsert({
      where: { userId_entityType_entityId: { userId, entityType: ref.entityType, entityId: ref.entityId } },
      create: { userId, entityType: ref.entityType, entityId: ref.entityId },
      update: {},
    });
    if (!existed) this.interactions?.track(userId, ref.entityType as 'PLACE', ref.entityId, 'favorite');
    return { entityType: row.entityType, entityId: row.entityId, createdAt: row.createdAt.toISOString() };
  }

  async removeFavorite(userId: string, entityType: string, entityId: string): Promise<{ deleted: boolean }> {
    const ref = this.favoriteRef(entityType, entityId);
    const result = await this.prisma.favorite.deleteMany({
      where: { userId, entityType: ref.entityType, entityId: ref.entityId },
    });
    if (result.count > 0) this.interactions?.track(userId, ref.entityType as 'PLACE', ref.entityId, 'unfavorite');
    return { deleted: result.count > 0 };
  }

  // ─── Validation helpers ───

  private optionalText(
    value: string | null | undefined,
    max: number,
    field: string
  ): string | null {
    if (value === null || value === undefined) return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (trimmed.length > max) throw new BadRequestException(`${field} must be at most ${max} characters.`);
    return trimmed;
  }

  /** Avatar must be an absolute http(s) URL so the client never renders an unsafe scheme. */
  private optionalUrl(value: string | null | undefined): string | null {
    if (value === null || value === undefined) return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (!/^https?:\/\//i.test(trimmed) || trimmed.length > 2048)
      throw new BadRequestException('avatarUrl must be an absolute http(s) URL.');
    return trimmed;
  }

  private locale(value: string): string {
    const trimmed = value.trim();
    if (!LOCALE_PATTERN.test(trimmed) || trimmed.length > MAX_LOCALE)
      throw new BadRequestException('locale must look like "vi-VN".');
    return trimmed;
  }

  private timezone(value: string): string {
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > MAX_TIMEZONE || /\s/.test(trimmed))
      throw new BadRequestException('timezone must be a valid IANA identifier.');
    return trimmed;
  }

  private stringList(value: unknown, field: string): string[] {
    if (!Array.isArray(value)) throw new BadRequestException(`${field} must be an array of strings.`);
    if (value.length > MAX_LIST_ITEMS)
      throw new BadRequestException(`${field} must have at most ${MAX_LIST_ITEMS} items.`);
    const cleaned: string[] = [];
    for (const item of value) {
      if (typeof item !== 'string') throw new BadRequestException(`${field} must be an array of strings.`);
      const trimmed = item.trim();
      if (!trimmed) continue;
      if (trimmed.length > MAX_LIST_ITEM_LENGTH)
        throw new BadRequestException(`${field} items must be at most ${MAX_LIST_ITEM_LENGTH} characters.`);
      if (!cleaned.includes(trimmed)) cleaned.push(trimmed);
    }
    return cleaned;
  }

  private boolean(value: unknown, field: string): boolean {
    if (typeof value !== 'boolean') throw new BadRequestException(`${field} must be a boolean.`);
    return value;
  }

  // ─── Mapping helpers ───

  private defaultPreferences(): UserPreferences {
    return {
      travelStyles: [],
      budgetLevel: null,
      dietary: [],
      preferredTransport: [],
      notifyEmail: true,
      notifyPush: true,
      updatedAt: null,
    };
  }

  private toProfile(row: UserRow): UserProfile {
    return {
      id: row.id,
      email: row.email,
      phone: row.phone,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl,
      locale: row.locale,
      timezone: row.timezone,
      primaryRole: row.primaryRole,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toPreferences(row: PreferenceRow): UserPreferences {
    return {
      travelStyles: row.travelStyles,
      budgetLevel: row.budgetLevel,
      dietary: row.dietary,
      preferredTransport: row.preferredTransport,
      notifyEmail: row.notifyEmail,
      notifyPush: row.notifyPush,
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
