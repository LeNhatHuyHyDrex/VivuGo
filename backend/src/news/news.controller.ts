import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard, OptionalAuthGuard } from '../auth/firebase-auth.guard';
import { NewsArticleDto } from './news.dto';
import { NewsService } from './news.service';
import { PressFeedService } from './press-feed.service';
import { NewsSort } from './news.types';

const SORTS: NewsSort[] = ['recommended', 'latest', 'popular'];

/** News & community feed. Public reads show PUBLISHED posts only; authoring needs a login. */
@ApiTags('news')
@Controller('news')
export class NewsController {
  constructor(private readonly news: NewsService, private readonly pressFeed: PressFeedService) {}

  /** External press headlines (links only), separate from VivuGo's own news. */
  @Get('press')
  press(@Query('limit') limit?: string, @Query('q') q?: string) {
    return this.pressFeed.list({ limit: limit ? Number(limit) : undefined, q });
  }

  @Get()
  @UseGuards(OptionalAuthGuard)
  async list(
    @CurrentUser() viewer: AuthenticatedUser | null,
    @Query('page') page?: string,
    @Query('size') size?: string,
    @Query('sort') sort?: string,
    @Query('authorType') authorType?: string,
    @Query('category') category?: string,
    @Query('keyword') keyword?: string
  ) {
    return {
      data: await this.news.list(
        {
          page: Number(page ?? 0),
          size: Number(size ?? 20),
          sort: SORTS.find((s) => s === sort) ?? 'latest',
          authorType,
          category: category || undefined,
          keyword,
        },
        viewer
      ),
    };
  }

  @Get('search')
  @UseGuards(OptionalAuthGuard)
  async search(
    @CurrentUser() viewer: AuthenticatedUser | null,
    @Query('keyword') keyword?: string,
    @Query('page') page?: string,
    @Query('size') size?: string
  ) {
    return { data: await this.news.search(keyword ?? '', Number(page ?? 0), Number(size ?? 20), viewer) };
  }

  @Get('category/:category')
  @UseGuards(OptionalAuthGuard)
  async listByCategory(
    @CurrentUser() viewer: AuthenticatedUser | null,
    @Param('category') category: string,
    @Query('page') page?: string,
    @Query('size') size?: string
  ) {
    return { data: await this.news.listByCategory(category, Number(page ?? 0), Number(size ?? 20), viewer) };
  }

  @Get('featured')
  @UseGuards(OptionalAuthGuard)
  async featured(
    @CurrentUser() viewer: AuthenticatedUser | null,
    @Query('page') page?: string,
    @Query('size') size?: string
  ) {
    return { data: await this.news.listFeatured(Number(page ?? 0), Number(size ?? 5), viewer) };
  }

  // ── authoring (declared before `:id` so the literal segments win) ──

  @Get('mine')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('news.create.own')
  async mine(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.news.listMine(user, 'USER') };
  }

  @Get('mine/trips')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('news.create.own')
  async shareableTrips(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.news.listShareableTrips(user) };
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('news.create.own')
  async submit(@CurrentUser() user: AuthenticatedUser, @Body() body: NewsArticleDto) {
    return { data: await this.news.submitUserPost(user, body) };
  }

  @Get('partner/mine')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('news.create.own_property')
  async partnerMine(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.news.listMine(user, 'PARTNER') };
  }

  @Get('partner/listings')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('news.create.own_property')
  async partnerListings(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.news.listPartnerListings(user) };
  }

  @Post('partner')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('news.create.own_property')
  async submitPartner(@CurrentUser() user: AuthenticatedUser, @Body() body: NewsArticleDto) {
    return { data: await this.news.submitPartnerPost(user, body) };
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('news.create.own')
  async updateOwn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: NewsArticleDto
  ) {
    return { data: await this.news.updateOwn(user, id, body) };
  }

  @Post(':id/like')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('news.like.own')
  async like(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return { data: await this.news.like(id, user.id) };
  }

  @Delete(':id/like')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('news.like.own')
  async unlike(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return { data: await this.news.unlike(id, user.id) };
  }

  @Post(':id/view')
  @UseGuards(OptionalAuthGuard)
  async view(
    @CurrentUser() viewer: AuthenticatedUser | null,
    @Req() req: Request,
    @Param('id', ParseIntPipe) id: number
  ) {
    const key = viewer ? `u:${viewer.id}` : `ip:${req.ip ?? req.socket?.remoteAddress ?? 'unknown'}`;
    return { data: await this.news.recordView(id, key) };
  }

  @Get(':id')
  @UseGuards(OptionalAuthGuard)
  async getById(@CurrentUser() viewer: AuthenticatedUser | null, @Param('id', ParseIntPipe) id: number) {
    const item = await this.news.getById(id, viewer).catch(() => null);
    if (!item) throw new NotFoundException('Không tìm thấy tin tức.');
    return { data: item };
  }
}
