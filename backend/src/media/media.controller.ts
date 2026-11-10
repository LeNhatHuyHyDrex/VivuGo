import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { ConfirmUploadDto, MediaDecisionDto, MediaOrderDto, SignUploadDto } from './media.dto';
import { MediaService } from './media.service';

/**
 * Signed direct-upload tickets (API_CONTRACT §3A).
 *
 * The endpoint returns only public identifiers plus a signature; the Cloudinary API secret is never
 * exposed. Persisting the resulting asset (`POST /v1/media/confirm`) stays a separate follow-up, so
 * this route deliberately does not pretend an upload has been registered.
 */
@ApiTags('media')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post('sign')
  @RequirePermissions('media.upload.own')
  async sign(@CurrentUser() user: AuthenticatedUser, @Body() body: SignUploadDto) {
    return {
      data: await this.media.signUploadForUser({
        ownerType: body.owner_type,
        ownerId: (body.owner_type === 'AVATAR' || body.owner_type === 'UPLOAD') ? user.id : body.owner_id,
        resourceType: body.resource_type,
        publicId: body.public_id,
      }, user),
    };
  }

  @Post('confirm')
  @RequirePermissions('media.upload.own')
  async confirm(@CurrentUser() user: AuthenticatedUser, @Body() body: ConfirmUploadDto) {
    return {
      data: await this.media.confirmUpload({
        ownerType: body.owner_type,
        ownerId: body.owner_id,
        publicId: body.public_id,
        secureUrl: body.secure_url,
        resourceType: body.resource_type,
        format: body.format,
        width: body.width,
        height: body.height,
        bytes: body.bytes,
        sortOrder: body.sort_order,
      }, user),
    };
  }

  @Get('partner/accommodations/:ownerId')
  @RequirePermissions('media.upload.own')
  async partnerList(@Param('ownerId') ownerId: string, @CurrentUser() user: AuthenticatedUser) {
    return { data: await this.media.listForPartner(ownerId, user) };
  }

  @Get('partner/restaurants/:ownerId')
  @RequirePermissions('media.upload.own')
  async partnerRestaurantList(@Param('ownerId') ownerId: string, @CurrentUser() user: AuthenticatedUser) {
    return { data: await this.media.listForPartner(ownerId, user, 'RESTAURANT') };
  }

  @Post(':id/replace')
  @RequirePermissions('media.upload.own')
  async replace(@Param('id') id: string, @Body() body: ConfirmUploadDto, @CurrentUser() user: AuthenticatedUser) {
    return {
      data: await this.media.replace(id, {
        ownerType: body.owner_type,
        ownerId: body.owner_id,
        publicId: body.public_id,
        secureUrl: body.secure_url,
        resourceType: body.resource_type,
        format: body.format,
        width: body.width,
        height: body.height,
        bytes: body.bytes,
        sortOrder: body.sort_order,
      }, user),
    };
  }

  @Delete(':id')
  @RequirePermissions('media.upload.own')
  async archive(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return { data: await this.media.archive(id, user) };
  }

  @Patch(':id/cover')
  @RequirePermissions('media.upload.own')
  async cover(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return { data: await this.media.setCover(id, user) };
  }

  @Patch(':id/order')
  @RequirePermissions('media.upload.own')
  async order(@Param('id') id: string, @Body() body: MediaOrderDto, @CurrentUser() user: AuthenticatedUser) {
    return { data: await this.media.reorder(id, body.sort_order, user) };
  }

  @Get('admin/moderation')
  @RequirePermissions('media.moderate.global')
  async moderation(@Query('owner_id') ownerId?: string) {
    return { data: await this.media.listForModeration(ownerId) };
  }

  @Post('admin/:id/moderate')
  @RequirePermissions('media.moderate.global')
  async moderate(@Param('id') id: string, @Body() body: MediaDecisionDto, @CurrentUser() user: AuthenticatedUser) {
    return { data: await this.media.moderate(id, { action: body.action, reason: body.reason }, user) };
  }

  @Get(':ownerType/:ownerId')
  async list(@Param('ownerType') ownerType: string, @Param('ownerId') ownerId: string) {
    return { data: await this.media.listPublic(ownerType, ownerId) };
  }
}
