import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like } from 'typeorm';
import * as fs from 'fs/promises';
import * as path from 'path';
import { Comic } from '../entities/comic.entity';
import { Chapter } from '../entities/chapter.entity';
import { User } from '../entities/user.entity';
import { CreateComicDto, UpdateComicDto } from '../dto/comic.dto';
import { ImportComicDataDto } from '../dto/user.dto';
import { ComicStatus, ReviewStatus } from '../common/enums';
import { SystemSettingService } from './system-setting.service';

// 上传章节载荷（由前端以 JSON 字符串提交后解析）
export interface UploadChapterPayload {
  title: string;
  files: string[];
}

// 上传结果
export interface UploadComicPayload {
  title: string;
  author?: string;
  description?: string;
  chapters: UploadChapterPayload[];
}

@Injectable()
export class ComicService {
  constructor(
    @InjectRepository(Comic)
    private comicRepository: Repository<Comic>,
    @InjectRepository(Chapter)
    private chapterRepository: Repository<Chapter>,
    private systemSettingService: SystemSettingService,
  ) {}

  // 搜索漫画
  async search(keyword: string, page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit;

    // App 端只展示已发布且审核通过的内容
    const visible = {
      status: ComicStatus.PUBLISHED,
      reviewStatus: ReviewStatus.APPROVED,
    };
    const [comics, total] = await this.comicRepository.findAndCount({
      where: [
        { ...visible, title: Like(`%${keyword}%`) },
        { ...visible, author: Like(`%${keyword}%`) },
        { ...visible, description: Like(`%${keyword}%`) },
      ],
      relations: ['chapters'],
      order: { createdAt: 'DESC' },
      skip,
      take: limit,
    });

    return {
      data: comics,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // 获取漫画详情
  async findById(id: string): Promise<Comic> {
    const comic = await this.comicRepository.findOne({
      where: { id },
      relations: ['chapters', 'user'],
      order: { chapters: { order: 'ASC' } },
    });

    if (!comic) {
      throw new NotFoundException('漫画不存在');
    }

    // GET /api/comics/:id 是公开接口，relations:['user'] 会把作者的 bcrypt 密码哈希一起带出去
    if (comic.user) {
      const { password: _password, ...safeUser } = comic.user;
      comic.user = safeUser as User;
    }

    return comic;
  }

  // 创建漫画
  async create(createComicDto: CreateComicDto, userId: string): Promise<Comic> {
    const comic = this.comicRepository.create({
      ...createComicDto,
      userId,
    });

    // 创建章节
    if (createComicDto.chapters && createComicDto.chapters.length > 0) {
      comic.chapters = createComicDto.chapters.map((chapterData) =>
        this.chapterRepository.create({
          ...chapterData,
          order: chapterData.order || 1,
        }),
      );
    }

    return await this.comicRepository.save(comic);
  }

  // 更新漫画
  async update(
    id: string,
    updateComicDto: UpdateComicDto,
    userId: string,
  ): Promise<Comic> {
    const comic = await this.findById(id);

    if (comic.userId !== userId) {
      throw new ForbiddenException('无权修改此漫画');
    }

    // 只写白名单字段，避免 userId / status / reviewStatus / viewCount 等被客户端任意改写
    const { chapters } = updateComicDto;
    if (updateComicDto.title !== undefined) comic.title = updateComicDto.title;
    if (updateComicDto.cover !== undefined) comic.cover = updateComicDto.cover;
    if (updateComicDto.author !== undefined)
      comic.author = updateComicDto.author;
    if (updateComicDto.description !== undefined)
      comic.description = updateComicDto.description;

    // 如果传入了章节，整体替换章节
    if (chapters && chapters.length > 0) {
      await this.chapterRepository.delete({ comicId: id });
      comic.chapters = chapters.map((chapterData) =>
        this.chapterRepository.create({
          ...chapterData,
          order: chapterData.order || 1,
        }),
      );
    }

    return await this.comicRepository.save(comic);
  }

  // 删除漫画
  async delete(id: string, userId: string): Promise<void> {
    const comic = await this.findById(id);

    if (comic.userId !== userId) {
      throw new ForbiddenException('无权删除此漫画');
    }

    await this.comicRepository.delete(id);

    // 清理已上传的图片文件
    const comicDir = path.join(process.cwd(), 'uploads', 'comics', id);
    await fs
      .rm(comicDir, { recursive: true, force: true })
      .catch(() => undefined);
  }

  // 获取章节详情
  async findChapterById(comicId: string, chapterId: string): Promise<Chapter> {
    const chapter = await this.chapterRepository.findOne({
      where: { id: chapterId, comicId },
    });

    if (!chapter) {
      throw new NotFoundException('章节不存在');
    }

    return chapter;
  }

  // 获取用户的所有漫画
  async findByUserId(userId: string): Promise<Comic[]> {
    return await this.comicRepository.find({
      where: { userId },
      relations: ['chapters'],
      order: { createdAt: 'DESC' },
    });
  }

  // 浏览量自增（单条 UPDATE，原子操作避免读改写竞态）
  async incrementViewCount(id: string): Promise<boolean> {
    const result = await this.comicRepository.increment({ id }, 'viewCount', 1);
    return (result.affected ?? 0) > 0;
  }

  // 导入用户数据：按 userId+title 去重，只保留 http(s) 页面，过滤后无有效章节的漫画跳过
  async importForUser(
    userId: string,
    comics: ImportComicDataDto[],
  ): Promise<{ imported: number; skipped: number }> {
    if (!Array.isArray(comics)) {
      throw new BadRequestException('数据格式错误：需要 { comics: [...] }');
    }

    const existing = await this.comicRepository.find({
      where: { userId },
      select: { id: true, title: true },
    });
    const existingTitles = new Set(existing.map((item) => item.title.trim()));
    const needReview = await this.systemSettingService.isEnabled(
      'uploadReviewEnabled',
      false,
    );

    let imported = 0;
    let skipped = 0;

    for (const item of comics) {
      const title = item.title?.trim();
      if (!title || existingTitles.has(title)) {
        skipped++;
        continue;
      }

      const chapters: Chapter[] = [];
      (item.chapters ?? []).forEach((ch, index) => {
        // 本地 file:// 页面其它端访问不到，导入只认 http(s) 地址
        const pages = (ch.pages ?? []).filter(
          (page) => typeof page === 'string' && /^https?:\/\//i.test(page),
        );
        if (pages.length === 0) {
          return;
        }
        chapters.push(
          this.chapterRepository.create({
            title: ch.title?.trim() || `第 ${index + 1} 话`,
            order: ch.order || index + 1,
            pages,
          }),
        );
      });
      if (chapters.length === 0) {
        skipped++;
        continue;
      }

      const comic = this.comicRepository.create({
        title,
        author: item.author?.trim(),
        description: item.description?.trim(),
        cover: item.cover,
        tags: item.tags ?? [],
        status: needReview ? ComicStatus.DRAFT : ComicStatus.PUBLISHED,
        reviewStatus: needReview ? ReviewStatus.PENDING : ReviewStatus.APPROVED,
        userId,
        chapters,
      });
      await this.comicRepository.save(comic);
      existingTitles.add(title);
      imported++;
    }

    return { imported, skipped };
  }

  // 管理端：为已有漫画追加图片章节（multipart 上传）
  async uploadChapterImages(
    comicId: string,
    files: Express.Multer.File[],
    title: string,
    order: number | undefined,
    baseUrl: string,
  ): Promise<Chapter> {
    if (!title || !title.trim()) {
      throw new BadRequestException('章节标题不能为空');
    }
    if (!files || files.length === 0) {
      throw new BadRequestException('至少需要上传一张图片');
    }

    const comic = await this.comicRepository.findOne({
      where: { id: comicId },
      relations: ['chapters'],
    });
    if (!comic) {
      throw new NotFoundException('漫画不存在');
    }

    // 与 createFromUpload 相同的系统设置二次校验
    const maxFiles =
      Number(await this.systemSettingService.get('maxFilesPerUpload')) || 500;
    if (files.length > maxFiles) {
      throw new BadRequestException(`最多允许上传 ${maxFiles} 张图片`);
    }
    const maxSizeMb =
      Number(await this.systemSettingService.get('maxUploadSizeMb')) || 20;
    const oversized = files.find((file) => file.size > maxSizeMb * 1024 * 1024);
    if (oversized) {
      throw new BadRequestException(
        `图片 ${oversized.originalname} 超过 ${maxSizeMb}MB 限制`,
      );
    }

    const existing = comic.chapters ?? [];
    const chapterIndex = existing.length; // 目录名 chNN 与 createFromUpload 一致（0 起算）
    const chapterDir = `ch${String(chapterIndex).padStart(2, '0')}`;
    const nextOrder =
      order && order > 0
        ? order
        : existing.reduce((max, ch) => Math.max(max, ch.order), 0) + 1;

    // 页序：优先按文件名中的 pNNN 序号（兼容 App 上传命名），否则保持上传顺序
    const ordered = [...files].sort(
      (a, b) => this.pageSeq(a.originalname) - this.pageSeq(b.originalname),
    );

    const targetDir = path.join(
      process.cwd(),
      'uploads',
      'comics',
      comicId,
      chapterDir,
    );
    await fs.mkdir(targetDir, { recursive: true });

    const pages: string[] = [];
    const moved: string[] = [];
    try {
      for (let pi = 0; pi < ordered.length; pi++) {
        const file = ordered[pi];
        const ext = this.getImageExt(file);
        const fileName = `page_${String(pi).padStart(3, '0')}${ext}`;
        await fs.rename(file.path, path.join(targetDir, fileName));
        moved.push(path.join(targetDir, fileName));
        pages.push(
          `${baseUrl}/uploads/comics/${comicId}/${chapterDir}/${fileName}`,
        );
      }

      const chapter = this.chapterRepository.create({
        title: title.trim(),
        order: nextOrder,
        pages,
        comicId,
      });
      return await this.chapterRepository.save(chapter);
    } catch (error) {
      // 失败回滚：删除已移动的文件与空目录
      await Promise.all(
        moved.map((p) => fs.rm(p, { force: true }).catch(() => undefined)),
      );
      await fs
        .rm(targetDir, { recursive: true, force: true })
        .catch(() => undefined);
      throw error;
    }
  }

  // 从文件名解析页序（ch01_p007.jpg → 7）；无序号的排到末尾并保持相对顺序（sort 稳定）
  private pageSeq(name: string): number {
    const matched = /_p(\d+)/i.exec(name);
    return matched ? parseInt(matched[1], 10) : Number.MAX_SAFE_INTEGER;
  }

  // 通过 multipart 上传创建漫画（含图片文件）
  async createFromUpload(
    payload: UploadComicPayload,
    files: Express.Multer.File[],
    userId: string,
    baseUrl: string,
  ): Promise<Comic> {
    if (!payload.title || !payload.title.trim()) {
      throw new BadRequestException('漫画标题不能为空');
    }
    if (!payload.chapters || payload.chapters.length === 0) {
      throw new BadRequestException('至少需要一个章节');
    }
    if (!files || files.length === 0) {
      throw new BadRequestException('至少需要上传一张图片');
    }

    // 系统设置中的上传限制（multer 的硬上限仍为 20MB / 500 张，此处做业务层二次校验）
    const maxFiles =
      Number(await this.systemSettingService.get('maxFilesPerUpload')) || 500;
    if (files.length > maxFiles) {
      throw new BadRequestException(`最多允许上传 ${maxFiles} 张图片`);
    }
    const maxSizeMb =
      Number(await this.systemSettingService.get('maxUploadSizeMb')) || 20;
    const oversized = files.find((file) => file.size > maxSizeMb * 1024 * 1024);
    if (oversized) {
      throw new BadRequestException(
        `图片 ${oversized.originalname} 超过 ${maxSizeMb}MB 限制`,
      );
    }

    // 校验章节数据结构
    for (const ch of payload.chapters) {
      if (!ch.title || !Array.isArray(ch.files)) {
        throw new BadRequestException('章节数据格式错误');
      }
    }

    // 按文件名索引上传的文件
    const fileMap = new Map<string, Express.Multer.File>();
    for (const file of files) {
      if (fileMap.has(file.originalname)) {
        throw new BadRequestException(`上传文件名重复: ${file.originalname}`);
      }
      fileMap.set(file.originalname, file);
    }

    // 校验章节引用的文件都存在
    const referencedNames: string[] = [];
    for (const ch of payload.chapters) {
      for (const name of ch.files) {
        if (!fileMap.has(name)) {
          throw new BadRequestException(
            `章节「${ch.title}」引用的文件不存在: ${name}`,
          );
        }
        referencedNames.push(name);
      }
    }

    // 未被任何章节引用的文件视为异常
    if (referencedNames.length !== files.length) {
      throw new BadRequestException('存在未被章节引用的上传文件');
    }

    // 先创建漫画拿到 id；开启「上传审核」后进入待审队列，App 端不可见
    const needReview = await this.systemSettingService.isEnabled(
      'uploadReviewEnabled',
      false,
    );
    const comic = this.comicRepository.create({
      title: payload.title.trim(),
      author: payload.author?.trim(),
      description: payload.description?.trim(),
      userId,
      tags: [],
      status: needReview ? ComicStatus.DRAFT : ComicStatus.PUBLISHED,
      reviewStatus: needReview ? ReviewStatus.PENDING : ReviewStatus.APPROVED,
      chapters: [],
    });
    const savedComic = await this.comicRepository.save(comic);

    const uploadRoot = path.join(
      process.cwd(),
      'uploads',
      'comics',
      savedComic.id,
    );

    try {
      const chapters: Chapter[] = [];
      for (let ci = 0; ci < payload.chapters.length; ci++) {
        const chPayload = payload.chapters[ci];
        const chapterDir = path.join(
          uploadRoot,
          `ch${String(ci).padStart(2, '0')}`,
        );
        await fs.mkdir(chapterDir, { recursive: true });

        const pages: string[] = [];
        for (let pi = 0; pi < chPayload.files.length; pi++) {
          const name = chPayload.files[pi];
          const file = fileMap.get(name);
          if (!file) {
            throw new BadRequestException(
              `章节「${chPayload.title}」引用的文件不存在: ${name}`,
            );
          }
          const ext = this.getImageExt(file);
          const fileName = `page_${String(pi).padStart(3, '0')}${ext}`;
          const targetPath = path.join(chapterDir, fileName);

          // 从 multer 临时目录移动到最终目录
          await fs.rename(file.path, targetPath);

          pages.push(
            `${baseUrl}/uploads/comics/${savedComic.id}/ch${String(ci).padStart(2, '0')}/${fileName}`,
          );
        }

        chapters.push(
          this.chapterRepository.create({
            title: chPayload.title.trim(),
            order: ci + 1,
            pages,
            comicId: savedComic.id,
          }),
        );
      }

      savedComic.chapters = chapters;
      return await this.comicRepository.save(savedComic);
    } catch (error) {
      // 失败时回滚：删除已创建的漫画与文件
      await this.comicRepository.delete(savedComic.id).catch(() => undefined);
      await fs
        .rm(uploadRoot, { recursive: true, force: true })
        .catch(() => undefined);
      throw error;
    }
  }

  // 根据文件信息推断扩展名
  private getImageExt(file: Express.Multer.File): string {
    const mimeMap: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'image/gif': '.gif',
    };
    if (mimeMap[file.mimetype]) {
      return mimeMap[file.mimetype];
    }
    const ext = path.extname(file.originalname).toLowerCase();
    if (['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext)) {
      return ext === '.jpeg' ? '.jpg' : ext;
    }
    throw new BadRequestException(`不支持的图片格式: ${file.originalname}`);
  }
}
