# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

这是一个漫画阅读平台，包含三个主要部分：
- **移动端**: React Native 移动应用 (comic-native)
- **管理后台**: React + Ant Design Web 控制台 (comic-admin)
- **后端**: NestJS API 服务 (comic-service)

## 项目结构

```
comic/
├── comic-native/          # React Native 移动端（读者 App）
│   ├── src/
│   │   ├── config/        # API 地址等环境配置
│   │   ├── screens/       # 页面组件
│   │   ├── services/      # API 和本地服务
│   │   ├── utils/         # 工具函数
│   │   ├── navigation/    # 路由导航
│   │   └── types/         # TypeScript 类型定义
│   ├── package.json
│   └── tsconfig.json
│
├── comic-admin/           # React + Ant Design 管理后台（Vite）
│   ├── src/
│   │   ├── pages/         # 路由页面（Dashboard/Comics/Users/...）
│   │   ├── layouts/       # AdminLayout 框架
│   │   ├── api/           # axios 客户端与类型
│   │   └── utils/         # 工具函数
│   └── package.json
│
└── comic-service/         # NestJS 后端服务
    ├── src/
    │   ├── controllers/   # 控制器（含 admin/ 子目录）
    │   ├── services/      # 业务逻辑
    │   ├── entities/      # 数据库实体
    │   ├── dto/           # 数据传输对象
    │   ├── modules/       # 模块
    │   ├── guards/        # 守卫
    │   ├── migrations/    # 数据库迁移
    │   └── config/        # 配置
    ├── package.json
    └── .env
```

## 核心功能

### 前端功能
- **用户认证**: 登录/注册
- **云端浏览**: 搜索云端漫画，支持下载
- **本地管理**: 本地漫画查看、搜索、导入导出
- **漫画阅读**: 章节选择，图片浏览
- **数据导入导出**: JSON格式支持

### 后端功能
- **用户管理**: 注册、登录、JWT认证
- **漫画管理**: 创建、更新、删除、搜索
- **章节管理**: 章节内容管理
- **数据导出**: 用户数据导出API

## 开发命令

包管理：**pnpm workspace**（根目录 `pnpm install` 一次装齐；子工程用 `pnpm --filter <pkg>`）。

### 根目录
```bash
pnpm install
pnpm dev:service      # 后端
pnpm dev:admin        # 管理后台
pnpm dev:native       # 移动端 Metro
pnpm package:release  # 生产打包（admin + service）
```

### 前端 (comic-native)
```bash
pnpm --filter comic-native start
pnpm --filter comic-native android
pnpm --filter comic-native ios
pnpm --filter comic-native type-check
pnpm --filter comic-native lint
pnpm --filter comic-native test
```

### 后端 (comic-service)
```bash
pnpm --filter comic-service start:dev
pnpm --filter comic-service build
pnpm --filter comic-service start:prod
pnpm --filter comic-service format
pnpm --filter comic-service lint
pnpm --filter comic-service test
pnpm --filter comic-service migration:generate --name=MigrationName
pnpm --filter comic-service migration:run
pnpm --filter comic-service migration:revert
```

### 管理后台 (comic-admin)
```bash
pnpm --filter comic-admin dev
pnpm --filter comic-admin build
pnpm --filter comic-admin lint
pnpm --filter comic-admin type-check
```

## 数据库配置

### MySQL 设置
1. 创建数据库: `comic_viewer`
2. 配置环境变量 (`.env`):
```env
DB_HOST=localhost
DB_PORT=3306
DB_USERNAME=root
DB_PASSWORD=password
DB_DATABASE=comic_viewer
```

### 运行迁移
```bash
pnpm --filter comic-service migration:run
```

## API 端点

### 认证
- `POST /api/auth/register` - 用户注册
- `POST /api/auth/login` - 用户登录
- `GET /api/auth/profile` - 获取用户信息 (需要认证)
- `GET /api/auth/verify` - 验证Token (需要认证)

### 漫画
- `GET /api/comics/search?keyword=xxx` - 搜索漫画
- `GET /api/comics/:id` - 获取漫画详情
- `GET /api/comics/:comicId/chapters/:chapterId` - 获取章节内容
- `POST /api/comics/:id/view` - 浏览量自增（公开，阅读时打点）
- `POST /api/comics/upload` - multipart 上传漫画 (需要认证)
- `POST /api/comics` - 创建漫画 (需要认证)
- `PUT /api/comics/:id` - 更新漫画 (需要认证)
- `DELETE /api/comics/:id` - 删除漫画 (需要认证)
- `GET /api/comics/user/my-comics` - 获取用户的漫画 (需要认证)

### 用户数据
- `GET /api/user/export` - 导出用户数据 (需要认证)
- `POST /api/user/import` - 导入用户数据 (需要认证，自动去重、过滤本地路径)

### 管理后台 (/api/admin/*，标准 HTTP 状态码)
- `POST /api/admin/auth/login|refresh|change-password`、`GET .../profile`
- `GET /api/admin/dashboard|statistics|audit-logs|tags|settings`
- `GET/POST/PATCH/DELETE /api/admin/comics`（含审核、封面、章节 CRUD、章节图片上传）
- `GET/POST /api/admin/users`、`GET /api/admin/export`（支持 `?dt=` 一次性 token 直下）
- Swagger 文档: `GET /api/docs`

## 前端路由结构

```
Login -> 登录/注册页面（有有效 token 时启动自动登录直达 Main）
Main -> 主界面 (底部导航)
  ├── Cloud -> 云端页面 (搜索、下载)
  ├── Local -> 本地页面 (管理、导入导出)
  ├── Profile -> 我的 (用户信息、数据导入导出、退出登录)
ComicDetail -> 漫画详情 (章节列表)
Reader -> 阅读器 (图片浏览)
```

## 数据流

### 云端漫画流程
1. 用户在Cloud页面搜索漫画
2. 调用API搜索端点
3. 显示搜索结果
4. 点击下载 -> 调用本地服务保存
5. 下载完成后可离线阅读

### 本地漫画流程
1. 通过导入功能添加漫画
2. 数据保存在AsyncStorage
3. 图片文件保存在设备文件系统
4. 支持搜索和管理

## 重要文件说明

### 前端关键文件
- `src/types/index.ts` - 所有类型定义
- `src/services/api.ts` - API客户端
- `src/services/local.ts` - 本地存储服务
- `src/utils/file.ts` - 文件导入导出
- `src/navigation/index.tsx` - 路由配置

### 后端关键文件
- `src/entities/*.entity.ts` - 数据库实体
- `src/dto/*.dto.ts` - 数据验证和转换
- `src/services/*.service.ts` - 业务逻辑
- `src/controllers/*.controller.ts` - API端点
- `src/modules/*.module.ts` - 模块组织
- `src/config/data-source.ts` - 数据库配置

## 环境变量

### 移动端
API 地址在 `comic-native/src/config/env.ts` 的 `API_BASE_URL`（Android 模拟器用 `http://10.0.2.2:3000/api`，真机用局域网 IP）

### 管理后台
`comic-admin/.env`: `VITE_API_BASE_URL`（默认 `/api`）、`VITE_PROXY_TARGET`（默认 `http://localhost:3000`）

### 后端
`.env` 文件配置:
```env
PORT=3000
NODE_ENV=development
DB_HOST=localhost
DB_PORT=3306
DB_USERNAME=root
DB_PASSWORD=password
DB_DATABASE=comic_viewer
JWT_SECRET=comic_viewer_jwt_secret_key_change_this_in_production
JWT_EXPIRES_IN=7d
CORS_ORIGIN=*
```

## 开发注意事项

### 前端
1. 路径别名 `@/` 指向 `src/`
2. 需要安装React Native开发环境
3. Android需要配置SDK，iOS需要Xcode
4. 图片文件较大，注意存储空间

### 后端
1. 使用TypeORM进行数据库操作
2. JWT认证，token存储在前端AsyncStorage
3. 需要MySQL数据库运行
4. 生产环境需要修改JWT密钥

### 数据库
1. 实体关系:
   - User 1:N Comic
   - Comic 1:N Chapter
2. 使用TypeORM迁移管理数据库结构

## 常见问题

### 前端无法连接后端
- 检查后端是否运行在3000端口
- 检查API_BASE_URL配置
- 确认CORS配置正确

### 数据库连接失败
- 确认MySQL正在运行
- 检查数据库名称和凭据
- 确认数据库已创建

### 图片无法显示
- 检查图片URL是否有效
- 确认本地存储权限
- 检查文件路径

## 部署准备

### 前端
1. 更新API地址为生产环境
2. 构建应用: `pnpm android` 或 `pnpm ios`
3. 配置应用图标和启动画面

### 后端
1. 设置生产环境变量
2. 配置生产数据库
3. 使用PM2或其他进程管理器
4. 配置HTTPS和域名

## 测试账号

开发阶段可以使用以下测试数据:
- 用户名: testuser
- 邮箱: test@example.com
- 密码: test123456