import {
  Injectable,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { UserService } from './user.service';
import { SystemSettingService } from './system-setting.service';
import { User } from '../entities/user.entity';
import { UserRole } from '../common/enums';

@Injectable()
export class AuthService {
  constructor(
    private userService: UserService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private systemSettingService: SystemSettingService,
  ) {}

  async validateUser(username: string, password: string): Promise<any> {
    const user = await this.userService.findByUsername(username);

    if (user && (await bcrypt.compare(password, user.password))) {
      await this.userService.update(user.id, { lastLoginAt: new Date() });
      const { password: _password, ...result } = user;
      return result;
    }

    return null;
  }

  login(user: User) {
    const payload = { sub: user.id, username: user.username, role: user.role };

    return {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      token: this.jwtService.sign(payload),
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  async register(
    username: string,
    email: string,
    password: string,
  ): Promise<User> {
    if (
      !(await this.systemSettingService.isEnabled('registrationEnabled', true))
    ) {
      throw new ForbiddenException('注册功能已关闭');
    }

    // 检查用户名是否已存在
    const existingUser = await this.userService.findByUsername(username);
    if (existingUser) {
      throw new ConflictException('用户名已存在');
    }

    // 检查邮箱是否已存在
    const existingEmail = await this.userService.findByEmail(email);
    if (existingEmail) {
      throw new ConflictException('邮箱已注册');
    }

    // 加密密码
    const hashedPassword = await bcrypt.hash(password, 12);

    // 创建用户
    const user = await this.userService.create({
      username,
      email,
      password: hashedPassword,
      role: UserRole.USER,
    });

    return user;
  }

  async validateToken(token: string): Promise<boolean> {
    try {
      await this.jwtService.verifyAsync(token, {
        secret: this.configService.get('JWT_SECRET'),
      });
      return true;
    } catch {
      return false;
    }
  }
}
