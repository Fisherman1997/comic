import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  Request,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from '../services/auth.service';
import { LoginDto, RegisterDto } from '../dto/user.dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('login')
  async login(@Body() loginDto: LoginDto) {
    // 老接口契约：业务失败也要返回 HTTP 200 + { success: false, error }
    try {
      const user = await this.authService.validateUser(
        loginDto.username,
        loginDto.password,
      );
      if (!user) {
        return {
          success: false,
          error: '用户名或密码错误',
        };
      }

      const result = this.authService.login(user);
      return {
        success: true,
        data: result,
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
      };
    }
  }

  @Post('register')
  // 注册是写操作入口，比全局 120/min 更严：单 IP 5 次/分钟，防批量注册与撞库试探
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async register(@Body() registerDto: RegisterDto) {
    try {
      const user = await this.authService.register(
        registerDto.username,
        registerDto.email,
        registerDto.password,
      );

      const result = this.authService.login(user);
      return {
        success: true,
        data: result,
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  getProfile(@Request() req) {
    return {
      success: true,
      data: req.user,
    };
  }

  @Get('verify')
  @UseGuards(JwtAuthGuard)
  verifyToken(@Request() req) {
    return {
      success: true,
      data: {
        valid: true,
        user: req.user,
      },
    };
  }
}
