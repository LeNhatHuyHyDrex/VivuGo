import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { RestaurantService } from './restaurant.service';

/** Partner: own restaurants (`restaurant.manage.own_property`) and their table bookings. */
@ApiTags('partner-restaurants')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('partner')
export class PartnerRestaurantController {
  constructor(private readonly restaurants: RestaurantService) {}

  @Get('restaurants')
  @RequirePermissions('restaurant.manage.own_property')
  async list(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.restaurants.listMine(user.id) };
  }

  @Post('restaurants')
  @RequirePermissions('restaurant.manage.own_property')
  async create(@CurrentUser() user: AuthenticatedUser, @Body() body: Record<string, unknown>) {
    return { data: await this.restaurants.create(user.id, body ?? {}) };
  }

  @Get('restaurants/:id')
  @RequirePermissions('restaurant.manage.own_property')
  async detail(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.restaurants.getMine(id, user.id) };
  }

  @Patch('restaurants/:id')
  @RequirePermissions('restaurant.manage.own_property')
  async update(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    return { data: await this.restaurants.update(id, user.id, body ?? {}) };
  }

  @Post('restaurants/:id/submit')
  @RequirePermissions('restaurant.manage.own_property')
  async submit(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.restaurants.submit(id, user.id) };
  }

  @Get('reservations')
  @RequirePermissions('reservation.manage.own_property')
  async reservations(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: string,
    @Query('restaurant_id') restaurantId?: string,
    @Query('from') from?: string
  ) {
    return { data: await this.restaurants.partnerReservations(user.id, { status: status || undefined, restaurantId: restaurantId || undefined, from: from || undefined }) };
  }

  @Post('reservations/:id/:action')
  @RequirePermissions('reservation.manage.own_property')
  async decide(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Param('action') action: string, @Body() body: { note?: string }) {
    const map = { confirm: 'CONFIRM', decline: 'DECLINE', complete: 'COMPLETE', 'no-show': 'NO_SHOW' } as const;
    const picked = map[action as keyof typeof map];
    if (!picked) return { data: null };
    return { data: await this.restaurants.decideReservation(id, user.id, picked, body?.note) };
  }
}

/** Public availability + traveller bookings. */
@ApiTags('restaurants')
@Controller()
export class RestaurantReservationController {
  constructor(private readonly restaurants: RestaurantService) {}

  @Get('restaurants/:idOrSlug/availability')
  async availability(@Param('idOrSlug') idOrSlug: string, @Query('date') date: string) {
    return { data: await this.restaurants.availability(idOrSlug, date ?? '') };
  }

  @Post('restaurants/:idOrSlug/reservations')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('reservation.create.own')
  async reserve(@CurrentUser() user: AuthenticatedUser, @Param('idOrSlug') idOrSlug: string, @Body() body: Record<string, unknown>) {
    return { data: await this.restaurants.reserve(idOrSlug, user.id, body ?? {}) };
  }

  @Get('me/reservations')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('reservation.create.own')
  async mine(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.restaurants.myReservations(user.id) };
  }

  @Post('me/reservations/:id/cancel')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('reservation.create.own')
  async cancel(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.restaurants.cancelMine(id, user.id) };
  }
}

/** Admin: approve partner restaurants and oversee every table booking. */
@ApiTags('admin-restaurants')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin')
export class AdminRestaurantController {
  constructor(private readonly restaurants: RestaurantService) {}

  @Get('restaurants')
  @RequirePermissions('restaurant.approve.global')
  async list(@Query('status') status?: string, @Query('q') q?: string) {
    return { data: await this.restaurants.adminList(status || undefined, q?.trim() || undefined) };
  }

  @Get('restaurants/:id')
  @RequirePermissions('restaurant.approve.global')
  async detail(@Param('id') id: string) {
    return { data: await this.restaurants.adminDetail(id) };
  }

  @Post('restaurants/:id/:action')
  @RequirePermissions('restaurant.approve.global')
  async decide(@Param('id') id: string, @Param('action') action: string, @Body() body: { reason?: string }) {
    const map = { approve: 'APPROVE', reject: 'REJECT', suspend: 'SUSPEND', reopen: 'REOPEN' } as const;
    const picked = map[action as keyof typeof map];
    if (!picked) return { data: null };
    return { data: await this.restaurants.adminDecide(id, picked, body?.reason) };
  }

  @Get('reservations')
  @RequirePermissions('reservation.read.global')
  async reservations(@Query('status') status?: string) {
    return { data: await this.restaurants.adminReservations(status || undefined) };
  }
}
