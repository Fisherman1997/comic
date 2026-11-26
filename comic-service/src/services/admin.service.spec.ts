import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AdminService } from './admin.service';
import { UserRole, UserStatus } from '../common/enums';

describe('AdminService', () => {
  let service: AdminService;
  let userRepository: {
    findOne: jest.Mock;
    update: jest.Mock;
  };
  let auditLogService: { record: jest.Mock };
  let jwtService: {
    sign: jest.Mock;
    verify: jest.Mock;
  };
  let configService: { get: jest.Mock };

  const adminUser = {
    id: 'admin-1',
    username: 'boss',
    email: 'boss@example.com',
    password: bcrypt.hashSync('secret123', 4),
    role: UserRole.ADMIN,
    status: UserStatus.ACTIVE,
  };

  beforeEach(() => {
    userRepository = {
      findOne: jest.fn(),
      update: jest.fn().mockResolvedValue(undefined),
    };
    auditLogService = { record: jest.fn().mockResolvedValue(undefined) };
    jwtService = {
      sign: jest.fn().mockReturnValue('signed-token'),
      verify: jest.fn(),
    };
    configService = { get: jest.fn().mockReturnValue('8h') };
    service = new AdminService(
      userRepository as any,
      {} as any, // comicRepository
      {} as any, // chapterRepository
      {} as any, // tagRepository
      auditLogService as any,
      {} as any, // systemSettingService
      jwtService as any,
      configService as any,
    );
  });

  describe('login', () => {
    it('密码错误时抛 401 并记录 LOGIN_FAILED 审计', async () => {
      userRepository.findOne.mockResolvedValue(adminUser);

      await expect(
        service.login({ username: 'boss', password: 'wrong' } as any),
      ).rejects.toThrow(UnauthorizedException);
      expect(auditLogService.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'LOGIN_FAILED' }),
      );
    });

    it('普通用户（user 角色）没有后台登录权限', async () => {
      userRepository.findOne.mockResolvedValue({
        ...adminUser,
        role: UserRole.USER,
      });

      await expect(
        service.login({ username: 'boss', password: 'secret123' } as any),
      ).rejects.toThrow(ForbiddenException);
      expect(jwtService.sign).not.toHaveBeenCalled();
    });

    it('被禁用的管理员拒绝登录', async () => {
      userRepository.findOne.mockResolvedValue({
        ...adminUser,
        status: UserStatus.DISABLED,
      });

      await expect(
        service.login({ username: 'boss', password: 'secret123' } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('登录成功签发 token 且返回不含密码的用户', async () => {
      userRepository.findOne.mockResolvedValue(adminUser);

      const result = await service.login({
        username: 'boss',
        password: 'secret123',
      } as any);

      expect(result.token).toBe('signed-token');
      expect(result.user).not.toHaveProperty('password');
      expect(jwtService.sign).toHaveBeenCalledWith(
        { sub: 'admin-1', username: 'boss', role: UserRole.ADMIN },
        { expiresIn: '8h' },
      );
      expect(auditLogService.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'LOGIN_SUCCESS' }),
      );
    });
  });

  describe('refreshFromRequest', () => {
    it('缺少 Bearer 头时抛 401', async () => {
      await expect(service.refreshFromRequest(undefined)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('验签失败（伪造 token）时抛 401', async () => {
      jwtService.verify.mockImplementation(() => {
        throw new Error('invalid signature');
      });
      await expect(service.refreshFromRequest('Bearer forged')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('过期但签名有效的 token 允许续签（ignoreExpiration）', async () => {
      jwtService.verify.mockReturnValue({ sub: 'admin-1' });
      userRepository.findOne.mockResolvedValue(adminUser);

      const result = await service.refreshFromRequest(
        'Bearer expired-but-valid',
      );

      expect(jwtService.verify).toHaveBeenCalledWith(
        'Bearer expired-but-valid'.slice(7),
        {
          ignoreExpiration: true,
        },
      );
      expect(result).toEqual({ token: 'signed-token' });
    });

    it('账号被禁用后旧 token 不能再换新 token', async () => {
      jwtService.verify.mockReturnValue({ sub: 'admin-1' });
      userRepository.findOne.mockResolvedValue({
        ...adminUser,
        status: UserStatus.DISABLED,
      });

      await expect(service.refreshFromRequest('Bearer old')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(jwtService.sign).not.toHaveBeenCalled();
    });
  });

  describe('verifyAdminRequest', () => {
    it('无凭证时抛 401', async () => {
      await expect(service.verifyAdminRequest(undefined)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('非后台角色（普通用户）拒绝', async () => {
      jwtService.verify.mockReturnValue({ sub: 'user-9' });
      userRepository.findOne.mockResolvedValue({
        ...adminUser,
        id: 'user-9',
        role: UserRole.USER,
      });

      await expect(service.verifyAdminRequest('Bearer t')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('有效管理员返回剔除密码的用户', async () => {
      jwtService.verify.mockReturnValue({ sub: 'admin-1' });
      userRepository.findOne.mockResolvedValue(adminUser);

      const user = await service.verifyAdminRequest('Bearer t');

      expect(user).not.toHaveProperty('password');
      expect(user.username).toBe('boss');
    });
  });

  describe('download token（导出直下）', () => {
    it('一次性：同一 token 第二次消费即失效', () => {
      const { token } = service.createDownloadToken('admin-1');

      expect(() => service.consumeDownloadToken(token)).not.toThrow();
      expect(() => service.consumeDownloadToken(token)).toThrow(
        UnauthorizedException,
      );
    });

    it('未知 token 直接拒绝', () => {
      expect(() => service.consumeDownloadToken('no-such-token')).toThrow(
        UnauthorizedException,
      );
    });

    it('签发的 token 60 秒有效', () => {
      const result = service.createDownloadToken('admin-1');
      expect(result.token).toMatch(/^[0-9a-f]{48}$/);
      expect(result.expiresIn).toBe(60);
    });
  });

  describe('changePassword', () => {
    it('原密码不正确时抛 BadRequest', async () => {
      userRepository.findOne.mockResolvedValue(adminUser);

      await expect(
        service.changePassword('admin-1', {
          oldPassword: 'wrong',
          newPassword: 'newpass123',
        } as any),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('exportData', () => {
    it('章节按 order 排序并输出精简结构', async () => {
      const comicRepo = {
        find: jest.fn().mockResolvedValue([
          {
            title: 'A',
            author: '作者',
            description: '描述',
            cover: '/uploads/covers/x.png',
            tags: ['热血'],
            status: 'published',
            chapters: [
              { title: '第2话', order: 2, pages: ['b.jpg'] },
              { title: '第1话', order: 1, pages: ['a.jpg'] },
            ],
          },
        ]),
      };
      service = new AdminService(
        userRepository as any,
        comicRepo as any,
        {} as any,
        {} as any,
        auditLogService as any,
        {} as any,
        jwtService as any,
        configService as any,
      );

      const payload = await service.exportData();

      expect(payload.comics[0].chapters.map((ch: any) => ch.title)).toEqual([
        '第1话',
        '第2话',
      ]);
      expect(payload.comics[0]).not.toHaveProperty('id');
      expect(payload.version).toBe('1.0.0');
    });
  });
});
