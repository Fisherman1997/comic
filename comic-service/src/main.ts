import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { existsSync } from 'fs';
import { join } from 'path';
import { json, urlencoded } from 'express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });

  // 导入接口可能携带较大的 JSON
  app.use(json({ limit: '20mb' }));
  app.use(urlencoded({ extended: true, limit: '20mb' }));

  // CORS 白名单：用逗号分隔多个来源；'*' 允许任意来源但不携带凭证
  // （credentials:true + 反射 origin 等于放行任意站点携带 cookie/token 跨域调用，生产环境务必配置白名单）
  // 管理后台与 API 同源托管时，后台请求不走跨域，此配置主要服务移动端/Web 独立前端
  const corsOrigins = (process.env.CORS_ORIGIN || '*')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const corsWildcard = corsOrigins.includes('*');
  app.enableCors({
    origin: corsWildcard ? true : corsOrigins,
    credentials: !corsWildcard,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  // 静态资源：上传的漫画图片
  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/uploads',
  });

  // 管理后台 SPA（生产同源托管）：构建产物放到 public/admin
  // 打包：pnpm package:release（或 comic-admin build 后 pnpm sync:admin）
  const adminDist = join(process.cwd(), 'public', 'admin');
  const adminIndex = join(adminDist, 'index.html');
  const hasAdmin = existsSync(adminIndex);
  if (hasAdmin) {
    app.useStaticAssets(adminDist, { prefix: '/' });
    // SPA 路由回退：非 API/上传/文档 的 GET 一律回落 index.html
    // （静态中间件先匹配真实文件，未命中才走到这里；/api/* 交给 Nest 路由）
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return next();
      }
      const path = req.path;
      if (path.startsWith('/api') || path.startsWith('/uploads')) {
        return next();
      }
      return res.sendFile(adminIndex);
    });
  }

  // 全局验证管道
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  // 全局前缀
  app.setGlobalPrefix('api');

  // Swagger 文档（管理后台接口）
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Comic Viewer Admin API')
    .setDescription('漫画阅读器管理后台接口文档')
    .setVersion('1.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'admin-token',
    )
    .build();
  SwaggerModule.setup(
    'api/docs',
    app,
    SwaggerModule.createDocument(app, swaggerConfig),
  );

  const port = process.env.PORT || 3000;
  await app.listen(port);

  console.log(`🚀 Server running on http://localhost:${port}`);
  console.log(`📚 Comic Viewer API is ready!`);
  if (hasAdmin) {
    console.log(`🛠️  Admin SPA: http://localhost:${port}/`);
  } else {
    console.log(`⚠️  Admin SPA not found (expected ${adminIndex}); run "pnpm sync:admin" after building comic-admin`);
  }
}
void bootstrap();
