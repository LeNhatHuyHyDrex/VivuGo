import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { TripService } from './trip.service';
import { TripGroupService } from './trip-group.service';
import { CreateTripInput, CustomizeTripInput, TripStatus, TripVisibility } from './trip.types';

@Controller('trips')
export class TripController {
  constructor(private readonly trips: TripService, private readonly groups: TripGroupService) {}
  @Post() create(@Body() body: CreateTripInput) { return { data: this.trips.create(body) }; }
  @Get() list(@Query('ownerId') ownerId = '') { return { data: this.trips.list(ownerId) }; }
  @Get(':id') get(@Param('id') id: string, @Query('actorId') actorId = '') { return { data: this.trips.get(id, actorId) }; }
  @Patch(':id/status') transition(@Param('id') id: string, @Body() body: { actorId: string; status: TripStatus }) { return { data: this.trips.transition(id, body.actorId, body.status) }; }
  @Post(':id/publish') publish(@Param('id') id: string, @Body() body: { actorId: string; visibility: Exclude<TripVisibility, 'PRIVATE'> }) { return { data: this.trips.publish(id, body.actorId, body.visibility) }; }
  @Post(':id/derive') derive(@Param('id') id: string, @Body() body: { actorId: string }) { return { data: this.trips.derive(id, body.actorId) }; }
  @Patch(':id/customize') customize(@Param('id') id: string, @Body() body: CustomizeTripInput) { const { actorId, ...input } = body; return { data: this.trips.customize(id, actorId, input) }; }
  @Post(':id/customize/propose') proposeAiCustomization(@Param('id') id: string, @Body() body: { actorId: string; removeKinds?: import('./trip.types').TripItem['kind'][]; rationale?: string }) { return { data: this.trips.proposeAiCustomization(id, body.actorId, body) }; }
  @Get(':id/lineage') lineage(@Param('id') id: string, @Query('actorId') actorId = '') { return { data: this.trips.lineage(id, actorId) }; }
  @Get(':id/fingerprint') fingerprint(@Param('id') id: string, @Query('actorId') actorId = '') { return { data: this.trips.fingerprint(id, actorId) }; }
}
