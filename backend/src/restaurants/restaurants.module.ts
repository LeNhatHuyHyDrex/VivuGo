import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AdminRestaurantController, PartnerRestaurantController, RestaurantReservationController } from './restaurants.controller';
import { RestaurantService } from './restaurant.service';

@Module({
  imports: [DatabaseModule],
  controllers: [PartnerRestaurantController, RestaurantReservationController, AdminRestaurantController],
  providers: [RestaurantService],
  exports: [RestaurantService],
})
export class RestaurantsModule {}
