import { Module, forwardRef } from '@nestjs/common';
import { PersonalizationModule } from '../personalization/personalization.module';
import { CatalogModule } from '../catalog/catalog.module';
import { LocationModule } from '../location/location.module';
import { AiController } from './ai.controller';
import { AiControlController } from './ai-control.controller';
import { AiToolService } from './ai-tool.service';
import { AiControlService } from './ai-control.service';
import { ChatService } from './chat.service';
import { PlannerService } from './planner.service';

@Module({ imports: [forwardRef(() => CatalogModule), forwardRef(() => LocationModule), forwardRef(() => PersonalizationModule)], controllers: [AiController, AiControlController], providers: [AiToolService, AiControlService, PlannerService, ChatService], exports: [AiToolService, AiControlService, PlannerService, ChatService] })
export class AiModule {}
