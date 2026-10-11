import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Module,
  Optional,
  Param,
  Patch,
  Post,
  ServiceUnavailableException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { createHash } from 'node:crypto';
import { RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { DatabaseModule } from '../database/database.module';
import {
  WEBSITE_SETTINGS_KEY,
  WebsiteSettings,
  WebsiteSettingsUpdate,
  defaultWebsiteSettings,
  mergeWebsiteSettings,
  sanitizeWebsiteUpdate,
} from './settings.types';

const ASSET_FIELDS = { logo: 'logoUrl', mobileLogo: 'mobileLogoUrl', favicon: 'faviconUrl' } as const;
type AssetKind = keyof typeof ASSET_FIELDS;
const MAX_ASSET_BYTES = 2 * 1024 * 1024;
const ASSET_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/x-icon', 'image/vnd.microsoft.icon']);

export class SettingsService {
  constructor(@Optional() private readonly prisma?: PrismaService) {}

  async get(): Promise<WebsiteSettings> {
    if (!this.prisma) return defaultWebsiteSettings();
    const setting = await this.prisma.systemSetting.findUnique({ where: { key: WEBSITE_SETTINGS_KEY } });
    return mergeWebsiteSettings(setting?.value);
  }

  async update(raw: unknown): Promise<WebsiteSettings> {
    const patch: WebsiteSettingsUpdate = sanitizeWebsiteUpdate(raw);
    const current = await this.get();
    const next: WebsiteSettings = {
      ...current,
      ...patch,
      // A provided social map replaces the old one so a link can be removed.
      socialLinks: patch.socialLinks ?? current.socialLinks,
      announcement: { ...current.announcement, ...(patch.announcement ?? {}) },
      updatedAt: new Date().toISOString(),
    };
    if (this.prisma) {
      await this.prisma.systemSetting.upsert({
        where: { key: WEBSITE_SETTINGS_KEY },
        create: {
          key: WEBSITE_SETTINGS_KEY,
          value: next as unknown as Prisma.InputJsonValue,
          description: 'Website branding/content settings (logos, contacts, hero/footer copy, announcement, SEO, chatbot).',
        },
        update: { value: next as unknown as Prisma.InputJsonValue },
      });
    }
    return next;
  }

  /** Upload a brand image to Cloudinary (signed server-side) and store its URL in the settings. */
  async uploadAsset(kind: AssetKind, file: { buffer: Buffer; mimetype: string; size: number; originalname: string }): Promise<WebsiteSettings> {
    if (!ASSET_MIME.has(file.mimetype)) throw new BadRequestException('Chỉ nhận ảnh PNG, JPG, WEBP, SVG hoặc ICO.');
    if (file.size > MAX_ASSET_BYTES) throw new BadRequestException('Ảnh tối đa 2 MB.');
    const cloud = process.env.CLOUDINARY_CLOUD_NAME;
    const key = process.env.CLOUDINARY_API_KEY;
    const secret = process.env.CLOUDINARY_API_SECRET;
    if (!cloud || !key || !secret) throw new ServiceUnavailableException('Chưa cấu hình Cloudinary trên máy chủ.');
    const timestamp = Math.floor(Date.now() / 1000);
    const params: Record<string, string | number> = { folder: 'vivugo/branding', public_id: `${kind}-${timestamp}`, timestamp };
    const signature = createHash('sha1')
      .update(Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&') + secret)
      .digest('hex');
    const form = new FormData();
    form.set('file', new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), file.originalname || `${kind}.png`);
    for (const [k, v] of Object.entries({ ...params, api_key: key, signature })) form.set(k, String(v));
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: 'POST', body: form, signal: AbortSignal.timeout(30_000) });
    const body = (await response.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
    if (!response.ok || !body.secure_url) throw new ServiceUnavailableException(`Tải ảnh lên thất bại${body.error?.message ? `: ${body.error.message}` : ''}.`);
    return this.update({ [ASSET_FIELDS[kind]]: body.secure_url });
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
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('settings.manage.global')
  async updateWebsite(@Body() body: unknown) {
    return { data: await this.settings.update(body) };
  }

  @Post('website/assets/:kind')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('settings.manage.global')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_ASSET_BYTES, files: 1 } }))
  async uploadAsset(@Param('kind') kind: string, @UploadedFile() file?: { buffer: Buffer; mimetype: string; size: number; originalname: string }) {
    if (!(kind in ASSET_FIELDS)) throw new BadRequestException('Loại ảnh không hợp lệ (logo, mobileLogo, favicon).');
    if (!file?.buffer?.length) throw new BadRequestException('Thiếu tệp ảnh.');
    return { data: await this.settings.uploadAsset(kind as AssetKind, file) };
  }
}

@Module({ imports: [DatabaseModule], controllers: [SettingsController], providers: [SettingsService], exports: [SettingsService] })
export class SettingsModule {}
