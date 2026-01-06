import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';

import { User } from '../entities/user.entity';
import { Session } from '../entities/session.entity';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TokenManager } from './services/token-manager.service';
import { PasswordHasher } from './services/password-hasher.service';
import { SessionManager } from './services/session-manager.service';
import { CookieHandler } from './services/cookie-handler.service';
import { RateLimiterService } from './services/rate-limiter.service';
import { SecurityLoggerService } from './services/security-logger.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RateLimitGuard } from './guards/rate-limit.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Session]),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: '15m',
        },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    TokenManager,
    PasswordHasher,
    SessionManager,
    CookieHandler,
    RateLimiterService,
    SecurityLoggerService,
    JwtAuthGuard,
    RateLimitGuard,
  ],
  exports: [
    AuthService, 
    JwtAuthGuard, 
    RateLimitGuard, 
    SecurityLoggerService,
    TokenManager,
    CookieHandler,
  ],
})
export class AuthModule {}