import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { AiControlService } from './ai-control.service';
import { AiFeatureKey, AiProviderCreateRequest, AiProviderUpdateRequest, PlaygroundRequest } from './control.types';

@Controller('ai/control')
export class AiControlController {
  constructor(private readonly control: AiControlService) {}

  @Get()
  async snapshot() {
    return { data: await this.control.snapshotPersisted() };
  }

  @Post('prompts/:key/:version/activate')
  async activate(@Param('key') key: string, @Param('version', ParseIntPipe) version: number) {
    return { data: await this.control.activatePromptPersisted(key, version) };
  }

  @Post('playground')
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
