import { Module, forwardRef } from '@nestjs/common';
import { PersonalizationModule } from '../personalization/personalization.module';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';

@Module({
  imports: [forwardRef(() => PersonalizationModule)],
  controllers: [CatalogController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
