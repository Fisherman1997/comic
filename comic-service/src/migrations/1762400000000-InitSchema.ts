import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 初始建表迁移。
 *
 * 项目一直是 synchronize:false 且没有建表迁移，全新数据库里 users/comics/chapters
 * 并不存在，导致启动时报 "Table 'comic_viewer.users' doesn't exist"。
 * 这里用 CREATE TABLE IF NOT EXISTS 补上基础表，对已有旧库完全跳过，
 * 后续 1762500000000-AdminBaseline 会负责给旧库补列。
 */
export class InitSchema1762400000000 implements MigrationInterface {
  name = 'InitSchema1762400000000';

  public async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS \`users\` (
        \`id\` varchar(36) NOT NULL,
        \`username\` varchar(255) NOT NULL,
        \`email\` varchar(255) NOT NULL,
        \`password\` varchar(255) NOT NULL,
        \`role\` varchar(20) NOT NULL DEFAULT 'user',
        \`status\` varchar(20) NOT NULL DEFAULT 'active',
        \`lastLoginAt\` datetime NULL DEFAULT NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_users_username\` (\`username\`),
        UNIQUE KEY \`UQ_users_email\` (\`email\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS \`comics\` (
        \`id\` varchar(36) NOT NULL,
        \`title\` varchar(255) NOT NULL,
        \`cover\` varchar(255) NULL DEFAULT NULL,
        \`author\` varchar(255) NULL DEFAULT NULL,
        \`description\` text NULL,
        \`userId\` varchar(36) NOT NULL,
        \`status\` varchar(20) NOT NULL DEFAULT 'published',
        \`reviewStatus\` varchar(20) NOT NULL DEFAULT 'approved',
        \`tags\` text NULL,
        \`viewCount\` int NOT NULL DEFAULT 0,
        \`isFeatured\` tinyint NOT NULL DEFAULT 0,
        \`rejectReason\` text NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        KEY \`IDX_comics_userId\` (\`userId\`),
        CONSTRAINT \`FK_comics_users\` FOREIGN KEY (\`userId\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS \`chapters\` (
        \`id\` varchar(36) NOT NULL,
        \`title\` varchar(255) NOT NULL,
        \`order\` int NOT NULL DEFAULT 1,
        \`pages\` text NOT NULL,
        \`comicId\` varchar(36) NOT NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        KEY \`IDX_chapters_comicId\` (\`comicId\`),
        CONSTRAINT \`FK_chapters_comics\` FOREIGN KEY (\`comicId\`) REFERENCES \`comics\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
  }

  public async down(qr: QueryRunner): Promise<void> {
    await qr.query('DROP TABLE IF EXISTS `chapters`');
    await qr.query('DROP TABLE IF EXISTS `comics`');
    await qr.query('DROP TABLE IF EXISTS `users`');
  }
}
