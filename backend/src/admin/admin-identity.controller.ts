import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { AdminIdentityService } from './admin-identity.service';

class GrantRoleDto {
  @IsIn(['USER', 'PARTNER', 'ADMIN', 'OWNER'])
  role!: 'USER' | 'PARTNER' | 'ADMIN' | 'OWNER';
}

class RevokeRoleDto {
  @IsIn(['USER', 'PARTNER', 'ADMIN', 'OWNER'])
  role!: 'USER' | 'PARTNER' | 'ADMIN' | 'OWNER';
}

class UserQueryDto {
  @IsOptional()
  @IsString()
  q?: string;
}

class SetStatusDto {
  @IsIn(['ACTIVE', 'SUSPENDED'])
  status!: 'ACTIVE' | 'SUSPENDED';
}

/**
 * Portal identity management (users & roles).
 *
 * `user.read.global` / `user.manage.global` / `role.manage.global` are seeded
 * for ADMIN, while the service itself enforces the hierarchy: only OWNER may
 * assign/revoke ADMIN or OWNER or suspend accounts — ADMIN is limited to
 * USER/PARTNER.
 */
@ApiTags('admin-identity')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/identity')
export class AdminIdentityController {
  constructor(private readonly identity: AdminIdentityService) {}

  @Get('roles')
  @RequirePermissions('role.manage.global')
  listRoles(@CurrentUser() user: AuthenticatedUser) {
    return { data: this.identity.listAssignableRoles(user.roles) };
  }

  @Get('users')
  @RequirePermissions('user.read.global')
  async listUsers(@Query() query: UserQueryDto) {
    return { data: await this.identity.listUsers(query.q) };
  }

  @Post('users/:id/roles')
  @RequirePermissions('role.manage.global')
  async grantRole(
    @Param('id') id: string,
    @Body() dto: GrantRoleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return { data: await this.identity.grantRole(user.roles, id, dto.role, user.id) };
  }

  @Post('users/:id/roles/revoke')
  @RequirePermissions('role.manage.global')
  async revokeRole(
    @Param('id') id: string,
    @Body() dto: RevokeRoleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return { data: await this.identity.revokeRole(user.roles, id, dto.role) };
  }

  @Post('users/:id/status')
  @RequirePermissions('user.manage.global')
  async setStatus(
    @Param('id') id: string,
    @Body() dto: SetStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return { data: await this.identity.setUserStatus(user.roles, id, dto.status) };
  }
}
