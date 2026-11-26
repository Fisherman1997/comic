import { Comic, Chapter, StorageKeys } from '@/types';
import { storage } from '@/utils/storage';
import RNFS from 'react-native-fs';

class LocalComicService {
  // 获取所有本地漫画
  async getLocalComics(): Promise<Comic[]> {
    const comics = await storage.getItem<Comic[]>(StorageKeys.LOCAL_COMICS);
    return comics || [];
  }

  // 保存漫画到本地
  async saveComic(comic: Comic): Promise<void> {
    const comics = await this.getLocalComics();
    const existingIndex = comics.findIndex(c => c.id === comic.id);

    if (existingIndex >= 0) {
      comics[existingIndex] = comic;
    } else {
      comics.push(comic);
    }

    await storage.setItem(StorageKeys.LOCAL_COMICS, comics);
  }

  // 删除本地漫画
  async deleteComic(comicId: string): Promise<void> {
    const comics = await this.getLocalComics();
    const filtered = comics.filter(c => c.id !== comicId);
    await storage.setItem(StorageKeys.LOCAL_COMICS, filtered);

    // 删除本地文件
    const comicDir = `${RNFS.DocumentDirectoryPath}/comics/${comicId}`;
    const exists = await RNFS.exists(comicDir);
    if (exists) {
      await RNFS.unlink(comicDir);
    }
  }

  // 搜索本地漫画
  async searchLocalComics(keyword: string): Promise<Comic[]> {
    const comics = await this.getLocalComics();
    if (!keyword.trim()) return comics;

    const lowerKeyword = keyword.toLowerCase();
    return comics.filter(comic =>
      comic.title.toLowerCase().includes(lowerKeyword) ||
      (comic.author && comic.author.toLowerCase().includes(lowerKeyword)) ||
      (comic.description && comic.description.toLowerCase().includes(lowerKeyword))
    );
  }

  // 保存图片到本地
  async saveImage(imageUri: string, comicId: string, chapterId: string, pageIndex: number): Promise<string> {
    const comicDir = `${RNFS.DocumentDirectoryPath}/comics/${comicId}/${chapterId}`;
    const exists = await RNFS.exists(comicDir);
    if (!exists) {
      await RNFS.mkdir(comicDir);
    }

    const fileName = `page_${String(pageIndex).padStart(3, '0')}.jpg`;
    const filePath = `${comicDir}/${fileName}`;

    // 已存在的文件直接跳过（重复下载时避免重复请求）
    const fileExists = await RNFS.exists(filePath);
    if (fileExists) {
      return filePath;
    }

    // 如果是远程图片，先下载
    if (imageUri.startsWith('http')) {
      const downloadResult = await RNFS.downloadFile({
        fromUrl: imageUri,
        toFile: filePath,
      }).promise;

      if (downloadResult.statusCode !== 200) {
        throw new Error('下载图片失败');
      }
    } else {
      // 本地文件，直接复制
      await RNFS.copyFile(imageUri, filePath);
    }

    return filePath;
  }

  // 下载并保存漫画
  // onProgress 可选进度回调（done 已处理页数 / total 总页数），不传时保持原有行为
  async downloadComic(
    comic: Comic,
    onProgress?: (done: number, total: number) => void,
  ): Promise<Comic> {
    const localComic: Comic = {
      ...comic,
      isLocal: true,
      chapters: [],
    };

    // 汇总所有待下载页，便于并发下载与统一进度统计
    type PageTask = { chapter: Chapter; index: number; url: string };
    const tasks: PageTask[] = [];
    comic.chapters.forEach(chapter => {
      chapter.pages.forEach((url, index) => {
        tasks.push({ chapter, index, url });
      });
    });

    const total = tasks.length;
    let done = 0;
    const failedPages: string[] = [];

    // 结果按章节分桶保存
    const savedPagesMap = new Map<string, string[]>();
    comic.chapters.forEach(chapter => savedPagesMap.set(chapter.id, []));

    // 简单 Promise 池：并发度 4
    const CONCURRENCY = 4;
    let cursor = 0;
    const worker = async () => {
      while (cursor < tasks.length) {
        const task = tasks[cursor++];
        try {
          const localPath = await this.saveImage(
            task.url,
            comic.id,
            task.chapter.id,
            task.index,
          );
          savedPagesMap.get(task.chapter.id)?.push(localPath);
        } catch (e) {
          console.error(`下载图片失败: ${task.url}`, e);
          failedPages.push(task.url);
        } finally {
          done++;
          if (onProgress) {
            onProgress(done, total);
          }
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, tasks.length) }, () => worker()));

    // 组装章节（仅收集成功的页）
    for (const chapter of comic.chapters) {
      localComic.chapters.push({
        ...chapter,
        pages: savedPagesMap.get(chapter.id) || [],
      });
    }

    if (failedPages.length > 0) {
      console.warn(`下载完成，失败 ${failedPages.length}/${total} 页`);
    }

    await this.saveComic(localComic);
    return localComic;
  }

  // 导入漫画数据
  async importComicsData(comics: Comic[]): Promise<void> {
    const existing = await this.getLocalComics();

    for (const comic of comics) {
      const existingIndex = existing.findIndex(c => c.id === comic.id);
      if (existingIndex >= 0) {
        existing[existingIndex] = { ...comic, isLocal: true };
      } else {
        existing.push({ ...comic, isLocal: true });
      }
    }

    await storage.setItem(StorageKeys.LOCAL_COMICS, existing);
  }

  // 清理缓存
  async clearCache(): Promise<void> {
    const cacheDir = `${RNFS.DocumentDirectoryPath}/comics`;
    const exists = await RNFS.exists(cacheDir);
    if (exists) {
      await RNFS.unlink(cacheDir);
    }
    await storage.removeItem(StorageKeys.LOCAL_COMICS);
  }
}

export const localService = new LocalComicService();