import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminService } from '../../services/admin.service';
import { AdminLoginDto, ChangePasswordDto } from '../../dto/admin.dto';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { RolesGuard } from '../../guards/roles.guard';
import { Roles } from '../../decorators/roles.decorator';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { ADMIN_ROLES } from '../../common/enums';

@ApiTags('admin / 认证')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly adminService: AdminService) {}

  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  login(@Body() dto: AdminLoginDto, @Req() request: Request) {
    return this.adminService.login(dto, request.ip);
  }

  @Get('profile')
  @ApiBearerAuth('admin-token')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ADMIN_ROLES)
  getProfile(@CurrentUser('id') id: string) {
    return this.adminService.getProfile(id);
  }

  // 续签：401 后用旧 token 换新 token。
  // 不挂 JwtAuthGuard —— 过期 token 会被守卫拦下，这里只验签名（ignoreExpiration）并复查账号状态，
  // 签名伪造不了、被禁用的账号在 service 内复查拒绝，等价于滚动续签
  @Post('refresh')
  @ApiBearerAuth('admin-token')
  refresh(@Req() request: Request) {
    return this.adminService.refreshFromRequest(request.headers.authorization);
  }

  @Post('change-password')
  @ApiBearerAuth('admin-token')
  @UseGuards(JwtAuthGuard, RolesGuard)
  // 修改自己的密码属于账号自助操作，只读角色（viewer）也应允许
  @Roles(...ADMIN_ROLES)
  changePassword(
    @CurrentUser('id') id: string,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.adminService.changePassword(id, dto);
  }
}
