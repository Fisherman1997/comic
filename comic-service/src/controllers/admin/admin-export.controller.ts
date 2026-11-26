import { Controller, Get, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminService } from '../../services/admin.service';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { RolesGuard } from '../../guards/roles.guard';
import { Roles } from '../../decorators/roles.decorator';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { ADMIN_ROLES } from '../../common/enums';

// 导出接口单独成控制器：类级不挂 guard，同一路由支持两种模式
// 1) ?dt=<一次性token> —— 浏览器直下无法带 Authorization，token 由 /export/download-token 颁发
// 2) 无 dt —— 走原 JWT 模式（verifyAdminRequest 手工校验，语义与 JwtAuthGuard+RolesGuard 一致）
@ApiTags('admin / 数据导出')
@Controller('admin/export')
export class AdminExportController {
  constructor(private readonly adminService: AdminService) {}

  @Get()
  async exportData(
    @Query('dt') dt: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (dt) {
      this.adminService.consumeDownloadToken(dt);
    } else {
      await this.adminService.verifyAdminRequest(req.headers.authorization);
    }

    const payload = await this.adminService.exportData();
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp =
      `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
      `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="comic-export-${stamp}.json"`,
    );
    res.json(payload);
  }

  // 签发一次性下载 token（60 秒有效、用后即焚），供前端拼 ?dt= 直下
  @Get('download-token')
  @ApiBearerAuth('admin-token')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ADMIN_ROLES)
  issueDownloadToken(@CurrentUser('id') operatorId: string) {
    return this.adminService.createDownloadToken(operatorId);
  }
}
