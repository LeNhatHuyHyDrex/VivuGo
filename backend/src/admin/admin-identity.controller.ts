import { Body, Controller, Get, Patch, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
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

class UpdateProfileDto {
  @IsOptional() @IsString() @MaxLength(80) displayName?: string;
  @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @IsOptional() @IsString() @MaxLength(500) avatarUrl?: string;
}

class SetPasswordDto {
  @IsString({ message: 'Mật khẩu không hợp lệ.' })
  @MinLength(8, { message: 'Mật khẩu phải từ 8 ký tự.' })
  @MaxLength(128)
  password!: string;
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

  @Get('users/:id')
  @RequirePermissions('user.read.global')
  async getUser(@Param('id') id: string) {
    return { data: await this.identity.getUserDetail(id) };
  }

  @Patch('users/:id')
  @RequirePermissions('user.manage.global')
  async updateUser(
    @Param('id') id: string,
    @Body() dto: UpdateProfileDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return { data: await this.identity.updateProfile(user.roles, user.id, id, dto) };
  }

  @Post('users/:id/password-reset-link')
  @RequirePermissions('user.manage.global')
  async passwordResetLink(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return { data: await this.identity.generatePasswordResetLink(user.roles, user.id, id) };
  }

  @Post('users/:id/password')
  @RequirePermissions('user.manage.global')
  async setPassword(
    @Param('id') id: string,
    @Body() dto: SetPasswordDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return { data: await this.identity.setPassword(user.roles, user.id, id, dto.password) };
  }

  @Post('users/:id/revoke-sessions')
  @RequirePermissions('user.manage.global')
  async revokeSessions(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return { data: await this.identity.revokeSessions(user.roles, user.id, id) };
  }
}
