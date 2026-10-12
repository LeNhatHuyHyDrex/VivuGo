import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { EditorialArticleDto, NewsArticleDto, NewsFeatureDto, NewsReasonDto } from './news.dto';
import { NewsService } from './news.service';

/** Moderation queue + editorial CRUD for the news feed. */
@ApiTags('admin-news')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/news')
export class AdminNewsController {
  constructor(private readonly news: NewsService) {}

  @Get()
  @RequirePermissions('news.manage.global')
  async list(@Query('status') status?: string, @Query('page') page?: string, @Query('size') size?: string) {
    return { data: await this.news.adminList(status, Number(page ?? 0), Number(size ?? 20)) };
  }

  @Get('counts')
  @RequirePermissions('news.manage.global')
  async counts() {
    return { data: await this.news.adminCounts() };
  }

  @Post()
  @RequirePermissions('news.manage.global')
  async create(@CurrentUser() admin: AuthenticatedUser, @Body() body: EditorialArticleDto) {
    return { data: await this.news.adminCreateEditorial(admin, body) };
  }

  @Get(':id')
  @RequirePermissions('news.manage.global')
  async get(@Param('id', ParseIntPipe) id: number) {
    return { data: await this.news.adminGet(id) };
  }

  @Patch(':id')
  @RequirePermissions('news.manage.global')
  async update(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: NewsArticleDto
  ) {
    return { data: await this.news.adminUpdate(admin, id, body) };
  }

  @Post(':id/approve')
  @RequirePermissions('news.manage.global')
  async approve(@CurrentUser() admin: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return { data: await this.news.approve(admin, id) };
  }

  @Post(':id/reject')
  @RequirePermissions('news.manage.global')
  async reject(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: NewsReasonDto
  ) {
    return { data: await this.news.reject(admin, id, body.reason) };
  }

  @Post(':id/hide')
  @RequirePermissions('news.manage.global')
  async hide(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: NewsReasonDto
  ) {
    return { data: await this.news.hide(admin, id, body.reason) };
  }

  @Post(':id/feature')
  @RequirePermissions('news.manage.global')
  async feature(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: NewsFeatureDto
  ) {
    return { data: await this.news.setFeatured(admin, id, body.featured) };
  }
}
