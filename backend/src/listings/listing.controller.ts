import { Body, Controller, Get, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { ListingService } from './listing.service';

/**
 * Partner accommodation management (PA-09…PA-18).
 *
 * Every handler resolves the acting partner from the verified bearer token via `@CurrentUser`;
 * the old `x-user-id` header and `demo-partner-user` fallback are removed (RBAC §3.3). The service
 * layer still filters each query by that partner's own profile, so partner A can never read or
 * mutate partner B's listings.
 */
@ApiTags('partner-listings')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('partner')
export class ListingController {
  constructor(private readonly listingService: ListingService) {}

  @Get('accommodations')
  @RequirePermissions('accommodation.manage.own_property')
  async list(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.listingService.listListings(user.id) };
  }

  @Post('accommodations')
  @RequirePermissions('accommodation.manage.own_property')
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      name: string;
      description: string;
      city: string;
      address: string;
      /** Deprecated compatibility field. Real media must be uploaded and confirmed after creation. */
      media_count?: number;
      amenities?: string[];
      type?: string;
      lat?: number;
      lng?: number;
    }
  ) {
    return {
      data: await this.listingService.createListing({
        partnerUserId: user.id,
        name: body.name,
        description: body.description,
        city: body.city,
        address: body.address,
        mediaCount: body.media_count,
        amenities: body.amenities,
        type: body.type,
        lat: body.lat === undefined ? undefined : Number(body.lat),
        lng: body.lng === undefined ? undefined : Number(body.lng),
      }),
    };
  }

  @Get('accommodations/:id/readiness')
  @RequirePermissions('accommodation.manage.own_property')
  async readiness(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.listingService.readiness(id, user.id) };
  }

  @Post('accommodations/:id/activate')
  @RequirePermissions('accommodation.activate.own_property')
  async activate(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.listingService.activate(id, user.id) };
  }

  @Post('accommodations/:id/submit')
  @RequirePermissions('accommodation.manage.own_property')
  async submit(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.listingService.submitForReview(id, user.id) };
  }

  @Get('accommodations/:id/review-events')
  @RequirePermissions('accommodation.manage.own_property')
  async reviewEvents(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.listingService.reviewEvents(id, user.id) };
  }

  @Post('accommodations/:id/suspend')
  @RequirePermissions('accommodation.manage.own_property')
  async suspend(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.listingService.suspend(id, user.id) };
  }

  @Get('accommodations/:id/room-types')
  @RequirePermissions('room.manage.own_property')
  async rooms(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.listingService.listRoomTypes(id, user.id) };
  }

  @Post('accommodations/:id/room-types')
  @RequirePermissions('room.manage.own_property')
  async room(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body()
    body: {
      name: string;
      description: string;
      max_occupancy: number;
      max_adults: number;
      max_children: number;
      total_units: number;
      base_price_minor?: number;
    }
  ) {
    return {
      data: await this.listingService.createRoomType(
        {
          listingId: id,
          name: body.name,
          description: body.description,
          maxOccupancy: body.max_occupancy,
          maxAdults: body.max_adults,
          maxChildren: body.max_children,
          totalUnits: body.total_units,
          basePriceMinor: body.base_price_minor,
        },
        user.id
      ),
    };
  }

  @Patch('accommodations/:id')
  @RequirePermissions('accommodation.manage.own_property')
  async updateProfile(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    return { data: await this.listingService.updateProfile(id, user.id, body ?? {}) };
  }

  @Get('accommodations/:id')
  @RequirePermissions('accommodation.manage.own_property')
  async detail(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.listingService.getListing(id, user.id) };
  }

  @Get('accommodations/:id/policies')
  @RequirePermissions('accommodation.manage.own_property')
  async policies(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.listingService.listPolicies(id, user.id) };
  }

  @Get('room-types/:id/calendar')
  @RequirePermissions('rate.manage.own_property')
  async readCalendar(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query('from') from?: string,
    @Query('days') days?: string
  ) {
    return { data: await this.listingService.getCalendar(id, user.id, from, days ? Number(days) : 60) };
  }

  /** Price and availability for a whole date range in one call. */
  @Post('room-types/:id/calendar')
  @RequirePermissions('rate.manage.own_property', 'inventory.manage.own_property')
  async calendar(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { from: string; to: string; price_minor?: number; total_units?: number; status?: 'OPEN' | 'CLOSED' | 'STOP_SELL' }
  ) {
    return {
      data: await this.listingService.setCalendar(id, user.id, {
        from: body.from,
        to: body.to,
        priceMinor: body.price_minor,
        totalUnits: body.total_units,
        status: body.status,
      }),
    };
  }

  @Patch('room-types/:id')
  @RequirePermissions('room.manage.own_property')
  async updateRoom(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>
  ) {
    return {
      data: await this.listingService.updateRoomType(id, user.id, {
        name: body.name as string | undefined,
        description: body.description as string | undefined,
        maxOccupancy: body.max_occupancy as number | undefined,
        maxAdults: body.max_adults as number | undefined,
        maxChildren: body.max_children as number | undefined,
        totalUnits: body.total_units as number | undefined,
      }),
    };
  }

  @Put('room-types/:id/rates')
  @RequirePermissions('rate.manage.own_property')
  async rates(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body()
    body: {
      stay_date: string;
      price_minor: number;
      currency?: 'VND';
      min_stay_nights?: number;
      closed_to_arrival?: boolean;
      closed_to_departure?: boolean;
    }
  ) {
    return {
      data: await this.listingService.upsertRate(
        {
          roomTypeId: id,
          stayDate: body.stay_date,
          priceMinor: body.price_minor,
          currency: body.currency ?? 'VND',
          minStayNights: body.min_stay_nights ?? 1,
          closedToArrival: body.closed_to_arrival ?? false,
          closedToDeparture: body.closed_to_departure ?? false,
        },
        user.id
      ),
    };
  }

  @Put('room-types/:id/inventory')
  @RequirePermissions('inventory.manage.own_property')
  async inventory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body()
    body: {
      stay_date: string;
      total_units: number;
      status?: 'OPEN' | 'CLOSED' | 'STOP_SELL';
      booked_units?: number;
      held_units?: number;
      version?: number;
    }
  ) {
    return {
      data: await this.listingService.upsertInventory(
        {
          roomTypeId: id,
          stayDate: body.stay_date,
          totalUnits: body.total_units,
          status: body.status ?? 'OPEN',
          bookedUnits: body.booked_units,
          heldUnits: body.held_units,
          version: body.version,
        },
        user.id
      ),
    };
  }

  @Post('accommodations/:id/policies')
  @RequirePermissions('accommodation.manage.own_property')
  async policy(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body()
    body: {
      type:
        | 'CANCELLATION'
        | 'CHECK_IN_CHECK_OUT'
        | 'CHILDREN'
        | 'PETS'
        | 'PAYMENT'
        | 'HOUSE_RULES'
        | 'OTHER';
      title: string;
      description: string;
      is_refundable?: boolean;
      free_cancel_until_hours?: number;
    }
  ) {
    return {
      data: await this.listingService.upsertPolicy(
        {
          listingId: id,
          type: body.type,
          title: body.title,
          description: body.description,
          isRefundable: body.is_refundable,
          freeCancelUntilHours: body.free_cancel_until_hours,
        },
        user.id
      ),
    };
  }
}
