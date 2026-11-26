/**
 * 将 comic-admin/dist 同步到 comic-service/public/admin，
 * 供 NestJS 同源托管管理后台（生产单服务部署）。
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '../..');
const src = path.join(root, 'comic-admin', 'dist');
const dest = path.join(root, 'comic-service', 'public', 'admin');

if (!fs.existsSync(path.join(src, 'index.html'))) {
  console.error(`[sync-admin] 未找到 ${src}/index.html，请先在 comic-admin 执行 pnpm build`);
  process.exit(1);
}

fs.rmSync(dest, { recursive: true, force: true });
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.cpSync(src, dest, { recursive: true });
console.log(`[sync-admin] 已同步: ${src} -> ${dest}`);
