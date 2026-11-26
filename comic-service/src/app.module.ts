import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule, TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './modules/auth.module';
import { UserModule } from './modules/user.module';
import { ComicModule } from './modules/comic.module';
import { CommonModule } from './modules/common.module';
import { AdminModule } from './modules/admin.module';
import { dataSourceOptions } from './config/data-source';

@Module({
  imports: [
    // 配置模块
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    // 限流（默认宽松，admin 登录接口单独收紧）
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    // 全局异常过滤 + 审计拦截（@Global）
    CommonModule,
    // 数据库模块
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService): TypeOrmModuleOptions =>
        ({
          ...dataSourceOptions,
          host: configService.get('DB_HOST'),
          port: configService.get('DB_PORT')
            ? parseInt(String(configService.get('DB_PORT')), 10)
            : undefined,
          username: configService.get('DB_USERNAME'),
          password: configService.get('DB_PASSWORD'),
          database: configService.get('DB_DATABASE'),
        }) as TypeOrmModuleOptions,
      inject: [ConfigService],
    }),
    // 业务模块
    AuthModule,
    UserModule,
    ComicModule,
    AdminModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
