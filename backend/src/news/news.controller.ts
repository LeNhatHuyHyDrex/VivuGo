import { Controller, Get, NotFoundException, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { NewsService } from './news.service';

/** Public news endpoints (API used by web News/Explore). Reads need no auth. */
@ApiTags('news')
@Controller('news')
export class NewsController {
  constructor(private readonly news: NewsService) {}

  @Get()
  async list(@Query('page') page?: string, @Query('size') size?: string) {
    return { data: await this.news.list(Number(page ?? 0), Number(size ?? 20)) };
  }

  @Get('search')
  async search(
    @Query('keyword') keyword?: string,
    @Query('page') page?: string,
    @Query('size') size?: string
  ) {
    return { data: await this.news.search(keyword ?? '', Number(page ?? 0), Number(size ?? 20)) };
  }

  @Get('category/:category')
  async listByCategory(
    @Param('category') category: string,
    @Query('page') page?: string,
    @Query('size') size?: string
  ) {
    return { data: await this.news.listByCategory(category, Number(page ?? 0), Number(size ?? 20)) };
  }

  @Get('featured')
  async featured(@Query('page') page?: string, @Query('size') size?: string) {
    return { data: await this.news.listFeatured(Number(page ?? 0), Number(size ?? 5)) };
  }

  @Get(':id')
  async getById(@Param('id', ParseIntPipe) id: number) {
    const item = await this.news.getById(id).catch(() => null);
    if (!item) throw new NotFoundException('Không tìm thấy tin tức.');
    return { data: item };
  }
}
