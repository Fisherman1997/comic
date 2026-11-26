import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserService } from '../services/user.service';
import { UserStatus } from '../common/enums';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    private userService: UserService,
  ) {
    const secret = configService.get<string>('JWT_SECRET');
    if (!secret) {
      // 绝不回退到源码里的默认密钥：否则任何人都能伪造任意 sub 的 token
      throw new Error('JWT_SECRET 未配置，拒绝以默认密钥启动');
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: any) {
    const user = await this.userService.findById(payload.sub);
    if (!user || user.status === UserStatus.DISABLED) {
      throw new UnauthorizedException('账号不存在或已被禁用');
    }
    // req.user 会被 /auth/profile、/auth/verify、@CurrentUser 直接回传，必须剔除密码哈希
    const { password: _password, ...safeUser } = user;
    return safeUser;
  }
}
