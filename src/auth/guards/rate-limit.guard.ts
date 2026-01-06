import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { RateLimiterService } from '../services/rate-limiter.service';
import { SecurityLoggerService } from '../services/security-logger.service';

export interface RateLimitOptions {
  type: 'login' | 'refresh' | 'general';
  skipSuccessfulRequests?: boolean;
}

export const RATE_LIMIT_KEY = 'rate_limit';

/**
 * Decorator to configure rate limiting for specific endpoints
 * @param options - Rate limiting configuration
 */
export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly rateLimiterService: RateLimiterService,
    private readonly reflector: Reflector,
    private readonly securityLogger: SecurityLoggerService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const rateLimitOptions = this.reflector.get<RateLimitOptions>(
      RATE_LIMIT_KEY,
      context.getHandler(),
    );

    // If no rate limit configuration, allow request
    if (!rateLimitOptions) {
      return true;
    }

    const ipAddress = this.getClientIp(request);
    const { type } = rateLimitOptions;

    try {
      switch (type) {
        case 'login':
          await this.checkLoginRateLimit(request, ipAddress);
          break;
        case 'refresh':
          await this.checkRefreshRateLimit(ipAddress);
          break;
        case 'general':
          // For general endpoints, use a basic IP-based rate limit
          await this.checkGeneralRateLimit(ipAddress);
          break;
        default:
          // Unknown type, allow request
          return true;
      }

      return true;
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      
      // Log unexpected errors but don't block request
      console.error('Rate limiting error:', error);
      return true;
    }
  }

  /**
   * Check rate limits for login endpoints
   * @param request - HTTP request
   * @param ipAddress - Client IP address
   */
  private async checkLoginRateLimit(request: Request, ipAddress: string): Promise<void> {
    // Check IP-based rate limit
    const ipLimit = await this.rateLimiterService.checkLoginRateLimit(ipAddress);
    if (ipLimit.isLimited) {
      await this.securityLogger.logRateLimitExceeded(ipAddress, 'login');
      throw new HttpException(
        {
          message: 'Too many login attempts from this IP address. Please try again later.',
          retryAfter: ipLimit.retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Check user-based rate limit if email is provided
    const email = request.body?.email;
    if (email && typeof email === 'string') {
      const userLimit = await this.rateLimiterService.checkUserLoginRateLimit(email);
      if (userLimit.isLimited) {
        await this.securityLogger.logRateLimitExceeded(ipAddress, 'login', email);
        throw new HttpException(
          {
            message: 'Too many login attempts for this account. Please try again later.',
            retryAfter: userLimit.retryAfter,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    // Record the attempt (will be reset on successful login)
    await this.rateLimiterService.recordLoginAttempt(ipAddress);
    if (email && typeof email === 'string') {
      await this.rateLimiterService.recordUserLoginAttempt(email);
    }
  }

  /**
   * Check rate limits for refresh token endpoints
   * @param ipAddress - Client IP address
   */
  private async checkRefreshRateLimit(ipAddress: string): Promise<void> {
    const limit = await this.rateLimiterService.checkRefreshRateLimit(ipAddress);
    if (limit.isLimited) {
      await this.securityLogger.logRateLimitExceeded(ipAddress, 'refresh');
      throw new HttpException(
        {
          message: 'Too many token refresh attempts. Please try again later.',
          retryAfter: limit.retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Record the attempt
    await this.rateLimiterService.recordRefreshAttempt(ipAddress);
  }

  /**
   * Check general rate limits (basic IP-based limiting)
   * @param ipAddress - Client IP address
   */
  private async checkGeneralRateLimit(ipAddress: string): Promise<void> {
    // For general endpoints, we can use a simple check
    // This is a placeholder - you might want to implement a separate general rate limiter
    // For now, we'll use the refresh rate limit as it's more permissive
    const limit = await this.rateLimiterService.checkRefreshRateLimit(ipAddress);
    if (limit.isLimited) {
      await this.securityLogger.logRateLimitExceeded(ipAddress, 'general');
      throw new HttpException(
        {
          message: 'Too many requests. Please try again later.',
          retryAfter: limit.retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /**
   * Extract client IP address from request
   * @param request - HTTP request
   * @returns Client IP address
   */
  private getClientIp(request: Request): string {
    // Check various headers for the real IP address
    const forwarded = request.headers['x-forwarded-for'];
    const realIp = request.headers['x-real-ip'];
    const cfConnectingIp = request.headers['cf-connecting-ip'];
    
    if (typeof forwarded === 'string') {
      // X-Forwarded-For can contain multiple IPs, take the first one
      return forwarded.split(',')[0].trim();
    }
    
    if (typeof realIp === 'string') {
      return realIp;
    }
    
    if (typeof cfConnectingIp === 'string') {
      return cfConnectingIp;
    }
    
    // Fallback to connection remote address
    return request.ip || request.socket?.remoteAddress || 'unknown';
  }
}