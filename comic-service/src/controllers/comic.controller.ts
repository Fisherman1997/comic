import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFiles,
  Request,
  BadRequestException,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as fs from 'fs';
import { ComicService, UploadComicPayload } from '../services/comic.service';
import {
  CreateComicDto,
  SearchQueryDto,
  UpdateComicDto,
} from '../dto/comic.dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';

const UPLOAD_DIR = 'uploads/tmp';

@Controller('comics')
export class ComicController {
  constructor(private comicService: ComicService) {}

  // 搜索漫画（公开）
  @Get('search')
  async search(@Query() query: SearchQueryDto) {
    try {
      const result = await this.comicService.search(
        query.keyword || '',
        query.page || 1,
        query.limit || 20,
      );

      return {
        success: true,
        data: result.data,
        pagination: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: result.totalPages,
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // 上传漫画（multipart，含图片文件）
  @Post('upload')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    // App 端用 formData.append('files', ...) 逐个追加多张图片，必须用 array 拦截器；
    // 原来的 FileInterceptor 是 single()，既拿不到 req.files 也会对第 2 个文件报 LIMIT_UNEXPECTED_FILE
    FilesInterceptor('files', 500, {
      storage: diskStorage({
        destination: (req, file, cb) => {
          fs.mkdirSync(UPLOAD_DIR, { recursive: true });
          cb(null, UPLOAD_DIR);
        },
        filename: (req, file, cb) => {
          // 保留客户端生成的唯一文件名（chX_pYYY.ext），用于章节分组
          cb(null, file.originalname);
        },
      }),
      limits: {
        fileSize: 20 * 1024 * 1024, // 单文件 20MB
        files: 500, // 最多 500 张
      },
      fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/')) {
          cb(null, true);
        } else {
          cb(
            new BadRequestException(`仅支持图片文件: ${file.originalname}`),
            false,
          );
        }
      },
    }),
  )
  async uploadComic(
    @Body('title') title: string,
    @Body('author') author: string,
    @Body('description') description: string,
    @Body('chapters') chaptersJson: string,
    @UploadedFiles() files: Express.Multer.File[],
    @Request() req,
  ) {
    try {
      if (!chaptersJson) {
        throw new BadRequestException('缺少章节数据(chapters)');
      }

      let chapters: Array<{ title: string; files: string[] }>;
      try {
        chapters = JSON.parse(chaptersJson);
      } catch {
        throw new BadRequestException('章节数据(chapters)必须是合法的 JSON');
      }

      const payload: UploadComicPayload = {
        title,
        author: author || undefined,
        description: description || undefined,
        chapters,
      };

      const comic = await this.comicService.createFromUpload(
        payload,
        files || [],
        req.user.id,
        `${req.protocol}://${req.get('host')}`,
      );

      return {
        success: true,
        data: comic,
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // 浏览量自增（公开，App 端进入阅读时打点）
  @Post(':id/view')
  async incrementView(@Param('id') id: string) {
    try {
      const ok = await this.comicService.incrementViewCount(id);
      if (!ok) {
        return { success: false, error: '漫画不存在' };
      }
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // 获取用户的所有漫画
  @Get('user/my-comics')
  @UseGuards(JwtAuthGuard)
  async getUserComics(@Request() req) {
    try {
      const comics = await this.comicService.findByUserId(req.user.id);
      return {
        success: true,
        data: comics,
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // 获取漫画详情（公开）
  // 注意：必须放在 user/my-comics 之后，否则会被 :id 参数路由抢先匹配
  @Get(':id')
  async getComicDetail(@Param('id') id: string) {
    try {
      const comic = await this.comicService.findById(id);
      return {
        success: true,
        data: comic,
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // 获取章节详情（公开）
  @Get(':comicId/chapters/:chapterId')
  async getChapter(
    @Param('comicId') comicId: string,
    @Param('chapterId') chapterId: string,
  ) {
    try {
      const chapter = await this.comicService.findChapterById(
        comicId,
        chapterId,
      );
      return {
        success: true,
        data: chapter,
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // 创建漫画（仅元数据）
  @Post()
  @UseGuards(JwtAuthGuard)
  async createComic(@Body() createComicDto: CreateComicDto, @Request() req) {
    try {
      const comic = await this.comicService.create(createComicDto, req.user.id);
      return {
        success: true,
        data: comic,
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // 更新漫画
  @Put(':id')
  @UseGuards(JwtAuthGuard)
  async updateComic(
    @Param('id') id: string,
    @Body() updateComicDto: UpdateComicDto,
    @Request() req,
  ) {
    try {
      const comic = await this.comicService.update(
        id,
        updateComicDto,
        req.user.id,
      );
      return {
        success: true,
        data: comic,
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // 删除漫画
  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async deleteComic(@Param('id') id: string, @Request() req) {
    try {
      await this.comicService.delete(id, req.user.id);
      return {
        success: true,
        message: '漫画已删除',
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }
}
