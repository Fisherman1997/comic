import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';

import { User } from '../entities/user.entity';
import { Comic } from '../entities/comic.entity';
import { Chapter } from '../entities/chapter.entity';
import { Tag } from '../entities/tag.entity';
import { AdminAuditLog } from '../entities/admin-audit-log.entity';
import { SystemSetting } from '../entities/system-setting.entity';
import { AdminService } from '../services/admin.service';
import { AdminAuthController } from '../controllers/admin/admin-auth.controller';
import { AdminUserController } from '../controllers/admin/admin-user.controller';
import { AdminComicController } from '../controllers/admin/admin-comic.controller';
import { AdminMiscController } from '../controllers/admin/admin-misc.controller';
import { AdminExportController } from '../controllers/admin/admin-export.controller';
import { ComicModule } from './comic.module';

@Module({
  imports: [
    // 章节图片上传复用 ComicService（含图片落盘与失败回滚逻辑）
    ComicModule,
    TypeOrmModule.forFeature([
      User,
      Comic,
      Chapter,
      Tag,
      AdminAuditLog,
      SystemSetting,
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        // 不提供任何默认密钥：漏配 JWT_SECRET 时必须启动失败，而不是用源码里的公开密钥签发 token
        secret: config.get<string>('JWT_SECRET'),
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [
    AdminAuthController,
    AdminUserController,
    AdminComicController,
    AdminMiscController,
    AdminExportController,
  ],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
