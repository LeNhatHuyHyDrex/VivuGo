import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { FeaturedService } from './featured.service';
import { PlacesAdminService } from './places-admin.service';
import { SampleTripsService } from './sample-trips.service';

type Body_ = Record<string, unknown>;

/** Public read of admin-curated content (no auth, never cached so admin changes show immediately). */
@Controller()
export class PublicContentController {
  constructor(
    private readonly featured: FeaturedService,
    private readonly samples: SampleTripsService,
  ) {}

  @Get('featured/home-highlights')
  async homeHighlights() {
    return this.featured.publicList('HOME_HIGHLIGHTS');
  }

  @Get('sample-trips')
  async sampleTrips() {
    return { data: await this.samples.publicList() };
  }
}

@ApiTags('admin-featured')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/featured')
export class AdminFeaturedController {
  constructor(private readonly featured: FeaturedService) {}

  @Get()
  @RequirePermissions('content.curate.global')
  async list(@Query('section') section?: string) {
    return { data: await this.featured.adminList(section) };
  }

  @Get('search')
  @RequirePermissions('content.curate.global')
  async search(@Query('q') q?: string, @Query('type') type?: string, @Query('city') city?: string) {
    return { data: await this.featured.adminSearch({ q, type, city }) };
  }

  @Post()
  @RequirePermissions('content.curate.global')
  async add(@CurrentUser() user: AuthenticatedUser, @Body() body: Body_) {
    return { data: await this.featured.add(user, body ?? {}) };
  }

  @Put('order')
  @RequirePermissions('content.curate.global')
  async reorder(@CurrentUser() user: AuthenticatedUser, @Body() body: Body_) {
    return { data: await this.featured.reorder(user, body ?? {}) };
  }

  @Put('settings')
  @RequirePermissions('content.curate.global')
  async settings(@CurrentUser() user: AuthenticatedUser, @Body() body: Body_) {
    return { data: await this.featured.setMax(user, body ?? {}) };
  }

  @Patch(':id')
  @RequirePermissions('content.curate.global')
  async update(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: Body_) {
    return { data: await this.featured.update(user, id, body ?? {}) };
  }

  @Delete(':id')
  @RequirePermissions('content.curate.global')
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.featured.remove(user, id) };
  }
}

@ApiTags('admin-sample-trips')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/sample-trips')
export class AdminSampleTripsController {
  constructor(private readonly samples: SampleTripsService) {}

  @Get()
  @RequirePermissions('content.curate.global')
  async list(@Query('filter') filter?: string, @Query('q') q?: string) {
    return { data: await this.samples.adminList(filter, q) };
  }

  @Put('order')
  @RequirePermissions('content.curate.global')
  async reorder(@CurrentUser() user: AuthenticatedUser, @Body() body: Body_) {
    return { data: await this.samples.reorder(user, body ?? {}) };
  }

  @Post(':id/pin')
  @RequirePermissions('content.curate.global')
  async pin(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.samples.pin(user, id) };
  }

  @Post(':id/unpin')
  @RequirePermissions('content.curate.global')
  async unpin(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.samples.unpin(user, id) };
  }

  @Patch(':id')
  @RequirePermissions('content.curate.global')
  async hide(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: Body_) {
    return { data: await this.samples.setHidden(user, id, body ?? {}) };
  }
}

@ApiTags('admin-places')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/places')
export class AdminPlacesController {
  constructor(private readonly places: PlacesAdminService) {}

  @Get()
  @RequirePermissions('content.curate.global')
  async list(@Query() query: { q?: string; city?: string; status?: string; page?: string }) {
    return { data: await this.places.list(query) };
  }

  @Get(':id')
  @RequirePermissions('content.curate.global')
  async get(@Param('id') id: string) {
    return { data: await this.places.get(id) };
  }

  @Post()
  @RequirePermissions('content.curate.global')
  async create(@CurrentUser() user: AuthenticatedUser, @Body() body: Body_) {
    return { data: await this.places.create(user, body ?? {}) };
  }

  @Patch(':id')
  @RequirePermissions('content.curate.global')
  async update(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: Body_) {
    return { data: await this.places.update(user, id, body ?? {}) };
  }

  @Delete(':id')
  @RequirePermissions('content.curate.global')
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.places.remove(user, id) };
  }
}
