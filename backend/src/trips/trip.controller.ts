import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { TripGroupService } from './trip-group.service';
import { TripService } from './trip.service';
import { CreateTripInput, CustomizeTripInput, TripStatus, TripVisibility } from './trip.types';

@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('trips')
export class TripController {
  constructor(
    private readonly trips: TripService,
    private readonly groups: TripGroupService
  ) {}

  @Post()
  @RequirePermissions('trip.create.own')
  async create(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateTripInput) {
    return { data: await this.trips.create({ ...body, ownerId: user.id }) };
  }

  @Get()
  @RequirePermissions('trip.read.own')
  async list(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.trips.list(user.id) };
  }

  @Get(':id')
  @RequirePermissions('trip.read.own')
  async get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.trips.get(id, user.id) };
  }

  @Patch(':id/status')
  @RequirePermissions('trip.update.own')
  async transition(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { status: TripStatus }
  ) {
    return { data: await this.trips.transition(id, user.id, body.status) };
  }

  @Post(':id/publish')
  @RequirePermissions('trip.publish.own')
  async publish(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { visibility: Exclude<TripVisibility, 'PRIVATE'> }
  ) {
    return { data: await this.trips.publish(id, user.id, body.visibility) };
  }

  @Post(':id/derive')
  @RequirePermissions('trip.create.own')
  async derive(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.trips.derive(id, user.id) };
  }

  @Patch(':id/customize')
  @RequirePermissions('trip.update.own')
  async customize(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: CustomizeTripInput
  ) {
    return { data: await this.trips.customize(id, user.id, body) };
  }

  @Post(':id/customize/propose')
  @RequirePermissions('trip.update.own')
  async proposeAiCustomization(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body()
    body: {
      removeKinds?: import('./trip.types').TripItem['kind'][];
      rationale?: string;
    }
  ) {
    return { data: await this.trips.proposeAiCustomization(id, user.id, body) };
  }

  @Get(':id/lineage')
  @RequirePermissions('trip.read.own')
  async lineage(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.trips.lineage(id, user.id) };
  }

  @Get(':id/fingerprint')
  @RequirePermissions('trip.read.own')
  async fingerprint(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.trips.fingerprint(id, user.id) };
  }
}
