import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ComicService } from './comic.service';
import { ComicStatus, ReviewStatus } from '../common/enums';

describe('ComicService', () => {
  let service: ComicService;
  let comicRepository: {
    findAndCount: jest.Mock;
    findOne: jest.Mock;
    find: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    increment: jest.Mock;
    delete: jest.Mock;
  };
  let chapterRepository: {
    create: jest.Mock;
    save: jest.Mock;
    findOne: jest.Mock;
  };
  let systemSettingService: {
    get: jest.Mock;
    isEnabled: jest.Mock;
  };

  beforeEach(() => {
    comicRepository = {
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
      findOne: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((payload) => payload),
      save: jest.fn((payload) => Promise.resolve(payload)),
      increment: jest.fn(),
      delete: jest.fn(),
    };
    chapterRepository = {
      create: jest.fn((payload) => payload),
      save: jest.fn((payload) => Promise.resolve(payload)),
      findOne: jest.fn(),
    };
    systemSettingService = {
      get: jest.fn().mockResolvedValue('500'),
      isEnabled: jest.fn().mockResolvedValue(false),
    };
    service = new ComicService(
      comicRepository as any,
      chapterRepository as any,
      systemSettingService as any,
    );
  });

  describe('search', () => {
    it('只查询已发布且审核通过的漫画', async () => {
      await service.search('海贼');

      const [where] = comicRepository.findAndCount.mock.calls[0][0].where ?? [];
      const conditions = comicRepository.findAndCount.mock.calls[0][0].where;
      expect(Array.isArray(conditions)).toBe(true);
      for (const condition of conditions) {
        expect(condition.status).toBe(ComicStatus.PUBLISHED);
        expect(condition.reviewStatus).toBe(ReviewStatus.APPROVED);
      }
      expect(where.title ?? where.author ?? where.description).toBeDefined();
    });
  });

  describe('incrementViewCount', () => {
    it('UPDATE 命中行时返回 true', async () => {
      comicRepository.increment.mockResolvedValue({ affected: 1 });
      await expect(service.incrementViewCount('comic-1')).resolves.toBe(true);
      expect(comicRepository.increment).toHaveBeenCalledWith(
        { id: 'comic-1' },
        'viewCount',
        1,
      );
    });

    it('漫画不存在（affected=0）时返回 false', async () => {
      comicRepository.increment.mockResolvedValue({ affected: 0 });
      await expect(service.incrementViewCount('missing')).resolves.toBe(false);
    });
  });

  describe('importForUser', () => {
    it('按 userId+title 去重，已存在的漫画跳过', async () => {
      comicRepository.find.mockResolvedValue([{ id: 'c1', title: '海贼王' }]);

      const result = await service.importForUser('user-1', [
        {
          title: '海贼王',
          chapters: [{ title: '1', pages: ['https://x/1.jpg'] }],
        },
      ]);

      expect(result).toEqual({ imported: 0, skipped: 1 });
      expect(comicRepository.create).not.toHaveBeenCalled();
    });

    it('只保留 http(s) 页面，过滤 file:// 本地路径', async () => {
      const result = await service.importForUser('user-1', [
        {
          title: '测试漫画',
          chapters: [
            {
              title: '第1话',
              pages: ['file:///local/a.jpg', 'https://cdn/1.jpg'],
            },
          ],
        },
      ]);

      expect(result).toEqual({ imported: 1, skipped: 0 });
      const saved = comicRepository.save.mock.calls[0][0];
      expect(saved.status).toBe(ComicStatus.PUBLISHED);
      expect(saved.reviewStatus).toBe(ReviewStatus.APPROVED);
      expect(saved.userId).toBe('user-1');
      expect(saved.chapters).toHaveLength(1);
      expect(saved.chapters[0].pages).toEqual(['https://cdn/1.jpg']);
    });

    it('全部页面无效的漫画整本跳过', async () => {
      const result = await service.importForUser('user-1', [
        {
          title: '本地漫画',
          chapters: [{ title: '1', pages: ['file:///only-local.jpg'] }],
        },
        { title: '空章节漫画', chapters: [] },
      ]);

      expect(result).toEqual({ imported: 0, skipped: 2 });
      expect(comicRepository.create).not.toHaveBeenCalled();
    });

    it('开启上传审核时导入结果进入待审队列', async () => {
      systemSettingService.isEnabled.mockResolvedValue(true);

      await service.importForUser('user-1', [
        {
          title: '待审漫画',
          chapters: [{ title: '1', pages: ['https://cdn/1.jpg'] }],
        },
      ]);

      const saved = comicRepository.save.mock.calls[0][0];
      expect(saved.status).toBe(ComicStatus.DRAFT);
      expect(saved.reviewStatus).toBe(ReviewStatus.PENDING);
    });
  });

  describe('uploadChapterImages', () => {
    it('章节标题为空时抛 BadRequest', async () => {
      await expect(
        service.uploadChapterImages(
          'c1',
          [{} as any],
          '  ',
          undefined,
          'http://x',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('没有图片文件时抛 BadRequest', async () => {
      await expect(
        service.uploadChapterImages('c1', [], '第一话', undefined, 'http://x'),
      ).rejects.toThrow(BadRequestException);
    });

    it('漫画不存在时抛 NotFound', async () => {
      comicRepository.findOne.mockResolvedValue(null);
      await expect(
        service.uploadChapterImages(
          'missing',
          [{ originalname: 'a.jpg' } as any],
          '第一话',
          undefined,
          'http://x',
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
