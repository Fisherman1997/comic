import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import * as fs from 'fs/promises';
import type { Dirent } from 'fs';
import * as path from 'path';

import { User } from '../entities/user.entity';
import { Comic } from '../entities/comic.entity';
import { Chapter } from '../entities/chapter.entity';
import { Tag } from '../entities/tag.entity';
import {
  ADMIN_ROLES,
  ComicStatus,
  ReviewStatus,
  UserRole,
  UserStatus,
} from '../common/enums';
import {
  AdminCreateComicDto,
  AdminLoginDto,
  AdminUpdateComicDto,
  ChangePasswordDto,
  ChapterUpsertDto,
  ComicListQueryDto,
  ResetPasswordDto,
  ReviewComicDto,
  TagUpsertDto,
  UpdateUserDto,
  UserListQueryDto,
} from '../dto/admin.dto';
import { AuditLogService, AuditLogQuery } from './audit-log.service';
import { SystemSettingService } from './system-setting.service';

const COMIC_SORT_MAP: Record<string, string> = {
  createdAt: 'comic.createdAt',
  updatedAt: 'comic.updatedAt',
  title: 'comic.title',
  viewCount: 'comic.viewCount',
};

const USER_SORT_MAP: Record<string, string> = {
  createdAt: 'user.createdAt',
  updatedAt: 'user.updatedAt',
  username: 'user.username',
  lastLoginAt: 'user.lastLoginAt',
};

const formatDay = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    @InjectRepository(Comic)
    private readonly comicRepository: Repository<Comic>,
    @InjectRepository(Chapter)
    private readonly chapterRepository: Repository<Chapter>,
    @InjectRepository(Tag) private readonly tagRepository: Repository<Tag>,
    private readonly auditLogService: AuditLogService,
    private readonly systemSettingService: SystemSettingService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private toSafeUser(user: User): Record<string, unknown> {
    const { password: _password, ...safe } = user;
    return safe as Record<string, unknown>;
  }

  private async directorySize(target: string): Promise<number> {
    let entries;
    try {
      entries = await fs.readdir(target, { withFileTypes: true });
    } catch {
      return 0;
    }
    let total = 0;
    for (const entry of entries) {
      const full = path.join(target, entry.name);
      try {
        if (entry.isDirectory()) {
          total += await this.directorySize(full);
        } else if (entry.isFile()) {
          total += (await fs.stat(full)).size;
        }
      } catch {
        // 文件可能在扫描期间被删除
      }
    }
    return total;
  }

  private async dailyTrend(repo: Repository<any>, alias: string, days: number) {
    const from = new Date();
    from.setDate(from.getDate() - (days - 1));
    from.setHours(0, 0, 0, 0);

    const rows: Array<{ date: string | Date; count: string | number }> =
      await repo
        .createQueryBuilder(alias)
        .select(`DATE(${alias}.createdAt)`, 'date')
        .addSelect('COUNT(*)', 'count')
        .where(`${alias}.createdAt >= :from`, { from })
        .groupBy(`DATE(${alias}.createdAt)`)
        .getRawMany();

    const counts = new Map<string, number>();
    for (const row of rows) {
      const key =
        row.date instanceof Date
          ? formatDay(row.date)
          : String(row.date).slice(0, 10);
      counts.set(key, Number(row.count));
    }

    return Array.from({ length: days }, (_, index) => {
      const day = new Date(from);
      day.setDate(day.getDate() + index);
      const key = formatDay(day);
      return { date: key, count: counts.get(key) ?? 0 };
    });
  }

  private async assertComic(id: string): Promise<Comic> {
    const comic = await this.comicRepository.findOne({ where: { id } });
    if (!comic) {
      throw new NotFoundException('漫画不存在');
    }
    return comic;
  }

  // ---------- 认证 ----------

  async login(
    dto: AdminLoginDto,
    ip?: string,
  ): Promise<{ token: string; user: Record<string, unknown> }> {
    const user = await this.userRepository.findOne({
      where: { username: dto.username },
    });
    if (!user || !(await bcrypt.compare(dto.password, user.password))) {
      await this.auditLogService
        .record({ operatorName: dto.username, action: 'LOGIN_FAILED', ip })
        .catch(() => undefined);
      throw new UnauthorizedException('用户名或密码错误');
    }
    if (!ADMIN_ROLES.includes(user.role)) {
      throw new ForbiddenException('该账号没有管理后台权限');
    }
    if (user.status === UserStatus.DISABLED) {
      throw new ForbiddenException('账号已被禁用');
    }

    await this.userRepository.update(user.id, { lastLoginAt: new Date() });
    await this.auditLogService
      .record({
        operatorId: user.id,
        operatorName: user.username,
        action: 'LOGIN_SUCCESS',
        ip,
      })
      .catch(() => undefined);
    const expiresIn = (this.configService.get<string>(
      'ADMIN_TOKEN_EXPIRES_IN',
    ) || '8h') as JwtSignOptions['expiresIn'];
    const token = this.jwtService.sign(
      { sub: user.id, username: user.username, role: user.role },
      { expiresIn },
    );
    return { token, user: this.toSafeUser(user) };
  }

  async getProfile(userId: string): Promise<Record<string, unknown>> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }
    return this.toSafeUser(user);
  }

  // 续签管理端 token：校验账号仍可用后按原登录逻辑签发新 token
  async refreshToken(userId: string): Promise<{ token: string }> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user || user.status === UserStatus.DISABLED) {
      throw new UnauthorizedException('凭证无效或已过期');
    }
    if (!ADMIN_ROLES.includes(user.role)) {
      throw new ForbiddenException('该账号没有管理后台权限');
    }
    const expiresIn = (this.configService.get<string>(
      'ADMIN_TOKEN_EXPIRES_IN',
    ) || '8h') as JwtSignOptions['expiresIn'];
    const token = this.jwtService.sign(
      { sub: user.id, username: user.username, role: user.role },
      { expiresIn },
    );
    return { token };
  }

  // 401 后的续签入口：接受签名有效但已过期的旧 token，复查账号后换发新 token
  async refreshFromRequest(authorization?: string): Promise<{ token: string }> {
    const token = authorization?.startsWith('Bearer ')
      ? authorization.slice('Bearer '.length)
      : undefined;
    if (!token) {
      throw new UnauthorizedException('未提供凭证');
    }
    let payload: { sub?: string };
    try {
      // 过期的旧 token 也要能通过验签，否则 401 续签流程无法进行
      payload = this.jwtService.verify(token, { ignoreExpiration: true });
    } catch {
      throw new UnauthorizedException('凭证无效');
    }
    if (!payload?.sub) {
      throw new UnauthorizedException('凭证无效');
    }
    return this.refreshToken(payload.sub);
  }

  // 导出接口直下模式的 Bearer 校验（该路由为 ?dt= 与 JWT 双模式，dt 模式不带 Authorization）
  async verifyAdminRequest(
    authorization?: string,
  ): Promise<Record<string, unknown>> {
    const token = authorization?.startsWith('Bearer ')
      ? authorization.slice('Bearer '.length)
      : undefined;
    if (!token) {
      throw new UnauthorizedException('未提供凭证');
    }
    let payload: { sub?: string };
    try {
      payload = this.jwtService.verify(token);
    } catch {
      throw new UnauthorizedException('凭证无效或已过期');
    }
    if (!payload?.sub) {
      throw new UnauthorizedException('凭证无效或已过期');
    }
    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
    });
    if (!user) {
      throw new UnauthorizedException('用户不存在');
    }
    if (user.status === UserStatus.DISABLED) {
      throw new ForbiddenException('账号已被禁用');
    }
    if (!ADMIN_ROLES.includes(user.role)) {
      throw new ForbiddenException('权限不足');
    }
    return this.toSafeUser(user);
  }

  // ---------- 导出下载一次性 token（浏览器直下无法携带 Authorization） ----------

  private readonly downloadTokens = new Map<
    string,
    { operatorId: string; expiresAt: number }
  >();

  createDownloadToken(operatorId: string): {
    token: string;
    expiresIn: number;
  } {
    const token = randomBytes(24).toString('hex');
    this.downloadTokens.set(token, {
      operatorId,
      expiresAt: Date.now() + 60_000,
    });
    // 顺带清理过期项，避免长期运行的内存增长
    for (const [key, entry] of this.downloadTokens) {
      if (entry.expiresAt < Date.now()) {
        this.downloadTokens.delete(key);
      }
    }
    return { token, expiresIn: 60 };
  }

  consumeDownloadToken(token: string): void {
    const entry = this.downloadTokens.get(token);
    if (!entry || entry.expiresAt < Date.now()) {
      this.downloadTokens.delete(token);
      throw new UnauthorizedException('下载链接无效或已过期');
    }
    // 一次性：无论成败都立即作废
    this.downloadTokens.delete(token);
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user || !(await bcrypt.compare(dto.oldPassword, user.password))) {
      throw new BadRequestException('原密码不正确');
    }
    await this.userRepository.update(userId, {
      password: await bcrypt.hash(dto.newPassword, 12),
    });
  }

  // ---------- 概览与统计 ----------

  async dashboard() {
    const [users, comics, chapters, pendingReviews, tags, storageBytes] =
      await Promise.all([
        this.userRepository.count(),
        this.comicRepository.count(),
        this.chapterRepository.count(),
        this.comicRepository.count({
          where: { reviewStatus: ReviewStatus.PENDING },
        }),
        this.tagRepository.count(),
        this.directorySize(path.join(process.cwd(), 'uploads')),
      ]);

    const [comicTrend, userTrend] = await Promise.all([
      this.dailyTrend(this.comicRepository, 'comic', 7),
      this.dailyTrend(this.userRepository, 'user', 7),
    ]);

    return {
      counts: { users, comics, chapters, pendingReviews, tags },
      storageBytes,
      comicTrend,
      userTrend,
    };
  }

  async statistics() {
    const [comics, users, storageBytes] = await Promise.all([
      this.comicRepository.find({ order: { createdAt: 'DESC' } }),
      this.userRepository.find({
        select: ['id', 'role', 'createdAt'] as (keyof User)[],
      }),
      this.directorySize(path.join(process.cwd(), 'uploads')),
    ]);

    const statusBreakdown: Record<string, number> = {};
    const tagBreakdown: Record<string, number> = {};
    let totalViews = 0;
    for (const comic of comics) {
      statusBreakdown[comic.status] = (statusBreakdown[comic.status] ?? 0) + 1;
      for (const tag of comic.tags ?? []) {
        tagBreakdown[tag] = (tagBreakdown[tag] ?? 0) + 1;
      }
      totalViews += Number(comic.viewCount) || 0;
    }

    const roleBreakdown: Record<string, number> = {};
    for (const user of users) {
      roleBreakdown[user.role] = (roleBreakdown[user.role] ?? 0) + 1;
    }

    return {
      totalComics: comics.length,
      totalUsers: users.length,
      totalViews,
      storageBytes,
      statusBreakdown,
      roleBreakdown,
      tagBreakdown,
      topComics: [...comics]
        .sort((a, b) => (Number(b.viewCount) || 0) - (Number(a.viewCount) || 0))
        .slice(0, 10)
        .map((comic) => ({
          id: comic.id,
          title: comic.title,
          viewCount: Number(comic.viewCount) || 0,
          status: comic.status,
        })),
      comicTrend: await this.dailyTrend(this.comicRepository, 'comic', 30),
    };
  }

  // ---------- 用户管理 ----------

  async listUsers(query: UserListQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const qb = this.userRepository
      .createQueryBuilder('user')
      .select([
        'user.id',
        'user.username',
        'user.email',
        'user.role',
        'user.status',
        'user.lastLoginAt',
        'user.createdAt',
        'user.updatedAt',
      ]);

    if (query.keyword) {
      qb.andWhere('(user.username LIKE :kw OR user.email LIKE :kw)', {
        kw: `%${query.keyword}%`,
      });
    }
    if (query.status) {
      qb.andWhere('user.status = :status', { status: query.status });
    }
    if (query.role) {
      qb.andWhere('user.role = :role', { role: query.role });
    }

    qb.orderBy(
      USER_SORT_MAP[query.sortBy ?? ''] ?? 'user.createdAt',
      (query.order?.toUpperCase() as 'ASC' | 'DESC') ?? 'DESC',
    );

    const [data, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { data, total, page, limit };
  }

  async getUser(id: string) {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }
    return {
      ...this.toSafeUser(user),
      comicCount: await this.comicRepository.count({ where: { userId: id } }),
    };
  }

  async updateUser(id: string, dto: UpdateUserDto, operatorId: string) {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }
    if (
      id === operatorId &&
      (dto.status === UserStatus.DISABLED ||
        (dto.role && dto.role !== user.role))
    ) {
      throw new BadRequestException('不能禁用或降级当前登录的账号');
    }
    // 角色变更涉及提权，只有超级管理员可以调整；否则 operator 可把其它账号改成 super_admin 再登录接管
    if (dto.role && dto.role !== user.role) {
      const operator = await this.userRepository.findOne({
        where: { id: operatorId },
      });
      if (operator?.role !== UserRole.SUPER_ADMIN) {
        throw new ForbiddenException('只有超级管理员可以调整用户角色');
      }
    }
    if (dto.username && dto.username !== user.username) {
      const exists = await this.userRepository.findOne({
        where: { username: dto.username },
      });
      if (exists) {
        throw new ConflictException('用户名已存在');
      }
    }
    if (dto.email && dto.email !== user.email) {
      const exists = await this.userRepository.findOne({
        where: { email: dto.email },
      });
      if (exists) {
        throw new ConflictException('邮箱已注册');
      }
    }
    await this.userRepository.update(id, dto);
    return this.getUser(id);
  }

  async resetUserPassword(id: string, dto: ResetPasswordDto): Promise<void> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }
    await this.userRepository.update(id, {
      password: await bcrypt.hash(dto.password, 12),
    });
  }

  async deleteUser(id: string, operatorId: string): Promise<void> {
    if (id === operatorId) {
      throw new BadRequestException('不能删除当前登录的账号');
    }
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }
    const comics = await this.comicRepository.find({
      where: { userId: id },
      select: ['id'] as (keyof Comic)[],
    });
    await this.userRepository.delete(id);
    for (const comic of comics) {
      await fs
        .rm(path.join(process.cwd(), 'uploads', 'comics', comic.id), {
          recursive: true,
          force: true,
        })
        .catch(() => undefined);
    }
  }

  // ---------- 漫画管理 ----------

  async listComics(query: ComicListQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const qb = this.comicRepository
      .createQueryBuilder('comic')
      .leftJoin('comic.user', 'user')
      .addSelect(['user.id', 'user.username'])
      .loadRelationCountAndMap('comic.chapterCount', 'comic.chapters');

    if (query.keyword) {
      qb.andWhere(
        '(comic.title LIKE :kw OR comic.author LIKE :kw OR comic.description LIKE :kw)',
        {
          kw: `%${query.keyword}%`,
        },
      );
    }
    if (query.status) {
      qb.andWhere('comic.status = :status', { status: query.status });
    }
    if (query.reviewStatus) {
      qb.andWhere('comic.reviewStatus = :reviewStatus', {
        reviewStatus: query.reviewStatus,
      });
    }
    if (query.userId) {
      qb.andWhere('comic.userId = :userId', { userId: query.userId });
    }
    if (query.tag) {
      qb.andWhere('FIND_IN_SET(:tag, comic.tags) > 0', { tag: query.tag });
    }
    if (query.featured !== undefined) {
      qb.andWhere('comic.isFeatured = :featured', {
        featured: query.featured === 'true' ? 1 : 0,
      });
    }

    qb.orderBy(
      COMIC_SORT_MAP[query.sortBy ?? ''] ?? 'comic.createdAt',
      (query.order?.toUpperCase() as 'ASC' | 'DESC') ?? 'DESC',
    );

    const [data, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { data, total, page, limit };
  }

  async getComic(id: string) {
    const comic = await this.comicRepository.findOne({
      where: { id },
      relations: ['chapters', 'user'],
      order: { chapters: { order: 'ASC' } },
    });
    if (!comic) {
      throw new NotFoundException('漫画不存在');
    }
    const owner = comic.user ? this.toSafeUser(comic.user) : null;
    return { ...comic, user: owner };
  }

  async createComic(dto: AdminCreateComicDto, operator: User) {
    if (dto.userId) {
      const owner = await this.userRepository.findOne({
        where: { id: dto.userId },
      });
      if (!owner) {
        throw new BadRequestException('指定的归属用户不存在');
      }
    }
    const comic = this.comicRepository.create({
      title: dto.title.trim(),
      author: dto.author,
      description: dto.description,
      cover: dto.cover,
      tags: dto.tags ?? [],
      status: dto.status ?? ComicStatus.DRAFT,
      reviewStatus: dto.reviewStatus ?? ReviewStatus.APPROVED,
      isFeatured: dto.isFeatured ?? false,
      userId: dto.userId ?? operator.id,
      chapters: [],
    });
    return this.comicRepository.save(comic);
  }

  async updateComic(id: string, dto: AdminUpdateComicDto) {
    const comic = await this.assertComic(id);
    Object.assign(comic, dto);
    if (dto.title) {
      comic.title = dto.title.trim();
    }
    return this.comicRepository.save(comic);
  }

  async deleteComic(id: string): Promise<void> {
    await this.assertComic(id);
    await this.comicRepository.delete(id);
    await fs
      .rm(path.join(process.cwd(), 'uploads', 'comics', id), {
        recursive: true,
        force: true,
      })
      .catch(() => undefined);
  }

  async batchDeleteComics(
    ids: string[],
  ): Promise<{ deleted: number; failed: string[] }> {
    let deleted = 0;
    const failed: string[] = [];
    for (const id of ids) {
      try {
        await this.deleteComic(id);
        deleted += 1;
      } catch {
        failed.push(id);
      }
    }
    return { deleted, failed };
  }

  async setComicCover(id: string, coverUrl: string) {
    const comic = await this.assertComic(id);
    comic.cover = coverUrl;
    return this.comicRepository.save(comic);
  }

  async reviewComic(id: string, dto: ReviewComicDto) {
    const comic = await this.assertComic(id);
    comic.reviewStatus = dto.approved
      ? ReviewStatus.APPROVED
      : ReviewStatus.REJECTED;
    comic.rejectReason = dto.approved ? null : (dto.reason ?? null);
    if (dto.approved && comic.status === ComicStatus.DRAFT) {
      comic.status = ComicStatus.PUBLISHED;
    }
    if (!dto.approved) {
      comic.status = ComicStatus.OFFLINE;
    }
    return this.comicRepository.save(comic);
  }

  // ---------- 章节管理 ----------

  async listChapters(comicId: string) {
    await this.assertComic(comicId);
    return this.chapterRepository.find({
      where: { comicId },
      order: { order: 'ASC' },
    });
  }

  async createChapter(comicId: string, dto: ChapterUpsertDto) {
    await this.assertComic(comicId);
    const count = await this.chapterRepository.count({ where: { comicId } });
    const chapter = this.chapterRepository.create({
      comicId,
      title: dto.title.trim(),
      order: dto.order ?? count + 1,
      pages: dto.pages ?? [],
    });
    return this.chapterRepository.save(chapter);
  }

  async updateChapter(chapterId: string, dto: ChapterUpsertDto) {
    const chapter = await this.chapterRepository.findOne({
      where: { id: chapterId },
    });
    if (!chapter) {
      throw new NotFoundException('章节不存在');
    }
    Object.assign(chapter, dto);
    if (dto.title) {
      chapter.title = dto.title.trim();
    }
    return this.chapterRepository.save(chapter);
  }

  async deleteChapter(chapterId: string): Promise<void> {
    const result = await this.chapterRepository.delete(chapterId);
    if (result.affected === 0) {
      throw new NotFoundException('章节不存在');
    }
  }

  async reorderChapters(comicId: string, ids: string[]): Promise<void> {
    await this.assertComic(comicId);
    const chapters = await this.chapterRepository.find({ where: { comicId } });
    const allowed = new Set(chapters.map((chapter) => chapter.id));
    if (ids.some((id) => !allowed.has(id))) {
      throw new BadRequestException('包含不属于该漫画的章节');
    }
    for (let index = 0; index < ids.length; index += 1) {
      await this.chapterRepository.update(ids[index], { order: index + 1 });
    }
  }

  // ---------- 标签 ----------

  async listTags() {
    const tags = await this.tagRepository.find({
      order: { sort: 'ASC', createdAt: 'ASC' },
    });
    const comics = await this.comicRepository.find({
      select: ['id', 'tags'] as (keyof Comic)[],
    });
    const usage: Record<string, number> = {};
    for (const comic of comics) {
      for (const tag of comic.tags ?? []) {
        usage[tag] = (usage[tag] ?? 0) + 1;
      }
    }
    return tags.map((tag) => ({ ...tag, usage: usage[tag.name] ?? 0 }));
  }

  async createTag(dto: TagUpsertDto) {
    const exists = await this.tagRepository.findOne({
      where: { name: dto.name },
    });
    if (exists) {
      throw new ConflictException('标签已存在');
    }
    return this.tagRepository.save(this.tagRepository.create(dto));
  }

  async updateTag(id: string, dto: TagUpsertDto) {
    const tag = await this.tagRepository.findOne({ where: { id } });
    if (!tag) {
      throw new NotFoundException('标签不存在');
    }
    if (dto.name && dto.name !== tag.name) {
      const exists = await this.tagRepository.findOne({
        where: { name: dto.name },
      });
      if (exists) {
        throw new ConflictException('标签已存在');
      }
      const comics = await this.comicRepository
        .createQueryBuilder('comic')
        .where('FIND_IN_SET(:name, comic.tags) > 0', { name: tag.name })
        .getMany();
      for (const comic of comics) {
        comic.tags = (comic.tags ?? []).map((item) =>
          item === tag.name ? dto.name : item,
        );
        await this.comicRepository.save(comic);
      }
    }
    Object.assign(tag, dto);
    return this.tagRepository.save(tag);
  }

  async deleteTag(id: string): Promise<void> {
    const tag = await this.tagRepository.findOne({ where: { id } });
    if (!tag) {
      throw new NotFoundException('标签不存在');
    }
    const comics = await this.comicRepository
      .createQueryBuilder('comic')
      .where('FIND_IN_SET(:name, comic.tags) > 0', { name: tag.name })
      .getMany();
    for (const comic of comics) {
      comic.tags = (comic.tags ?? []).filter((item) => item !== tag.name);
      await this.comicRepository.save(comic);
    }
    await this.tagRepository.delete(id);
  }

  // ---------- 审计、设置、导入导出、清理 ----------

  listAuditLogs(query: AuditLogQuery) {
    return this.auditLogService.findAll(query);
  }

  getSettings() {
    return this.systemSettingService.getAll();
  }

  updateSettings(values: Record<string, string>) {
    return this.systemSettingService.setMany(values);
  }

  async exportData() {
    const comics = await this.comicRepository.find({
      relations: ['chapters'],
      order: { createdAt: 'DESC' },
    });
    return {
      version: '1.0.0',
      exportDate: new Date().toISOString(),
      comics: comics.map((comic) => ({
        title: comic.title,
        author: comic.author,
        description: comic.description,
        cover: comic.cover,
        tags: comic.tags ?? [],
        status: comic.status,
        chapters: (comic.chapters ?? [])
          .sort((a, b) => a.order - b.order)
          .map((chapter) => ({
            title: chapter.title,
            order: chapter.order,
            pages: chapter.pages,
          })),
      })),
    };
  }

  async importComics(
    payload: unknown,
    operatorId: string,
  ): Promise<{ created: number; failed: number; errors: string[] }> {
    const comics = (payload as { comics?: unknown })?.comics;
    if (!Array.isArray(comics)) {
      throw new BadRequestException('数据格式错误：需要 { comics: [...] }');
    }
    let created = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const item of comics as Array<Record<string, unknown>>) {
      try {
        if (!item || typeof item.title !== 'string' || !item.title.trim()) {
          throw new Error('缺少标题');
        }
        const comic = this.comicRepository.create({
          title: String(item.title).trim(),
          author: typeof item.author === 'string' ? item.author : undefined,
          description:
            typeof item.description === 'string' ? item.description : undefined,
          cover: typeof item.cover === 'string' ? item.cover : undefined,
          tags: Array.isArray(item.tags)
            ? (item.tags as unknown[]).map(String)
            : [],
          status: ComicStatus.DRAFT,
          reviewStatus: ReviewStatus.APPROVED,
          userId: operatorId,
          chapters: [],
        });
        const saved = await this.comicRepository.save(comic);
        const chapters = Array.isArray(item.chapters) ? item.chapters : [];
        for (let index = 0; index < chapters.length; index += 1) {
          const raw = chapters[index] as Record<string, unknown>;
          await this.chapterRepository.save(
            this.chapterRepository.create({
              comicId: saved.id,
              title:
                typeof raw?.title === 'string' && raw.title.trim()
                  ? raw.title
                  : `第 ${index + 1} 话`,
              order: Number(raw?.order) || index + 1,
              pages: Array.isArray(raw?.pages)
                ? (raw.pages as unknown[]).map(String)
                : [],
            }),
          );
        }
        created += 1;
      } catch (error) {
        failed += 1;
        errors.push(String((error as Error).message));
      }
    }
    return { created, failed, errors: errors.slice(0, 20) };
  }

  async cleanupOrphanFiles(confirm: boolean) {
    const comicsRoot = path.join(process.cwd(), 'uploads', 'comics');
    const tmpRoot = path.join(process.cwd(), 'uploads', 'tmp');
    const comicIds = new Set(
      (
        await this.comicRepository.find({ select: ['id'] as (keyof Comic)[] })
      ).map((comic) => comic.id),
    );

    const comicEntries: Dirent[] = await fs
      .readdir(comicsRoot, { withFileTypes: true })
      .catch(() => [] as Dirent[]);
    const orphanDirs = comicEntries
      .filter((entry) => entry.isDirectory() && !comicIds.has(entry.name))
      .map((entry) => entry.name);

    const tmpEntries: Dirent[] = await fs
      .readdir(tmpRoot, { withFileTypes: true })
      .catch(() => [] as Dirent[]);
    const expiredFiles: string[] = [];
    for (const entry of tmpEntries) {
      if (!entry.isFile()) {
        continue;
      }
      const stat = await fs
        .stat(path.join(tmpRoot, entry.name))
        .catch(() => null);
      if (stat && Date.now() - stat.mtimeMs > 60 * 60 * 1000) {
        expiredFiles.push(entry.name);
      }
    }

    if (!confirm) {
      return {
        dryRun: true,
        orphanDirs,
        expiredFiles,
        freedBytes: 0,
        removed: 0,
      };
    }

    let freedBytes = 0;
    let removed = 0;
    for (const dir of orphanDirs) {
      const full = path.join(comicsRoot, dir);
      freedBytes += await this.directorySize(full);
      await fs
        .rm(full, { recursive: true, force: true })
        .catch(() => undefined);
      removed += 1;
    }
    for (const file of expiredFiles) {
      const full = path.join(tmpRoot, file);
      freedBytes += await this.directorySize(full);
      await fs.rm(full, { force: true }).catch(() => undefined);
      removed += 1;
    }
    return { dryRun: false, orphanDirs, expiredFiles, freedBytes, removed };
  }
}
