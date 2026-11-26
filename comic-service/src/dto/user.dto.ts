import { Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  MinLength,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import { ComicStatus } from '../common/enums';

export class RegisterDto {
  @IsNotEmpty()
  @IsString()
  username: string;

  @IsNotEmpty()
  @IsEmail()
  email: string;

  @IsNotEmpty()
  @MinLength(6)
  password: string;
}

export class LoginDto {
  @IsNotEmpty()
  @IsString()
  username: string;

  @IsNotEmpty()
  @IsString()
  password: string;
}

export class UserResponseDto {
  id: string;
  username: string;
  email: string;
  role: string;
  token?: string;
  createdAt: Date;
  updatedAt: Date;
}

// 用户数据导入的章节条目：title 允许缺省（服务端用「第 N 话」兜底），无有效 pages 的章节会被丢弃
export class ImportChapterDataDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  order?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  pages?: string[];
}

// 用户数据导入的漫画条目：title 为空时服务端按「跳过」处理而不是报错
export class ImportComicDataDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  author?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsIn(Object.values(ComicStatus))
  status?: ComicStatus;

  @IsOptional()
  @IsString()
  cover?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImportChapterDataDto)
  chapters?: ImportChapterDataDto[];
}

export class ImportUserDataDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImportComicDataDto)
  comics: ImportComicDataDto[];
}
