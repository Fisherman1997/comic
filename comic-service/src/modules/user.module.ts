import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserService } from '../services/user.service';
import { UserController } from '../controllers/user.controller';
import { ComicService } from '../services/comic.service';
import { User } from '../entities/user.entity';
import { Comic } from '../entities/comic.entity';
import { Chapter } from '../entities/chapter.entity';

@Module({
  imports: [TypeOrmModule.forFeature([User, Comic, Chapter])],
  providers: [UserService, ComicService],
  controllers: [UserController],
  exports: [UserService],
})
export class UserModule {}
