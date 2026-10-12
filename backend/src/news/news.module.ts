import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { AdminNewsController } from './admin-news.controller';
import { NewsController } from './news.controller';
import { NewsService } from './news.service';
import { PressFeedService } from './press-feed.service';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [DatabaseModule, AuthModule, SettingsModule],
  controllers: [NewsController, AdminNewsController],
  providers: [NewsService, PressFeedService],
  exports: [NewsService],
})
export class NewsModule {}
