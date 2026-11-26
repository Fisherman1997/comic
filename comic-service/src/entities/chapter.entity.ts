import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Comic } from './comic.entity';

@Entity('chapters')
export class Chapter {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  title: string;

  @Column({ default: 1 })
  order: number;

  @Column('simple-array')
  pages: string[]; // 存储图片URL或路径的数组

  @ManyToOne(() => Comic, (comic) => comic.chapters, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'comicId' })
  comic: Comic;

  @Column()
  comicId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
