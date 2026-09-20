import { Module } from '@nestjs/common';
import { CommunityController } from './community.controller';
import { CommunityService } from './community.service';
import { TripController } from './trip.controller';
import { TripService } from './trip.service';
import { TripGroupService } from './trip-group.service';

@Module({
  controllers: [TripController, CommunityController],
  providers: [TripService, CommunityService, TripGroupService],
  exports: [TripService, CommunityService, TripGroupService],
})
export class TripModule {}