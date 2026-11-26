import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
  IsNumber,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateChapterDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  order?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  pages?: string[];
}

export class CreateComicDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  cover?: string;

  @IsOptional()
  @IsString()
  author?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateChapterDto)
  chapters?: CreateChapterDto[];
}

/**
 * 更新漫画的显式白名单。
 * 不能用 Partial<CreateComicDto>：那是 TS 映射类型，运行时 metatype 为 Object，
 * 全局 ValidationPipe 会跳过校验，导致 userId / status / reviewStatus 等字段被任意改写。
 */
export class UpdateComicDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  cover?: string;

  @IsOptional()
  @IsString()
  author?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateChapterDto)
  chapters?: CreateChapterDto[];
}

export class ComicResponseDto {
  id: string;
  title: string;
  cover?: string;
  author?: string;
  description?: string;
  chapters: ChapterResponseDto[];
  userId: string;
  createdAt: Date;
  updatedAt: Date;
}

export class ChapterResponseDto {
  id: string;
  title: string;
  order: number;
  pages: string[];
  createdAt: Date;
  updatedAt: Date;
}

export class SearchQueryDto {
  @IsOptional()
  @IsString()
  keyword?: string;

  // query 参数一定是字符串，必须显式转换，否则 @IsNumber() 会把 ?page=2 判为非法
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}
