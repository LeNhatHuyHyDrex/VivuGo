import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ClaimService } from './claim.service';

@Controller('partner/claims')
export class ClaimController {
  constructor(private readonly claimService: ClaimService) {}

  @Post()
  create(@Req() request: Request, @Body() body: { place_id: string }) {
    const userId = this.userId(request);
    return { data: this.claimService.create({ partnerUserId: userId, placeId: body.place_id, placeProvider: 'GOOGLE_PLACES' }) };
  }

  @Get(':id')
  get(@Req() request: Request, @Param('id') id: string) {
    return { data: this.claimService.get(id, this.userId(request)) };
  }

  @Post(':id/submit')
  submit(@Req() request: Request, @Param('id') id: string, @Body() body: { consent_at: string }) {
    return { data: this.claimService.submit(id, this.userId(request), body.consent_at) };
  }

  private userId(request: Request): string { return (request.headers['x-user-id'] as string | undefined)?.trim() || 'demo-partner-user'; }
}
