import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { User } from './user.entity';
import { Chapter } from './chapter.entity';
import { ComicStatus, ReviewStatus } from '../common/enums';

@Entity('comics')
export class Comic {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  title: string;

  @Column({ nullable: true })
  cover: string;

  @Column({ nullable: true })
  author: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 20, default: ComicStatus.PUBLISHED })
  status: ComicStatus;

  @Column({ type: 'varchar', length: 20, default: ReviewStatus.APPROVED })
  reviewStatus: ReviewStatus;

  @Column('simple-array', { nullable: true })
  tags: string[] | null;

  @Column({ default: 0 })
  viewCount: number;

  @Column({ default: false })
  isFeatured: boolean;

  @Column({ type: 'text', nullable: true })
  rejectReason: string | null;

  @ManyToOne(() => User, (user) => user.comics, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column()
  userId: string;

  @OneToMany(() => Chapter, (chapter) => chapter.comic, { cascade: true })
  chapters: Chapter[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
