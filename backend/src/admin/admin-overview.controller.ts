import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { AdminService } from './admin.service';

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin')
export class AdminOverviewController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  @RequirePermissions('analytics.read.global')
  async overview() {
    return { data: await this.admin.overview() };
  }

  @Get('pulse')
  @RequirePermissions('analytics.read.global')
  async pulse() {
    return { data: await this.admin.pulse() };
  }
}
