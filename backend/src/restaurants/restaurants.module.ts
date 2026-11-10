import { InteractionModule } from '../interactions/interaction.module';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AdminRestaurantController, PartnerRestaurantController, RestaurantReservationController } from './restaurants.controller';
import { NotificationModule } from '../notifications/notification.module';
import { RestaurantService } from './restaurant.service';

@Module({
  imports: [DatabaseModule, NotificationModule, InteractionModule],
  controllers: [PartnerRestaurantController, RestaurantReservationController, AdminRestaurantController],
  providers: [RestaurantService],
  exports: [RestaurantService],
})
export class RestaurantsModule {}
