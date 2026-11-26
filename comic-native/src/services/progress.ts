import { storage } from '@/utils/storage';
import { StorageKeys, ReadingProgress } from '@/types';

// 阅读进度：以漫画 id 为键，记录章节 + 页码
type ProgressMap = Record<string, ReadingProgress>;

class ProgressService {
  // 获取指定漫画的阅读进度
  async getProgress(comicId: string): Promise<ReadingProgress | null> {
    const map = await storage.getItem<ProgressMap>(StorageKeys.READING_PROGRESS);
    return map?.[comicId] || null;
  }

  // 保存阅读进度
  async saveProgress(
    comicId: string,
    chapterId: string,
    chapterIndex: number,
    page: number,
  ): Promise<void> {
    const map = (await storage.getItem<ProgressMap>(StorageKeys.READING_PROGRESS)) || {};
    map[comicId] = {
      comicId,
      chapterId,
      chapterIndex,
      page,
      updatedAt: new Date().toISOString(),
    };
    await storage.setItem(StorageKeys.READING_PROGRESS, map);
  }

  // 清除指定漫画的进度
  async clearProgress(comicId: string): Promise<void> {
    const map = await storage.getItem<ProgressMap>(StorageKeys.READING_PROGRESS);
    if (map && map[comicId]) {
      delete map[comicId];
      await storage.setItem(StorageKeys.READING_PROGRESS, map);
    }
  }
}

export const progressService = new ProgressService();
