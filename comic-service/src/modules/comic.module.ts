import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ComicService } from '../services/comic.service';
import { ComicController } from '../controllers/comic.controller';
import { Comic } from '../entities/comic.entity';
import { Chapter } from '../entities/chapter.entity';
import { User } from '../entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Comic, Chapter, User])],
  providers: [ComicService],
  controllers: [ComicController],
  exports: [ComicService],
})
export class ComicModule {}
