import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdminAuditLog } from '../entities/admin-audit-log.entity';

export interface AuditLogQuery {
  page?: number;
  limit?: number;
  keyword?: string;
  operatorId?: string;
  action?: string;
  from?: string;
  to?: string;
}

@Injectable()
export class AuditLogService {
  constructor(
    @InjectRepository(AdminAuditLog)
    private readonly repository: Repository<AdminAuditLog>,
  ) {}

  async record(entry: Partial<AdminAuditLog>): Promise<void> {
    await this.repository.save(this.repository.create(entry));
  }

  async findAll(
    query: AuditLogQuery,
  ): Promise<{ data: AdminAuditLog[]; total: number }> {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));

    const qb = this.repository.createQueryBuilder('log');
    if (query.keyword) {
      qb.andWhere(
        '(log.action LIKE :kw OR log.operatorName LIKE :kw OR log.resourceId LIKE :kw)',
        { kw: `%${query.keyword}%` },
      );
    }
    if (query.operatorId) {
      qb.andWhere('log.operatorId = :operatorId', {
        operatorId: query.operatorId,
      });
    }
    if (query.action) {
      qb.andWhere('log.action LIKE :action', { action: `${query.action}%` });
    }
    if (query.from) {
      qb.andWhere('log.createdAt >= :from', { from: query.from });
    }
    if (query.to) {
      qb.andWhere('log.createdAt <= :to', { to: query.to });
    }

    const [data, total] = await qb
      .orderBy('log.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total };
  }
}
