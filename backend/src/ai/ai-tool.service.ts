import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { CatalogService } from '../catalog/catalog.service';
import { WeatherService } from '../location/weather.service';
import { AiToolName, PlannerRequest, ToolResult } from './ai.types';

@Injectable()
export class AiToolService {
  constructor(
    private readonly catalog: CatalogService,
    private readonly weather: WeatherService
  ) {}

  async execute<T>(
    tool: AiToolName,
    input: Record<string, unknown>,
    actor = 'ai-planner'
  ): Promise<ToolResult<T>> {
    if (!actor.trim()) throw new BadRequestException('AI tool actor is required.');
    const traceId = randomUUID();
    switch (tool) {
      case 'catalog.search':
        return (await this.catalogSearch(input, traceId)) as ToolResult<T>;
      case 'catalog.get':
        return (await this.catalogGet(input, traceId)) as ToolResult<T>;
      case 'weather.get':
        return this.weatherGet(input, traceId) as Promise<ToolResult<T>>;
      case 'ranking.score':
        return (await this.ranking(input, traceId)) as ToolResult<T>;
      case 'availability.get':
        throw new ServiceUnavailableException('Availability tool requires booking adapter wiring.');
      default:
        throw new BadRequestException('Unknown AI tool.');
    }
  }

  private async catalogSearch(input: Record<string, unknown>, traceId: string): Promise<ToolResult<unknown>> {
    const city = String(input.city ?? '');
    const query = String(input.query ?? '').toLowerCase();
    const data = (await this.catalog
      .listPersisted({ city: city || undefined, limit: Math.min(Number(input.limit ?? 20), 50) }))
      .data.filter(
        (item) =>
          !query ||
          item.name.toLowerCase().includes(query) ||
          item.description.toLowerCase().includes(query)
      );
    return {
      tool: 'catalog.search',
      data,
      provenance: {
        source: 'VIVUGO_CATALOG',
        freshness: data.some((item) => item.provenance.source.freshness === 'STALE')
          ? 'STALE'
          : 'FRESH',
        fetchedAt: new Date().toISOString(),
      },
      traceId,
    };
  }
  private async catalogGet(input: Record<string, unknown>, traceId: string): Promise<ToolResult<unknown>> {
    const slug = String(input.slug ?? '').trim();
    if (!slug) throw new BadRequestException('Catalog slug is required.');
    const data = await this.catalog.getPersistedBySlug(slug);
    if (!data) throw new NotFoundException('Catalog entity not found.');
    return {
      tool: 'catalog.get',
      data,
      provenance: {
        source: data.provenance.source.kind,
        freshness: data.provenance.source.freshness,
        fetchedAt: data.provenance.source.fetchedAt,
        providerRef: data.provenance.source.providerRef,
      },
      traceId,
    };
  }
  private async weatherGet(
    input: Record<string, unknown>,
    traceId: string
  ): Promise<ToolResult<unknown>> {
    const lat = Number(input.lat);
    const lng = Number(input.lng);
    const date = String(input.date ?? '');
    const data = await this.weather.weather({ lat, lng }, date);
    return {
      tool: 'weather.get',
      data,
      provenance: {
        source: data.providerUsed ?? 'WEATHER_PROVIDER',
        freshness: data.freshness === 'UNAVAILABLE' ? 'UNKNOWN' : data.freshness,
        fetchedAt: data.fetchedAt,
      },
      traceId,
    };
  }
  private async ranking(input: Record<string, unknown>, traceId: string): Promise<ToolResult<unknown>> {
    const ids = Array.isArray(input.entityIds) ? input.entityIds.map(String) : [];
    const all = (await this.catalog.listPersisted({ limit: 50 })).data;
    const data = ids
      .map((id) => all.find((item) => item.id === id))
      .filter(Boolean)
      .sort((a, b) => (b?.ranking.score ?? 0) - (a?.ranking.score ?? 0))
      .map((item) => ({
        entityId: item?.id,
        score: item?.ranking.score,
        reasons: item?.ranking.reasons,
      }));
    return {
      tool: 'ranking.score',
      data,
      provenance: {
        source: 'VIVUGO_RANKING_V1',
        freshness: 'FRESH',
        fetchedAt: new Date().toISOString(),
      },
      traceId,
    };
  }
}
