import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { AiControlService } from './ai-control.service';
import { AI_FEATURE_KEYS, featureMeta } from './ai-features';
import { ChatService } from './chat.service';
import { AiFeatureKey, AiProviderCreateRequest, AiProviderUpdateRequest, PlaygroundRequest } from './control.types';

/**
 * AI control plane. Every route is OWNER-level (the seed grants `ai.*.global` to OWNER only):
 * provider secrets, prompt activation and the playground must never be reachable anonymously.
 */
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@RequirePermissions('ai.provider.manage.global')
@Controller('ai/control')
export class AiControlController {
  constructor(
    private readonly control: AiControlService,
    private readonly chat: ChatService
  ) {}

  // ─── AI hub (per-feature config, playground, history, usage) ───

  @Get('hub')
  async hub() {
    const [settings, features, providers] = await Promise.all([
      this.control.hubSettings(),
      this.control.listFeatures(),
      this.control.listProviders(),
    ]);
    return { data: { settings, features, providers } };
  }

  @Patch('hub/settings')
  async hubSettings(@Body() body: { enabled?: boolean; defaultProviderId?: string | null }) {
    return { data: await this.control.updateHubSettings(body ?? {}) };
  }

  @Patch('features/:key')
  async updateFeature(@Param('key') key: string, @Body() body: unknown) {
    return { data: await this.control.updateFeature(this.feature(key), body) };
  }

  @Post('features/:key/reset')
  async resetFeature(@Param('key') key: string) {
    return { data: await this.control.resetFeature(this.feature(key)) };
  }

  @Get('features/:key/preview')
  async preview(@Param('key') key: string) {
    return { data: await this.control.preview(this.feature(key)) };
  }

  /** Real call through the same path the web uses, logged as PLAYGROUND. */
  @Post('features/:key/try')
  @RequirePermissions('ai.playground.run.global')
  async tryFeature(
    @Param('key') key: string,
    @Body() body: { message?: string; history?: Array<{ role: string; content: string }> }
  ) {
    const feature = this.feature(key);
    const message = String(body?.message ?? '').trim();
    if (!message) throw new BadRequestException('Hãy nhập nội dung để thử.');
    const history = (Array.isArray(body?.history) ? body.history : [])
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant'))
      .map((m) => ({ role: m.role as 'user' | 'assistant', content: String(m.content ?? '').slice(0, 1000) }));
    if (feature === 'chatbot.web') {
      const reply = await this.chat.chat(message, history, { source: 'PLAYGROUND' });
      return { data: { reply: reply.reply, sources: reply.sources, meta: reply.meta ?? null } };
    }
    if (featureMeta(feature)?.kind === 'RULES') throw new BadRequestException('Tính năng này chạy bằng quy tắc, không có mô hình để thử.');
    const result = await this.control.callFeature(feature, { user: message, history, source: 'PLAYGROUND' });
    return {
      data: {
        reply: result.text ?? result.error ?? '',
        sources: [],
        meta: { status: result.status, model: result.model, latencyMs: result.latencyMs, usage: result.usage, error: result.error, grounded: 0 },
      },
    };
  }

  @Get('logs')
  @RequirePermissions('ai.run.read.global')
  async logs(
    @Query('feature') feature?: string,
    @Query('status') status?: string,
    @Query('source') source?: string,
    @Query('q') q?: string,
    @Query('limit') limit?: string
  ) {
    return { data: await this.control.logs({ feature, status, source, q: q?.trim() || undefined, limit: Number(limit) || undefined }) };
  }

  @Get('usage')
  @RequirePermissions('ai.run.read.global')
  async usage(@Query('range') range?: string) {
    const picked = range === '24h' || range === '7d' || range === 'all' ? range : '30d';
    return { data: await this.control.usage(picked) };
  }

  private feature(key: string) {
    if (!(AI_FEATURE_KEYS as readonly string[]).includes(key)) throw new BadRequestException('Tính năng AI không tồn tại.');
    return key as (typeof AI_FEATURE_KEYS)[number];
  }

  @Get()
  async snapshot() {
    return { data: await this.control.snapshotPersisted() };
  }

  @Post('prompts/:key/:version/activate')
  @RequirePermissions('ai.prompt.manage.global')
  async activate(@Param('key') key: string, @Param('version', ParseIntPipe) version: number) {
    return { data: await this.control.activatePromptPersisted(key, version) };
  }

  @Post('playground')
  @RequirePermissions('ai.playground.run.global')
  async playground(@Body() body: PlaygroundRequest) {
    return { data: await this.control.runPlaygroundPersisted(body) };
  }

  // ─── Provider registry ───

  @Get('providers')
  async providers() {
    return { data: await this.control.listProviders() };
  }

  @Post('providers')
  async createProvider(@Body() body: AiProviderCreateRequest) {
    return { data: await this.control.createProvider(body) };
  }

  @Patch('providers/:id')
  async updateProvider(@Param('id') id: string, @Body() body: AiProviderUpdateRequest) {
    return { data: await this.control.updateProvider(id, body) };
  }

  @Delete('providers/:id')
  async deleteProvider(@Param('id') id: string) {
    return { data: await this.control.deleteProvider(id) };
  }

  @Post('providers/:id/test')
  async testProvider(@Param('id') id: string) {
    return { data: await this.control.testProvider(id) };
  }

  // ─── Per-feature provider assignment ───

  @Get('feature-assignments')
  async featureAssignments() {
    return { data: await this.control.listFeatureAssignments() };
  }

  @Post('feature-assignments/:feature')
  async assignFeature(
    @Param('feature') feature: AiFeatureKey,
    @Body() body: { providerId: string | null; modelId?: string }
  ) {
    return { data: await this.control.assignFeature(feature, body.providerId, body.modelId) };
  }
}
