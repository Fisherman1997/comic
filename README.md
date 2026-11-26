# Comic Viewer - 漫画阅读器平台

一个基于 React Native + NestJS + React 的跨平台漫画平台，包含读者移动端、管理后台和服务端。

## 📁 项目结构

```
comic/
├── package.json          # pnpm workspace 根脚本
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── comic-native/         # React Native 移动端(读者 App)
├── comic-admin/          # React + Ant Design 管理后台(开发独立,生产打进 service)
├── comic-service/        # NestJS 服务(API + 生产托管管理后台)
└── setup.sh              # 一键初始化脚本
```

## 📦 包管理（pnpm workspace）

根目录一次安装全部子工程：

```bash
pnpm install
```

常用根命令：

| 命令 | 作用 |
|------|------|
| `pnpm dev:service` | 启动后端开发服务 |
| `pnpm dev:admin` | 启动管理后台 Vite |
| `pnpm dev:native` | 启动 Metro |
| `pnpm package:release` | 生产打包（admin + service 合并） |
| `pnpm lint` / `pnpm type-check` / `pnpm test` | 各子工程质量检查 |

也可以在子目录内直接 `pnpm <script>`（pnpm 会解析到对应 package）。

## 🚀 功能特性

### 移动端 (comic-native)
- ✅ 登录/注册、自动登录(token 持久化 + 启动校验)
- ✅ 云端漫画搜索、最新列表、分页
- ✅ 漫画下载(并发下载、进度显示、已下载跳过)
- ✅ 本地漫画管理、图片/JSON 导入导出、上传云端
- ✅ 阅读器(横向翻页、章节切换、进度记忆)
- ✅ 我的页:用户信息、云端数据导入导出、退出登录

### 管理后台 (comic-admin)
- ✅ 数据概览与统计(趋势图、分布图、Top10)
- ✅ 漫画管理(封面、章节及**章节图片上传**、批量操作)
- ✅ 内容审核(通过/拒绝+原因)
- ✅ 用户管理(角色/状态/重置密码,超管权限分层)
- ✅ 标签管理、操作审计日志、系统设置、JSON 导入导出、存储维护
- ✅ 会话校验 + 401 自动刷新 token

### 后端 (comic-service)
- ✅ JWT 身份验证(App 端 7d / 管理端 8h + refresh)
- ✅ 角色权限:user / operator / viewer / admin / super_admin
- ✅ 漫画/章节 CRUD、multipart 上传、图片本地存储
- ✅ 浏览量统计、注册限流、全局限流
- ✅ Swagger 文档:`http://localhost:3000/api/docs`
- ✅ TypeORM 迁移、超管种子脚本、审计日志、孤儿文件清理

## 🛠️ 快速开始（开发）

开发时三个工程分开跑：admin 用 Vite 代理到后端，互不影响；依赖在根目录用 pnpm workspace 统一安装。

### 前置要求

- Node.js >= 20、pnpm（`corepack enable`）
- MySQL >= 8.0
- React Native 开发环境 (Android Studio / Xcode)

### 1. 数据库

```sql
CREATE DATABASE comic_viewer;
```

### 2. 安装依赖（根目录）

```bash
pnpm install
```

### 3. 后端 (comic-service)

```bash
cp comic-service/.env.example comic-service/.env   # 编辑数据库连接与 JWT_SECRET
pnpm --filter comic-service migration:run         # 建表
pnpm --filter comic-service seed:admin            # 创建 super_admin(--promote 可提升已有用户)
pnpm dev:service                                  # http://localhost:3000/api
```

### 4. 管理后台 (comic-admin)

```bash
cp comic-admin/.env.example comic-admin/.env      # 默认 /api 代理到 localhost:3000
pnpm dev:admin                                    # http://localhost:5173
```

### 5. 移动端 (comic-native)

```bash
# 编辑 comic-native/src/config/env.ts 中的 API_BASE_URL:
#   Android 模拟器: http://10.0.2.2:3000/api
#   真机: 电脑局域网 IP
pnpm dev:native
pnpm --filter comic-native android   # 或 ios
```

## 🔧 环境配置

### 后端 (.env)

```env
PORT=3000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=3306
DB_USERNAME=root
DB_PASSWORD=password
DB_DATABASE=comic_viewer

JWT_SECRET=your_jwt_secret_key     # 未配置则拒绝启动
JWT_EXPIRES_IN=7d                  # App 端 token
ADMIN_TOKEN_EXPIRES_IN=8h          # 管理端 token

# CORS_ORIGIN=* 时允许任意来源但不携带凭证
# 生产环境建议配置白名单: https://a.com,https://b.com
CORS_ORIGIN=*
```

### 前端

- 移动端:`comic-native/src/config/env.ts` 的 `API_BASE_URL`
- 管理后台:`comic-admin/.env` 的 `VITE_API_BASE_URL`(默认 `/api`)与 `VITE_PROXY_TARGET`(默认 `http://localhost:3000`)

## 📚 API 文档

完整交互式文档见 Swagger:`GET /api/docs`

### 认证 (App 端)
- `POST /api/auth/register` - 注册(限流 5 次/分钟)
- `POST /api/auth/login` - 登录
- `GET /api/auth/profile` / `GET /api/auth/verify` - 用户信息 / token 校验

### 漫画 (App 端)
- `GET /api/comics/search?keyword=xxx&page=1` - 搜索(仅上架+审核通过)
- `GET /api/comics/:id` - 详情(含章节)
- `GET /api/comics/:comicId/chapters/:chapterId` - 章节页列表
- `POST /api/comics/upload` - multipart 上传漫画
- `POST /api/comics/:id/view` - 浏览量自增
- `PUT/DELETE /api/comics/:id` - 所有者的更新/删除

### 用户数据 (App 端)
- `GET /api/user/export` - 导出(漫画含章节与图片 URL)
- `POST /api/user/import` - 导入 `{ comics: [...] }`,自动去重、过滤本地路径,返回 `{ imported, skipped }`

### 管理端 (`/api/admin/*`,标准 HTTP 状态码)
- `admin/auth`:login(限流 5 次/分钟)、profile、change-password、**refresh**(401 后自动续签)
- `admin/comics`:列表/CRUD/批量删除/审核/封面上传/章节 CRUD/排序/**章节图片上传**(`POST :id/chapters/upload` multipart)
- `admin/users`、`admin/tags`、`admin/dashboard`、`admin/statistics`、`admin/audit-logs`
- `admin/settings`(超管)、`admin/export`(+`download-token` 一次性直下)、`admin/import`
- `admin/maintenance/orphans`、`admin/maintenance/cleanup?confirm=true`(超管)

## 🧪 测试

```bash
pnpm --filter comic-service test     # 后端单测
pnpm --filter comic-native test      # 移动端
pnpm --filter comic-admin lint
pnpm --filter comic-admin type-check
# 或根目录: pnpm test / pnpm lint / pnpm type-check
```

## 🚢 生产部署（单服务，不用 Docker）

开发时 admin 与 service 分开；**生产把 admin 构建产物打进 service，只启动一个进程**。

### 打包（admin + service 合并）

```bash
# 仓库根目录
pnpm package:release
# 等价于:
#   1) comic-admin: pnpm build
#   2) 同步 dist → comic-service/public/admin
#   3) comic-service: pnpm build
```

### 启动

```bash
pnpm --filter comic-service migration:run   # 首次
pnpm --filter comic-service seed:admin      # 首次
pnpm --filter comic-service start:prod      # 或 node dist/main / pm2 start dist/main.js
```

单端口访问：

| 地址 | 说明 |
|------|------|
| `http://localhost:3000/` | 管理后台（SPA，含前端路由回退） |
| `http://localhost:3000/api` | REST API |
| `http://localhost:3000/api/docs` | Swagger |
| `http://localhost:3000/uploads/...` | 漫画图片 |

说明：

- 产物路径：`comic-service/public/admin`（已 gitignore，由 `pnpm sync:admin` / `package:release` 生成）
- 只改前端时：`pnpm build:admin && pnpm --filter comic-service sync:admin` 后重启服务
- 未同步 admin 时服务仍可启动，仅提供 API（启动日志会提示）
- **移动端**：更新 `comic-native/src/config/env.ts` 的 `API_BASE_URL` 后构建发布

## 📄 许可证

MIT License
