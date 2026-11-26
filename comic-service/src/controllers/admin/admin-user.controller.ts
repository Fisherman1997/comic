import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminService } from '../../services/admin.service';
import {
  ResetPasswordDto,
  UpdateUserDto,
  UserListQueryDto,
} from '../../dto/admin.dto';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { RolesGuard } from '../../guards/roles.guard';
import { Roles } from '../../decorators/roles.decorator';
import { CurrentUser } from '../../decorators/current-user.decorator';
import {
  ADMIN_ROLES,
  ADMIN_WRITE_ROLES,
  SUPER_ADMIN_ROLES,
} from '../../common/enums';

@ApiTags('admin / 用户')
@ApiBearerAuth('admin-token')
@Controller('admin/users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...ADMIN_ROLES)
export class AdminUserController {
  constructor(private readonly adminService: AdminService) {}

  @Get()
  list(@Query() query: UserListQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.adminService.getUser(id);
  }

  @Patch(':id')
  @Roles(...ADMIN_WRITE_ROLES)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser('id') operatorId: string,
  ) {
    return this.adminService.updateUser(id, dto, operatorId);
  }

  @Post(':id/reset-password')
  // 重置任意账号密码等于接管该账号，必须限定最高权限，否则 operator 可重置超管密码提权
  @Roles(...SUPER_ADMIN_ROLES)
  resetPassword(@Param('id') id: string, @Body() dto: ResetPasswordDto) {
    return this.adminService.resetUserPassword(id, dto);
  }

  @Delete(':id')
  @Roles(...SUPER_ADMIN_ROLES)
  remove(@Param('id') id: string, @CurrentUser('id') operatorId: string) {
    return this.adminService.deleteUser(id, operatorId);
  }
}
