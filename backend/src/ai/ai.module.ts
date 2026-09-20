import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { LocationModule } from '../location/location.module';
import { AiController } from './ai.controller';
import { AiControlController } from './ai-control.controller';
import { AiToolService } from './ai-tool.service';
import { AiControlService } from './ai-control.service';
import { PlannerService } from './planner.service';

@Module({ imports: [CatalogModule, LocationModule], controllers: [AiController, AiControlController], providers: [AiToolService, AiControlService, PlannerService], exports: [AiToolService, AiControlService, PlannerService] })
export class AiModule {}
