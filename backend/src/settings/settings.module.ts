import { Body, Controller, Get, Module, Optional, Patch } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { DatabaseModule } from '../database/database.module';
import {
  WEBSITE_SETTINGS_KEY,
  WebsiteSettings,
  WebsiteSettingsUpdate,
  defaultWebsiteSettings,
  mergeWebsiteSettings,
} from './settings.types';

export class SettingsService {
  constructor(@Optional() private readonly prisma?: PrismaService) {}

  async get(): Promise<WebsiteSettings> {
    if (!this.prisma) return defaultWebsiteSettings();
    const setting = await this.prisma.systemSetting.findUnique({ where: { key: WEBSITE_SETTINGS_KEY } });
    return mergeWebsiteSettings(setting?.value);
  }

  async update(patch: WebsiteSettingsUpdate): Promise<WebsiteSettings> {
    const current = await this.get();
    const next: WebsiteSettings = {
      ...current,
      ...patch,
      socialLinks: { ...current.socialLinks, ...(patch.socialLinks ?? {}) },
      updatedAt: new Date().toISOString(),
    };
    if (this.prisma) {
      await this.prisma.systemSetting.upsert({
        where: { key: WEBSITE_SETTINGS_KEY },
        create: {
          key: WEBSITE_SETTINGS_KEY,
          value: next as unknown as Prisma.InputJsonValue,
          description: 'Website branding/content settings (site name, logos, chatbot, contacts).',
        },
        update: { value: next as unknown as Prisma.InputJsonValue },
      });
    }
    return next;
  }
}

@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get('website')
  async getWebsite() {
    return { data: await this.settings.get() };
  }

  @Patch('website')
  async updateWebsite(@Body() body: WebsiteSettingsUpdate) {
    return { data: await this.settings.update(body) };
  }
}

@Module({ imports: [DatabaseModule], controllers: [SettingsController], providers: [SettingsService], exports: [SettingsService] })
export class SettingsModule {}
