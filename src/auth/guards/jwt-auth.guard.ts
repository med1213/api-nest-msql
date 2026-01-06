import { 
  Injectable, 
  CanActivate, 
  ExecutionContext, 
  UnauthorizedException 
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request, Response } from 'express';
import { TokenManager } from '../services/token-manager.service';
import { CookieHandler } from '../services/cookie-handler.service';
import { SecurityLoggerService } from '../services/security-logger.service';
import { AuthService } from '../auth.service';
import { User } from '../../entities/user.entity';

// Extend Request interface to include user
declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly tokenManager: TokenManager,
    private readonly cookieHandler: CookieHandler,
    private readonly authService: AuthService,
    private readonly reflector: Reflector,
    private readonly securityLogger: SecurityLoggerService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Check if route is marked as public
    const isPublic = this.reflector.getAllAndOverride<boolean>('isPublic', [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();

    try {
      // Extract access token from cookies
      const accessToken = this.cookieHandler.extractToken(request.cookies, 'access');
      
      if (!accessToken) {
        await this.securityLogger.logInvalidToken(
          this.getClientIp(request),
          request.get('User-Agent'),
          'access',
          'Token not found'
        );
        throw new UnauthorizedException('Access token not found');
      }

      // Validate access token
      try {
        const payload = await this.tokenManager.validateAccessToken(accessToken);
        
        // Get user and attach to request
        const user = await this.authService.getUserById(payload.sub);
        if (!user) {
          await this.securityLogger.logInvalidToken(
            this.getClientIp(request),
            request.get('User-Agent'),
            'access',
            'User not found'
          );
          throw new UnauthorizedException('User not found');
        }

        request.user = user;
        return true;

      } catch (tokenError) {
        // If access token is expired, try to refresh automatically
        if (tokenError.message === 'Access token expired') {
          return await this.handleTokenRefresh(request, response);
        }
        
        await this.securityLogger.logInvalidToken(
          this.getClientIp(request),
          request.get('User-Agent'),
          'access',
          tokenError.message
        );
        throw new UnauthorizedException('Invalid access token');
      }

    } catch (error) {
      // Clear cookies on authentication failure
      this.cookieHandler.clearAuthCookies(response);
      throw new UnauthorizedException(error.message || 'Authentication failed');
    }
  }

  /**
   * Handle automatic token refresh when access token is expired
   * @param request - Express Request object
   * @param response - Express Response object
   * @returns Promise<boolean> - True if refresh successful
   */
  private async handleTokenRefresh(request: Request, response: Response): Promise<boolean> {
    try {
      // Extract refresh token from cookies
      const refreshToken = this.cookieHandler.extractToken(request.cookies, 'refresh');
      
      if (!refreshToken) {
        await this.securityLogger.logInvalidToken(
          this.getClientIp(request),
          request.get('User-Agent'),
          'refresh',
          'Refresh token not found'
        );
        throw new UnauthorizedException('Refresh token not found');
      }

      // Attempt to refresh tokens
      const { user, tokens } = await this.authService.refreshTokens(refreshToken);

      // Set new cookies
      this.cookieHandler.setAuthCookies(response, tokens);

      // Attach user to request
      request.user = user;

      return true;

    } catch (refreshError) {
      // If refresh fails, clear all cookies
      this.cookieHandler.clearAuthCookies(response);
      await this.securityLogger.logInvalidToken(
        this.getClientIp(request),
        request.get('User-Agent'),
        'refresh',
        refreshError.message
      );
      throw new UnauthorizedException('Token refresh failed');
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