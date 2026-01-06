import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { User } from '../../entities/user.entity';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface JwtPayload {
  sub: number; // user ID
  email: string;
  sessionId: string;
  type: 'access' | 'refresh';
  iat: number;
  exp: number;
}

@Injectable()
export class TokenManager {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Generate both access and refresh tokens for a user
   * @param user - User entity
   * @param sessionId - Session identifier
   * @returns TokenPair with access and refresh tokens
   */
  generateTokenPair(user: User, sessionId: string): TokenPair {
    const payload = {
      sub: user.id,
      email: user.email,
      sessionId,
    };

    // Generate access token (15 minutes)
    const accessToken = this.jwtService.sign(
      { ...payload, type: 'access' },
      {
        secret: this.configService.get<string>('JWT_SECRET'),
        expiresIn: '15m',
      }
    );

    // Generate refresh token (7 days)
    const refreshToken = this.jwtService.sign(
      { ...payload, type: 'refresh' },
      {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET') || 
                this.configService.get<string>('JWT_SECRET'),
        expiresIn: '7d',
      }
    );

    return {
      accessToken,
      refreshToken,
    };
  }

  /**
   * Validate and decode an access token
   * @param token - JWT access token
   * @returns Promise<JwtPayload> - Decoded token payload
   * @throws Error if token is invalid or expired
   */
  async validateAccessToken(token: string): Promise<JwtPayload> {
    try {
      const payload = this.jwtService.verify(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
      }) as JwtPayload;

      if (payload.type !== 'access') {
        throw new Error('Invalid token type');
      }

      return payload;
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        throw new Error('Access token expired');
      } else if (error.name === 'JsonWebTokenError') {
        throw new Error('Invalid access token');
      }
      throw new Error('Token validation failed');
    }
  }

  /**
   * Validate and decode a refresh token
   * @param token - JWT refresh token
   * @returns Promise<JwtPayload> - Decoded token payload
   * @throws Error if token is invalid or expired
   */
  async validateRefreshToken(token: string): Promise<JwtPayload> {
    try {
      const payload = this.jwtService.verify(token, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET') || 
                this.configService.get<string>('JWT_SECRET'),
      }) as JwtPayload;

      if (payload.type !== 'refresh') {
        throw new Error('Invalid token type');
      }

      return payload;
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        throw new Error('Refresh token expired');
      } else if (error.name === 'JsonWebTokenError') {
        throw new Error('Invalid refresh token');
      }
      throw new Error('Token validation failed');
    }
  }

  /**
   * Extract token from cookie string
   * @param cookies - Cookie header string
   * @param tokenType - Type of token to extract ('access' | 'refresh')
   * @returns string | null - Extracted token or null if not found
   */
  extractTokenFromCookie(
    cookies: string,
    tokenType: 'access' | 'refresh'
  ): string | null {
    if (!cookies) {
      return null;
    }

    const cookieName = tokenType === 'access' ? 'access_token' : 'refresh_token';
    const cookieRegex = new RegExp(`${cookieName}=([^;]+)`);
    const match = cookies.match(cookieRegex);

    return match ? match[1] : null;
  }

  /**
   * Check if a token is expired without throwing an error
   * @param token - JWT token to check
   * @param tokenType - Type of token ('access' | 'refresh')
   * @returns boolean - True if token is expired
   */
  isTokenExpired(token: string, tokenType: 'access' | 'refresh'): boolean {
    try {
      const secret = tokenType === 'access' 
        ? this.configService.get<string>('JWT_SECRET')
        : this.configService.get<string>('JWT_REFRESH_SECRET') || 
          this.configService.get<string>('JWT_SECRET');

      this.jwtService.verify(token, { secret });
      return false;
    } catch (error) {
      return error.name === 'TokenExpiredError';
    }
  }

  /**
   * Decode token payload without verification (for expired tokens)
   * @param token - JWT token to decode
   * @returns JwtPayload | null - Decoded payload or null if invalid
   */
  decodeToken(token: string): JwtPayload | null {
    try {
      return this.jwtService.decode(token) as JwtPayload;
    } catch (error) {
      return null;
    }
  }
}