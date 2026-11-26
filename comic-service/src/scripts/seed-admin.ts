/**
 * 初始化超级管理员：pnpm seed:admin
 * 密码来自 ADMIN_DEFAULT_PASSWORD；未设置时自动生成随机密码并只打印一次。
 * 同名账号已存在时默认不提权，需显式加 --promote。
 */
import { config } from 'dotenv';
import { randomBytes, randomUUID } from 'crypto';
import * as bcrypt from 'bcrypt';
import mysql from 'mysql2/promise';
import type { RowDataPacket } from 'mysql2';

config();

async function main(): Promise<void> {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USERNAME || 'root',
    password: process.env.DB_PASSWORD || 'password',
    database: process.env.DB_DATABASE || 'comic_viewer',
  });

  try {
    const username = process.env.ADMIN_DEFAULT_USERNAME || 'admin';
    const email = process.env.ADMIN_DEFAULT_EMAIL || 'admin@comic.local';
    const password =
      process.env.ADMIN_DEFAULT_PASSWORD ||
      randomBytes(12).toString('base64url');

    const [userTables] = await connection.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS cnt FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?',
      ['users'],
    );
    if (Number(userTables[0]?.cnt) === 0) {
      throw new Error('数据库里还没有 users 表，请先执行: pnpm migration:run');
    }

    const [statusColumns] = await connection.query<RowDataPacket[]>(
      "SHOW COLUMNS FROM `users` LIKE 'status'",
    );
    if (statusColumns.length === 0) {
      throw new Error('users 表缺少 status 字段，请先执行: pnpm migration:run');
    }

    const [rows] = await connection.query<RowDataPacket[]>(
      'SELECT `id`, `role` FROM `users` WHERE `username` = ?',
      [username],
    );

    if (rows.length > 0) {
      if (!process.argv.includes('--promote')) {
        console.log(
          `账号 ${username} 已存在，未做修改。如需将其提升为超级管理员，请加 --promote`,
        );
        return;
      }
      await connection.query(
        "UPDATE `users` SET `role` = 'super_admin', `status` = 'active' WHERE `id` = ?",
        [rows[0].id],
      );
      console.log(`已将 ${username} 提升为超级管理员（密码保持不变）`);
      return;
    }

    const hashed = await bcrypt.hash(password, 12);
    await connection.query(
      'INSERT INTO `users` (`id`, `username`, `email`, `password`, `role`, `status`, `createdAt`, `updatedAt`) VALUES (?, ?, ?, ?, ?, ?, NOW(6), NOW(6))',
      [randomUUID(), username, email, hashed, 'super_admin', 'active'],
    );

    console.log('超级管理员已创建');
    console.log(`  用户名: ${username}`);
    if (!process.env.ADMIN_DEFAULT_PASSWORD) {
      console.log(`  初始密码(自动生成，请立即保存): ${password}`);
    }
    console.log(
      '  请登录后立即修改密码，并把 ADMIN_DEFAULT_PASSWORD 从环境中移除',
    );
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error('初始化管理员失败:', error.message);
  process.exit(1);
});
