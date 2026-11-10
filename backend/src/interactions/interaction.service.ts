import { BadRequestException, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import {
  ALL_EVENTS,
  CLIENT_EVENTS,
  ENTITY_TYPES,
  InteractionEntityType,
  InteractionInput,
  MAX_BATCH,
  RATE_LIMIT_EVENTS,
  RATE_LIMIT_WINDOW_MS,
  RecordResult,
} from './interaction.types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_CONTEXT_CHARS = 2000;

@Injectable()
export class InteractionService {
  private readonly logger = new Logger(InteractionService.name);
  private readonly rate = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly prisma: PrismaService) {}

  /** Client entry point: only the client-allowed events, per-user rate limit, 400 on malformed input. */
  async recordFromClient(userId: string, raw: unknown): Promise<RecordResult> {
    if (!Array.isArray(raw) || raw.length === 0) throw new BadRequestException('events must be a non-empty array.');
    if (raw.length > MAX_BATCH) throw new BadRequestException(`At most ${MAX_BATCH} events per request.`);
    const events = raw.map((item, index) => this.parse(item, index));
    this.consumeRate(userId, events.length);
    return this.record(userId, events);
  }

  /**
   * Resolves catalog entities (UUID or slug; unknown ones are dropped and counted) and stores the
   * rows. Duplicate (user, clientEventId) pairs are ignored but still count as accepted.
   */
  async record(userId: string, events: InteractionInput[]): Promise<RecordResult> {
    const resolved = await this.resolveEntities(events);
    const rows: Prisma.UserInteractionCreateManyInput[] = [];
    let dropped = 0;
    for (const event of events) {
      const entityId = resolved.get(this.key(event.entityType, event.entityId));
      if (!entityId) {
        dropped += 1;
        continue;
      }
      rows.push({
        userId,
        entityType: event.entityType,
        entityId,
        event: event.event,
        surface: event.surface ?? null,
        context: (event.context ?? undefined) as Prisma.InputJsonValue | undefined,
        modelVersion: event.modelVersion ?? null,
        clientEventId: event.clientEventId ?? null,
      });
    }
    if (rows.length > 0) await this.prisma.userInteraction.createMany({ data: rows, skipDuplicates: true });
    return { accepted: rows.length, dropped };
  }

  /** Fire-and-forget server-side event. Never throws and never delays the caller. */
  track(
    userId: string,
    entityType: InteractionEntityType,
    entityId: string,
    event: InteractionInput['event'],
    context?: Record<string, unknown>
  ): void {
    try {
      void this.record(userId, [{ entityType, entityId, event, surface: 'server', context: context ?? null }]).catch(
        (error: unknown) => this.logger.warn(`Interaction ${event} not recorded: ${(error as Error)?.message}`)
      );
    } catch (error) {
      this.logger.warn(`Interaction ${event} not recorded: ${(error as Error)?.message}`);
    }
  }

  async stats(): Promise<{
    total: number;
    distinctUsers: number;
    byEvent: Array<{ event: string; count: number }>;
    byDay: Array<{ day: string; count: number }>;
  }> {
    const since = new Date(Date.now() - 30 * 86_400_000);
    const [events, days, users, total] = await Promise.all([
      this.prisma.userInteraction.groupBy({ by: ['event'], _count: { _all: true } }),
      this.prisma.$queryRaw<Array<{ day: Date; count: bigint }>>`
        SELECT date_trunc('day', created_at) AS day, COUNT(*) AS count
        FROM user_interactions WHERE created_at >= ${since} GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(DISTINCT user_id) AS count FROM user_interactions`,
      this.prisma.userInteraction.count(),
    ]);
    return {
      total,
      distinctUsers: Number(users[0]?.count ?? 0),
      byEvent: events
        .map((row) => ({ event: row.event, count: row._count._all }))
        .sort((a, b) => b.count - a.count),
      byDay: days.map((row) => ({ day: new Date(row.day).toISOString().slice(0, 10), count: Number(row.count) })),
    };
  }

  // ─── internals ───

  private parse(item: unknown, index: number): InteractionInput {
    const at = `events[${index}]`;
    if (!item || typeof item !== 'object') throw new BadRequestException(`${at} must be an object.`);
    const o = item as Record<string, unknown>;
    const event = typeof o.event === 'string' ? o.event : '';
    if (!ALL_EVENTS.includes(event)) throw new BadRequestException(`${at}.event is not a known event.`);
    if (!(CLIENT_EVENTS as readonly string[]).includes(event))
      throw new BadRequestException(`${at}.event "${event}" is recorded by the server only.`);
    const entityType = typeof o.entityType === 'string' ? o.entityType.toUpperCase() : '';
    if (!(ENTITY_TYPES as readonly string[]).includes(entityType))
      throw new BadRequestException(`${at}.entityType must be PLACE, RESTAURANT or ACCOMMODATION.`);
    const entityId = typeof o.entityId === 'string' ? o.entityId.trim() : '';
    if (!entityId || entityId.length > 200) throw new BadRequestException(`${at}.entityId is required.`);
    return {
      entityType: entityType as InteractionEntityType,
      entityId,
      event: event as InteractionInput['event'],
      surface: this.shortText(o.surface, 40, `${at}.surface`),
      modelVersion: this.shortText(o.modelVersion, 40, `${at}.modelVersion`),
      clientEventId: this.shortText(o.clientEventId, 64, `${at}.clientEventId`),
      context: this.context(o.context, at),
    };
  }

  private shortText(value: unknown, max: number, field: string): string | null {
    if (value === undefined || value === null || value === '') return null;
    if (typeof value !== 'string' || value.length > max)
      throw new BadRequestException(`${field} must be a string of at most ${max} characters.`);
    return value;
  }

  private context(value: unknown, at: string): Record<string, unknown> | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'object' || Array.isArray(value))
      throw new BadRequestException(`${at}.context must be an object.`);
    if (JSON.stringify(value).length > MAX_CONTEXT_CHARS) throw new BadRequestException(`${at}.context is too large.`);
    return value as Record<string, unknown>;
  }

  private consumeRate(userId: string, count: number): void {
    const now = Date.now();
    const bucket = this.rate.get(userId);
    const current = !bucket || bucket.resetAt <= now ? { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS } : bucket;
    if (current.count + count > RATE_LIMIT_EVENTS) {
      this.rate.set(userId, current);
      throw new HttpException('Too many interaction events. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    current.count += count;
    this.rate.set(userId, current);
    if (this.rate.size > 5000) for (const [k, v] of this.rate) if (v.resetAt <= now) this.rate.delete(k);
  }

  private key(type: string, id: string): string {
    return `${type}|${id.toLowerCase()}`;
  }

  /** Map `${type}|${input id lowercased}` to the catalog UUID; absent entries do not exist. */
  private async resolveEntities(events: InteractionInput[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    for (const type of ENTITY_TYPES) {
      const ids = [...new Set(events.filter((e) => e.entityType === type).map((e) => e.entityId))];
      if (ids.length === 0) continue;
      const uuids = ids.filter((id) => UUID_RE.test(id));
      const slugs = ids.filter((id) => !UUID_RE.test(id));
      const where = { OR: [{ id: { in: uuids } }, { slug: { in: slugs } }] };
      const select = { id: true, slug: true };
      const rows =
        type === 'PLACE'
          ? await this.prisma.place.findMany({ where, select })
          : type === 'RESTAURANT'
            ? await this.prisma.restaurant.findMany({ where, select })
            : await this.prisma.accommodation.findMany({ where, select });
      for (const row of rows) {
        out.set(this.key(type, row.id), row.id);
        out.set(this.key(type, row.slug), row.id);
      }
    }
    return out;
  }
}
