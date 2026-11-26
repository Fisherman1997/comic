import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminService } from '../../services/admin.service';
import {
  AuditLogQueryDto,
  CleanupQueryDto,
  TagUpsertDto,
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

@ApiTags('admin / 概览、标签、设置与维护')
@ApiBearerAuth('admin-token')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...ADMIN_ROLES)
export class AdminMiscController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  dashboard() {
    return this.adminService.dashboard();
  }

  @Get('statistics')
  statistics() {
    return this.adminService.statistics();
  }

  @Get('tags')
  listTags() {
    return this.adminService.listTags();
  }

  @Post('tags')
  @Roles(...ADMIN_WRITE_ROLES)
  createTag(@Body() dto: TagUpsertDto) {
    return this.adminService.createTag(dto);
  }

  @Patch('tags/:id')
  @Roles(...ADMIN_WRITE_ROLES)
  updateTag(@Param('id') id: string, @Body() dto: TagUpsertDto) {
    return this.adminService.updateTag(id, dto);
  }

  @Delete('tags/:id')
  @Roles(...ADMIN_WRITE_ROLES)
  deleteTag(@Param('id') id: string) {
    return this.adminService.deleteTag(id);
  }

  @Get('audit-logs')
  listAuditLogs(@Query() query: AuditLogQueryDto) {
    return this.adminService.listAuditLogs(query);
  }

  @Get('settings')
  getSettings() {
    return this.adminService.getSettings();
  }

  @Put('settings')
  @Roles(...SUPER_ADMIN_ROLES)
  updateSettings(@Body() body: Record<string, string>) {
    return this.adminService.updateSettings(body);
  }

  // 数据导出已移至 AdminExportController（支持 ?dt= 一次性 token 直下）

  @Post('import')
  @Roles(...ADMIN_WRITE_ROLES)
  importData(@Body() body: unknown, @CurrentUser('id') operatorId: string) {
    return this.adminService.importComics(body, operatorId);
  }

  @Get('maintenance/orphans')
  previewOrphans() {
    return this.adminService.cleanupOrphanFiles(false);
  }

  @Post('maintenance/cleanup')
  @Roles(...SUPER_ADMIN_ROLES)
  cleanup(@Query() query: CleanupQueryDto) {
    return this.adminService.cleanupOrphanFiles(query.confirm === 'true');
  }
}
