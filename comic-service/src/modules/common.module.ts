import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminAuditLog } from '../entities/admin-audit-log.entity';
import { SystemSetting } from '../entities/system-setting.entity';
import { AuditLogService } from '../services/audit-log.service';
import { SystemSettingService } from '../services/system-setting.service';
import { AllExceptionsFilter } from '../common/filters/http-exception.filter';
import { AuditInterceptor } from '../common/interceptors/audit.interceptor';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([AdminAuditLog, SystemSetting])],
  providers: [
    AuditLogService,
    SystemSettingService,
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
  exports: [AuditLogService, SystemSettingService, TypeOrmModule],
})
export class CommonModule {}
