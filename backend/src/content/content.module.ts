import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { TripModule } from '../trips/trip.module';
import { AdminFeaturedController, AdminPlacesController, AdminSampleTripsController, PublicContentController } from './content.controllers';
import { FeaturedService } from './featured.service';
import { PlacesAdminService } from './places-admin.service';
import { SampleTripsService } from './sample-trips.service';

/** Admin-controlled content curation: home highlights, sample itineraries, destinations (places). */
@Module({
  imports: [CatalogModule, TripModule],
  controllers: [PublicContentController, AdminFeaturedController, AdminSampleTripsController, AdminPlacesController],
  providers: [FeaturedService, SampleTripsService, PlacesAdminService],
})
export class ContentModule {}
