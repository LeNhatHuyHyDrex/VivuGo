import { Module, forwardRef } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { CatalogModule } from '../catalog/catalog.module';
import { InteractionModule } from '../interactions/interaction.module';
import { LocationModule } from '../location/location.module';
import { PersonalizationController } from './personalization.controller';
import { PersonalizationService } from './personalization.service';
import { PersonalizationProfileService } from './profile.service';
import { RankerService } from './ranker.service';
@Module({ imports: [forwardRef(() => AiModule), forwardRef(() => CatalogModule), InteractionModule, forwardRef(() => LocationModule)], controllers: [PersonalizationController], providers: [PersonalizationService, PersonalizationProfileService, RankerService], exports: [PersonalizationService] })
export class PersonalizationModule {}
