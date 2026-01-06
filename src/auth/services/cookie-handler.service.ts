import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { TokenPair } from './token-manager.service';

export interface CookieOptions {
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'strict' | 'lax' | 'none';
  path: string;
  domain?: string;
  maxAge: number;
}

@Injectable()
export class CookieHandler {
  constructor(private readonly configService: ConfigService) {}

  /**
   * Set authentication cookies for both access and refresh tokens
   * @param response - Express Response object
   * @param tokens - TokenPair containing access and refresh tokens
   */
  setAuthCookies(response: Response, tokens: TokenPair): void {
    // Set access token cookie (15 minutes)
    response.cookie('access_token', tokens.accessToken, this.getCookieOptions('access'));
    
    // Set refresh token cookie (7 days)
    response.cookie('refresh_token', tokens.refreshToken, this.getCookieOptions('refresh'));
  }

  /**
   * Clear all authentication cookies
   * @param response - Express Response object
   */
  clearAuthCookies(response: Response): void {
    const baseCookieOptions = {
      httpOnly: true,
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      sameSite: 'strict' as const,
      path: '/',
      domain: this.configService.get<string>('COOKIE_DOMAIN'),
    };

    // Clear access token cookie
    response.clearCookie('access_token', baseCookieOptions);
    
    // Clear refresh token cookie
    response.clearCookie('refresh_token', baseCookieOptions);
  }

  /**
   * Get cookie options based on token type
   * @param tokenType - Type of token ('access' | 'refresh')
   * @returns CookieOptions - Cookie configuration object
   */
  getCookieOptions(tokenType: 'access' | 'refresh'): CookieOptions {
    const isProduction = this.configService.get<string>('NODE_ENV') === 'production';
    const cookieDomain = this.configService.get<string>('COOKIE_DOMAIN');

    // Base cookie options for security
    const baseOptions: CookieOptions = {
      httpOnly: true, // Prevent JavaScript access (XSS protection)
      secure: isProduction, // HTTPS only in production
      sameSite: 'strict', // CSRF protection
      path: '/',
      maxAge: 0, // Will be set based on token type
    };

    // Add domain if configured
    if (cookieDomain) {
      baseOptions.domain = cookieDomain;
    }

    // Set expiration based on token type
    if (tokenType === 'access') {
      // Access token: 15 minutes (15 * 60 * 1000 ms)
      baseOptions.maxAge = 15 * 60 * 1000;
    } else {
      // Refresh token: 7 days (7 * 24 * 60 * 60 * 1000 ms)
      baseOptions.maxAge = 7 * 24 * 60 * 60 * 1000;
    }

    return baseOptions;
  }

  /**
   * Extract token from request cookies
   * @param cookies - Request cookies object
   * @param tokenType - Type of token to extract ('access' | 'refresh')
   * @returns string | undefined - Extracted token or undefined if not found
   */
  extractToken(cookies: any, tokenType: 'access' | 'refresh'): string | undefined {
    const cookieName = tokenType === 'access' ? 'access_token' : 'refresh_token';
    return cookies?.[cookieName];
  }

  /**
   * Check if cookies are configured for secure environment
   * @returns boolean - True if running in secure environment
   */
  isSecureEnvironment(): boolean {
    return this.configService.get<string>('NODE_ENV') === 'production';
  }
}