#!/bin/bash

echo "🚀 Comic Viewer 项目设置脚本"
echo "================================"

# 检查 Node.js
if ! command -v node &> /dev/null; then
    echo "❌ 未检测到Node.js，请先安装Node.js >= 20"
    exit 1
fi

# 检查 pnpm
if ! command -v pnpm &> /dev/null; then
    echo "❌ 未检测到pnpm，请先安装: corepack enable && corepack prepare pnpm@latest --activate"
    exit 1
fi

echo "✅ Node.js 版本: $(node -v)"
echo "✅ pnpm 版本: $(pnpm -v)"

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT_DIR"

# 后端 .env
if [ ! -f "comic-service/.env" ]; then
    echo "📝 创建 comic-service/.env ..."
    cp comic-service/.env.example comic-service/.env
    echo "⚠️  请编辑 .env 文件配置数据库连接与 JWT_SECRET"
fi

# 管理后台 .env（可选，默认走 Vite 代理）
if [ ! -f "comic-admin/.env" ]; then
    cp comic-admin/.env.example comic-admin/.env 2>/dev/null || true
fi

echo "📦 安装 workspace 依赖（根目录一次装齐）..."
pnpm install

echo ""
echo "🎉 设置完成！"
echo "下一步:"
echo "1. 配置 comic-service/.env 中的数据库连接与 JWT_SECRET"
echo "2. 创建MySQL数据库: comic_viewer"
echo "3. 运行迁移与超管: pnpm --filter comic-service migration:run && pnpm --filter comic-service seed:admin"
echo "4. 开发-后端: pnpm dev:service"
echo "5. 开发-管理后台: pnpm dev:admin (http://localhost:5173)"
echo "6. 开发-移动端: pnpm dev:native (先在 src/config/env.ts 配置 API_BASE_URL)"
echo ""
echo "生产（单服务，不用 Docker）:"
echo "  pnpm package:release"
echo "  pnpm --filter comic-service start:prod"
echo "  管理后台与 API 同端口: http://localhost:3000/"
echo "详细说明请查看 README.md"
