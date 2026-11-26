import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import { extname } from 'path';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminService } from '../../services/admin.service';
import { ComicService } from '../../services/comic.service';
import {
  AdminCreateComicDto,
  AdminUpdateComicDto,
  BatchIdsDto,
  ChapterUpsertDto,
  ComicListQueryDto,
  ReorderChaptersDto,
  ReviewComicDto,
} from '../../dto/admin.dto';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { RolesGuard } from '../../guards/roles.guard';
import { Roles } from '../../decorators/roles.decorator';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { ADMIN_ROLES, ADMIN_WRITE_ROLES } from '../../common/enums';
import { User } from '../../entities/user.entity';

const COVER_DIR = 'uploads/covers';

@ApiTags('admin / 漫画与章节')
@ApiBearerAuth('admin-token')
@Controller('admin/comics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...ADMIN_ROLES)
export class AdminComicController {
  constructor(
    private readonly adminService: AdminService,
    private readonly comicService: ComicService,
  ) {}

  @Get()
  list(@Query() query: ComicListQueryDto) {
    return this.adminService.listComics(query);
  }

  @Post()
  @Roles(...ADMIN_WRITE_ROLES)
  create(@Body() dto: AdminCreateComicDto, @CurrentUser() operator: User) {
    return this.adminService.createComic(dto, operator);
  }

  @Post('batch-delete')
  @Roles(...ADMIN_WRITE_ROLES)
  batchDelete(@Body() dto: BatchIdsDto) {
    return this.adminService.batchDeleteComics(dto.ids);
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.adminService.getComic(id);
  }

  @Patch(':id')
  @Roles(...ADMIN_WRITE_ROLES)
  update(@Param('id') id: string, @Body() dto: AdminUpdateComicDto) {
    return this.adminService.updateComic(id, dto);
  }

  @Delete(':id')
  @Roles(...ADMIN_WRITE_ROLES)
  remove(@Param('id') id: string) {
    return this.adminService.deleteComic(id);
  }

  @Post(':id/review')
  @Roles(...ADMIN_WRITE_ROLES)
  review(@Param('id') id: string, @Body() dto: ReviewComicDto) {
    return this.adminService.reviewComic(id, dto);
  }

  @Post(':id/cover')
  @Roles(...ADMIN_WRITE_ROLES)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, callback) => {
          fs.mkdirSync(COVER_DIR, { recursive: true });
          callback(null, COVER_DIR);
        },
        filename: (_req, file, callback) => {
          callback(
            null,
            `${randomUUID()}${extname(file.originalname).toLowerCase()}`,
          );
        },
      }),
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: (_req, file, callback) => {
        if (file.mimetype.startsWith('image/')) {
          callback(null, true);
        } else {
          callback(new BadRequestException('仅支持图片文件'), false);
        }
      },
    }),
  )
  uploadCover(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('缺少封面文件');
    }
    return this.adminService.setComicCover(
      id,
      `/uploads/covers/${file.filename}`,
    );
  }

  @Get(':id/chapters')
  listChapters(@Param('id') id: string) {
    return this.adminService.listChapters(id);
  }

  @Post(':id/chapters')
  @Roles(...ADMIN_WRITE_ROLES)
  createChapter(@Param('id') id: string, @Body() dto: ChapterUpsertDto) {
    return this.adminService.createChapter(id, dto);
  }

  // 章节图片上传：浏览器 multipart（字段 files[]/title/order），图片落盘逻辑复用 ComicService
  @Post(':id/chapters/upload')
  @Roles(...ADMIN_WRITE_ROLES)
  @UseInterceptors(
    FilesInterceptor('files', 500, {
      storage: diskStorage({
        destination: (_req, _file, callback) => {
          fs.mkdirSync('uploads/tmp', { recursive: true });
          callback(null, 'uploads/tmp');
        },
        filename: (_req, file, callback) => {
          // 浏览器可能传重复文件名，临时名用 UUID；页序按 originalname 的 pNNN 解析
          callback(
            null,
            `${randomUUID()}${extname(file.originalname).toLowerCase()}`,
          );
        },
      }),
      limits: {
        fileSize: 20 * 1024 * 1024,
        files: 500,
      },
      fileFilter: (_req, file, callback) => {
        if (file.mimetype.startsWith('image/')) {
          callback(null, true);
        } else {
          callback(
            new BadRequestException(`仅支持图片文件: ${file.originalname}`),
            false,
          );
        }
      },
    }),
  )
  async uploadChapterImages(
    @Param('id') id: string,
    @Body('title') title: string,
    @Body('order') order: string,
    @UploadedFiles() files: Express.Multer.File[],
    @Request() req,
  ) {
    return this.comicService.uploadChapterImages(
      id,
      files || [],
      title,
      order ? Number(order) : undefined,
      `${req.protocol}://${req.get('host')}`,
    );
  }

  @Post(':id/chapters/reorder')
  @Roles(...ADMIN_WRITE_ROLES)
  reorderChapters(@Param('id') id: string, @Body() dto: ReorderChaptersDto) {
    return this.adminService.reorderChapters(id, dto.ids);
  }

  @Patch('chapters/:chapterId')
  @Roles(...ADMIN_WRITE_ROLES)
  updateChapter(
    @Param('chapterId') chapterId: string,
    @Body() dto: ChapterUpsertDto,
  ) {
    return this.adminService.updateChapter(chapterId, dto);
  }

  @Delete('chapters/:chapterId')
  @Roles(...ADMIN_WRITE_ROLES)
  deleteChapter(@Param('chapterId') chapterId: string) {
    return this.adminService.deleteChapter(chapterId);
  }
}
