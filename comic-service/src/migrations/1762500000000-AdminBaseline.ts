import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Admin 后台基线迁移。
 * 采用幂等写法：先检查表/列是否存在，兼容「已有库但未跑过任何迁移」的情况。
 */
export class AdminBaseline1762500000000 implements MigrationInterface {
  name = 'AdminBaseline1762500000000';

  private async hasTable(qr: QueryRunner, table: string): Promise<boolean> {
    const rows: Array<{ cnt: number }> = await qr.query(
      'SELECT COUNT(*) AS cnt FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?',
      [table],
    );
    return Number(rows[0]?.cnt) > 0;
  }

  private async hasColumn(
    qr: QueryRunner,
    table: string,
    column: string,
  ): Promise<boolean> {
    const rows: Array<{ cnt: number }> = await qr.query(
      'SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      [table, column],
    );
    return Number(rows[0]?.cnt) > 0;
  }

  private async addColumn(
    qr: QueryRunner,
    table: string,
    column: string,
    ddl: string,
  ): Promise<void> {
    if (
      !(await this.hasTable(qr, table)) ||
      (await this.hasColumn(qr, table, column))
    ) {
      return;
    }
    await qr.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${ddl}`);
  }

  public async up(qr: QueryRunner): Promise<void> {
    await this.addColumn(
      qr,
      'users',
      'status',
      "varchar(20) NOT NULL DEFAULT 'active'",
    );
    await this.addColumn(qr, 'users', 'lastLoginAt', 'datetime NULL');

    // 存量漫画默认已发布、已通过审核，保证 App 端行为不变
    await this.addColumn(
      qr,
      'comics',
      'status',
      "varchar(20) NOT NULL DEFAULT 'published'",
    );
    await this.addColumn(
      qr,
      'comics',
      'reviewStatus',
      "varchar(20) NOT NULL DEFAULT 'approved'",
    );
    await this.addColumn(qr, 'comics', 'tags', 'text NULL');
    await this.addColumn(qr, 'comics', 'viewCount', 'int NOT NULL DEFAULT 0');
    await this.addColumn(
      qr,
      'comics',
      'isFeatured',
      'tinyint NOT NULL DEFAULT 0',
    );
    await this.addColumn(qr, 'comics', 'rejectReason', 'text NULL');

    await qr.query(`
      CREATE TABLE IF NOT EXISTS \`admin_audit_logs\` (
        \`id\` varchar(36) NOT NULL,
        \`operatorId\` varchar(255) DEFAULT NULL,
        \`operatorName\` varchar(255) DEFAULT NULL,
        \`action\` varchar(255) NOT NULL,
        \`resource\` varchar(255) DEFAULT NULL,
        \`resourceId\` varchar(255) DEFAULT NULL,
        \`before\` text,
        \`after\` text,
        \`ip\` varchar(255) DEFAULT NULL,
        \`userAgent\` varchar(255) DEFAULT NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        KEY \`IDX_admin_audit_logs_action\` (\`action\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS \`tags\` (
        \`id\` varchar(36) NOT NULL,
        \`name\` varchar(255) NOT NULL,
        \`color\` varchar(255) DEFAULT NULL,
        \`description\` varchar(255) DEFAULT NULL,
        \`sort\` int NOT NULL DEFAULT 0,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_tags_name\` (\`name\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS \`system_settings\` (
        \`key\` varchar(100) NOT NULL,
        \`value\` text,
        \`description\` varchar(255) DEFAULT NULL,
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`key\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    const defaults: Record<string, string> = {
      siteName: 'Comic Viewer',
      registrationEnabled: 'true',
      uploadReviewEnabled: 'false',
      maxUploadSizeMb: '20',
      maxFilesPerUpload: '500',
      announcement: '',
    };
    for (const [key, value] of Object.entries(defaults)) {
      await qr.query(
        'INSERT IGNORE INTO `system_settings` (`key`, `value`, `description`) VALUES (?, ?, ?)',
        [key, value, key],
      );
    }
  }

  public async down(qr: QueryRunner): Promise<void> {
    await qr.query('DROP TABLE IF EXISTS `system_settings`');
    await qr.query('DROP TABLE IF EXISTS `tags`');
    await qr.query('DROP TABLE IF EXISTS `admin_audit_logs`');
    for (const column of [
      'rejectReason',
      'isFeatured',
      'viewCount',
      'tags',
      'reviewStatus',
      'status',
    ]) {
      if (await this.hasColumn(qr, 'comics', column)) {
        await qr.query(`ALTER TABLE \`comics\` DROP COLUMN \`${column}\``);
      }
    }
    for (const column of ['lastLoginAt', 'status']) {
      if (await this.hasColumn(qr, 'users', column)) {
        await qr.query(`ALTER TABLE \`users\` DROP COLUMN \`${column}\``);
      }
    }
  }
}
