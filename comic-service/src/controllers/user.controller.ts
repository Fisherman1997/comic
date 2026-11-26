import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ComicService } from '../services/comic.service';
import { ImportUserDataDto } from '../dto/user.dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';

@Controller('user')
export class UserController {
  constructor(private comicService: ComicService) {}

  // 导出用户数据（漫画列表）
  @Get('export')
  @UseGuards(JwtAuthGuard)
  async exportUserData(@Request() req) {
    try {
      const comics = await this.comicService.findByUserId(req.user.id);

      return {
        success: true,
        data: {
          comics,
          user: {
            id: req.user.id,
            username: req.user.username,
            email: req.user.email,
          },
          exportDate: new Date().toISOString(),
          version: '1.0.0',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // 导入用户数据：去重、过滤本地 file:// 页面，导入的漫画归属当前登录用户
  @Post('import')
  @UseGuards(JwtAuthGuard)
  async importUserData(@Body() dto: ImportUserDataDto, @Request() req) {
    try {
      const result = await this.comicService.importForUser(
        req.user.id,
        dto.comics,
      );
      return {
        success: true,
        message: '导入完成',
        data: result,
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }
}
