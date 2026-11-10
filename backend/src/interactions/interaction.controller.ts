import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray } from 'class-validator';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { InteractionService } from './interaction.service';
import { MAX_BATCH } from './interaction.types';

export class RecordInteractionsDto {
  /** Items are validated field by field in the service (clear 400 messages, client-event whitelist). */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_BATCH)
  events!: Record<string, unknown>[];
}

@ApiTags('interactions')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller()
export class InteractionController {
  constructor(private readonly interactions: InteractionService) {}

  @Post('interactions')
  @RequirePermissions('me.update.own')
  async record(@CurrentUser() user: AuthenticatedUser, @Body() body: RecordInteractionsDto) {
    return { data: await this.interactions.recordFromClient(user.id, body.events) };
  }

  @Get('admin/interactions/stats')
  @RequirePermissions('ai.run.read.global')
  async stats() {
    return { data: await this.interactions.stats() };
  }
}
