import {
  Controller,
  Post,
  Body,
  Res,
  HttpStatus,
  HttpException,
  UseGuards,
  Req,
  Get,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiBearerAuth,
  ApiCookieAuth,
  ApiUnauthorizedResponse,
  ApiBadRequestResponse,
  ApiTooManyRequestsResponse,
  ApiConflictResponse,
} from '@nestjs/swagger';
import type { Response, Request } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { AuthResponse } from './dto/auth-response.dto';
import { UserProfile } from './dto/user-profile.dto';
import { CookieHandler } from './services/cookie-handler.service';
import { TokenManager } from './services/token-manager.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RateLimitGuard, RateLimit } from './guards/rate-limit.guard';
import { Public } from './decorators/public.decorator';
import type { DeviceInfo } from './services/session-manager.service';
import { plainToInstance } from 'class-transformer';
import { User } from '../entities/user.entity';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly cookieHandler: CookieHandler,
    private readonly tokenManager: TokenManager,
  ) {}

  @Post('register')
  @Public()
  @ApiOperation({
    summary: 'Register a new user',
    description:
      'Creates a new user account with email and password. Returns user profile and sets authentication cookies.',
  })
  @ApiBody({
    type: RegisterDto,
    description: 'User registration data',
    examples: {
      example1: {
        summary: 'Basic registration',
        description: 'Register a new user with required fields',
        value: {
          email: 'john.doe@example.com',
          password: 'SecurePass123!',
          name: 'John Doe',
          age: 30,
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'User successfully registered',
    type: AuthResponse,
    examples: {
      success: {
        summary: 'Successful registration',
        value: {
          user: {
            id: 1,
            email: 'john.doe@example.com',
            name: 'John Doe',
            age: 30,
            isActive: true,
            lastLoginAt: null,
            createdAt: '2024-01-01T00:00:00.000Z',
            updatedAt: '2024-01-01T00:00:00.000Z',
          },
          message: 'Registration successful',
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Invalid input data or validation errors',
    examples: {
      validation: {
        summary: 'Validation error',
        value: {
          statusCode: 400,
          message: [
            'email must be a valid email address',
            'password is too weak',
          ],
          error: 'Bad Request',
        },
      },
    },
  })
  @ApiConflictResponse({
    description: 'Email already exists',
    examples: {
      conflict: {
        summary: 'Email conflict',
        value: {
          statusCode: 409,
          message: 'Email already exists',
          error: 'Conflict',
        },
      },
    },
  })
  @ApiTooManyRequestsResponse({
    description: 'Rate limit exceeded',
    examples: {
      rateLimit: {
        summary: 'Too many requests',
        value: {
          statusCode: 429,
          message: 'Too many requests, please try again later',
          error: 'Too Many Requests',
        },
      },
    },
  })
  async register(
    @Body() registerDto: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    try {
      const user = await this.authService.register(registerDto);

      const userProfile = new UserProfile({
        id: user.id,
        email: user.email,
        name: user.name,
        age: user.age,
        isActive: user.isActive,
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      });

      return new AuthResponse(userProfile, 'User registered successfully');
    } catch (error) {
      if (error.code === '23505') {
        // PostgreSQL unique constraint violation
        throw new HttpException(
          'An account with this email already exists',
          HttpStatus.CONFLICT,
        );
      }

      if (error instanceof HttpException) {
        throw error;
      }

      throw new HttpException(
        'Registration failed. Please try again.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post('login')
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit({ type: 'login' })
  @ApiOperation({
    summary: 'User login',
    description:
      'Authenticates user with email and password. Returns user profile and sets authentication cookies.',
  })
  @ApiBody({
    type: LoginDto,
    description: 'User login credentials',
    examples: {
      example1: {
        summary: 'Basic login',
        description: 'Login with email and password',
        value: {
          email: 'john.doe@example.com',
          password: 'SecurePass123!',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'User successfully authenticated',
    type: AuthResponse,
    examples: {
      success: {
        summary: 'Successful login',
        value: {
          user: {
            id: 1,
            email: 'john.doe@example.com',
            name: 'John Doe',
            age: 30,
            isActive: true,
            lastLoginAt: '2024-01-01T12:00:00.000Z',
            createdAt: '2024-01-01T00:00:00.000Z',
            updatedAt: '2024-01-01T12:00:00.000Z',
          },
          message: 'Login successful',
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Invalid input data',
    examples: {
      validation: {
        summary: 'Validation error',
        value: {
          statusCode: 400,
          message: ['email must be a valid email address'],
          error: 'Bad Request',
        },
      },
    },
  })
  @ApiUnauthorizedResponse({
    description: 'Invalid credentials or account locked',
    examples: {
      invalidCredentials: {
        summary: 'Invalid credentials',
        value: {
          statusCode: 401,
          message: 'Invalid credentials',
          error: 'Unauthorized',
        },
      },
      accountLocked: {
        summary: 'Account locked',
        value: {
          statusCode: 423,
          message: 'Account temporarily locked due to multiple failed attempts',
          error: 'Locked',
        },
      },
    },
  })
  @ApiTooManyRequestsResponse({
    description: 'Rate limit exceeded',
    examples: {
      rateLimit: {
        summary: 'Too many login attempts',
        value: {
          statusCode: 429,
          message: 'Too many requests, please try again later',
          error: 'Too Many Requests',
        },
      },
    },
  })
  async login(
    @Body() loginDto: LoginDto,
    @Res({ passthrough: true }) response: Response,
    @Req() request: Request,
  ): Promise<any> {
    try {
      // Extract device info from request
      const deviceInfo: DeviceInfo = {
        ipAddress: request.ip || request.socket?.remoteAddress || 'unknown',
        userAgent: request.get('User-Agent') || 'unknown',
        deviceType: this.extractDeviceType(request.get('User-Agent') || ''),
      };

      const result = await this.authService.login(loginDto, deviceInfo);
      // console.log('PPPP', result);

      // Set secure HTTP-only cookies
      this.cookieHandler.setAuthCookies(response, result.tokens);

      const userProfile = new UserProfile({
        id: result.user.id,
        email: result.user.email,
        name: result.user.name,
        age: result.user.age,
        isActive: result.user.isActive,
        lastLoginAt: result.user.lastLoginAt,
        createdAt: result.user.createdAt,
        updatedAt: result.user.updatedAt,
      });

      // const authResponse = plainToInstance(
      //   AuthResponse,
      //   {
      //     user: userProfile,
      //     message: 'Login successful',
      //   },
      //   { excludeExtraneousValues: false },
      // );

      // console.log('authResponse', authResponse);

      return result;

      // return new AuthResponse(userProfile, 'Login successful');
    } catch (error) {
      if (error.message === 'Invalid credentials') {
        throw new HttpException('Invalid credentials', HttpStatus.UNAUTHORIZED);
      }

      if (error.message === 'Account locked') {
        throw new HttpException(
          'Account temporarily locked due to multiple failed attempts',
          HttpStatus.LOCKED,
        );
      }

      if (error.message === 'Rate limit exceeded') {
        throw new HttpException(
          'Too many requests, please try again later',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      if (error instanceof HttpException) {
        throw error;
      }

      throw new HttpException(
        'Login failed. Please try again.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'User logout',
    description:
      'Logs out the authenticated user, invalidates session, and clears authentication cookies.',
  })
  @ApiResponse({
    status: 200,
    description: 'User successfully logged out',
    examples: {
      success: {
        summary: 'Successful logout',
        value: {
          message: 'Logout successful',
        },
      },
    },
  })
  @ApiUnauthorizedResponse({
    description: 'Authentication required',
    examples: {
      unauthorized: {
        summary: 'No authentication',
        value: {
          statusCode: 401,
          message: 'Authentication required',
          error: 'Unauthorized',
        },
      },
    },
  })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ message: string }> {
    try {
      const user = request.user as any;
      const sessionId = user.sessionId;

      // Logout through AuthService (handles session cleanup)
      await this.authService.logout(user.sub, sessionId);

      // Clear authentication cookies
      this.cookieHandler.clearAuthCookies(response);

      return { message: 'Logout successful' };
    } catch (error) {
      // Handle graceful logout even if session is invalid
      this.cookieHandler.clearAuthCookies(response);

      if (error.message === 'Session not found') {
        return { message: 'Logout successful' };
      }

      if (error instanceof HttpException) {
        throw error;
      }

      // Still return success for graceful logout
      return { message: 'Logout successful' };
    }
  }

  @Post('refresh')
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit({ type: 'refresh' })
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Refresh authentication tokens',
    description:
      'Refreshes access and refresh tokens using the refresh token from cookies. Implements token rotation for security.',
  })
  @ApiResponse({
    status: 200,
    description: 'Tokens successfully refreshed',
    type: AuthResponse,
    examples: {
      success: {
        summary: 'Successful token refresh',
        value: {
          user: {
            id: 1,
            email: 'john.doe@example.com',
            name: 'John Doe',
            age: 30,
            isActive: true,
            lastLoginAt: '2024-01-01T12:00:00.000Z',
            createdAt: '2024-01-01T00:00:00.000Z',
            updatedAt: '2024-01-01T12:00:00.000Z',
          },
          message: 'Tokens refreshed successfully',
        },
      },
    },
  })
  @ApiUnauthorizedResponse({
    description: 'Invalid or expired refresh token',
    examples: {
      invalidToken: {
        summary: 'Invalid refresh token',
        value: {
          statusCode: 401,
          message: 'Invalid or expired refresh token',
          error: 'Unauthorized',
        },
      },
    },
  })
  @ApiTooManyRequestsResponse({
    description: 'Rate limit exceeded',
    examples: {
      rateLimit: {
        summary: 'Too many refresh attempts',
        value: {
          statusCode: 429,
          message: 'Too many requests, please try again later',
          error: 'Too Many Requests',
        },
      },
    },
  })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    try {
      // Extract refresh token from cookies
      const cookies = request.headers.cookie || '';
      const refreshToken = this.tokenManager.extractTokenFromCookie(
        cookies,
        'refresh',
      );

      if (!refreshToken) {
        throw new HttpException(
          'Refresh token not found',
          HttpStatus.UNAUTHORIZED,
        );
      }

      // Refresh tokens through AuthService (implements token rotation)
      const result = await this.authService.refreshTokens(refreshToken);

      // Set new secure HTTP-only cookies
      this.cookieHandler.setAuthCookies(response, result.tokens);

      const userProfile = new UserProfile({
        id: result.user.id,
        email: result.user.email,
        name: result.user.name,
        age: result.user.age,
        isActive: result.user.isActive,
        lastLoginAt: result.user.lastLoginAt,
        createdAt: result.user.createdAt,
        updatedAt: result.user.updatedAt,
      });

      return new AuthResponse(userProfile, 'Tokens refreshed successfully');
    } catch (error) {
      // Clear cookies on refresh failure for security
      this.cookieHandler.clearAuthCookies(response);

      if (
        error.message === 'Invalid refresh token' ||
        error.message === 'Refresh token expired' ||
        error.message === 'User not found or inactive'
      ) {
        throw new HttpException(
          'Invalid or expired refresh token',
          HttpStatus.UNAUTHORIZED,
        );
      }

      if (error instanceof HttpException) {
        throw error;
      }

      throw new HttpException(
        'Token refresh failed. Please login again.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Get user profile',
    description: 'Returns the profile information of the authenticated user.',
  })
  @ApiResponse({
    status: 200,
    description: 'User profile retrieved successfully',
    type: UserProfile,
    examples: {
      success: {
        summary: 'User profile',
        value: {
          id: 1,
          email: 'john.doe@example.com',
          name: 'John Doe',
          age: 30,
          isActive: true,
          lastLoginAt: '2024-01-01T12:00:00.000Z',
          createdAt: '2024-01-01T00:00:00.000Z',
          updatedAt: '2024-01-01T12:00:00.000Z',
        },
      },
    },
  })
  @ApiUnauthorizedResponse({
    description: 'Authentication required or user inactive',
    examples: {
      unauthorized: {
        summary: 'No authentication',
        value: {
          statusCode: 401,
          message: 'Authentication required',
          error: 'Unauthorized',
        },
      },
      inactive: {
        summary: 'User inactive',
        value: {
          statusCode: 401,
          message: 'User not found or inactive',
          error: 'Unauthorized',
        },
      },
    },
  })
  // async getProfile(@Req() request: Request): Promise<UserProfile> {
  //   try {
  //     const user = request.user as any;
  //     console.log('user', user);

  //     // Get fresh user data from database
  //     const userData = await this.authService.getUserById(user.sub);
  //     console.log('userData', userData);

  //     if (!userData || !userData.isActive) {
  //       throw new HttpException(
  //         'User not found or inactive',
  //         HttpStatus.UNAUTHORIZED,
  //       );
  //     }

  //     return new UserProfile({
  //       id: userData.id,
  //       email: userData.email,
  //       name: userData.name,
  //       age: userData.age,
  //       isActive: userData.isActive,
  //       lastLoginAt: userData.lastLoginAt,
  //       createdAt: userData.createdAt,
  //       updatedAt: userData.updatedAt,
  //     });
  //   } catch (error) {
  //     if (error instanceof HttpException) {
  //       throw error;
  //     }

  //     throw new HttpException(
  //       'Failed to retrieve user profile',
  //       HttpStatus.INTERNAL_SERVER_ERROR,
  //     );
  //   }
  // }
  async getProfile(@Req() request: Request): Promise<UserProfile> {
    try {
      const user = request.user as User;

      // The JWT Guard already attaches the full User entity to request.user
      // No need to fetch from database again since it's already fresh
      if (!user || !user.isActive) {
        throw new HttpException(
          'User not found or inactive',
          HttpStatus.UNAUTHORIZED,
        );
      }
      return user;

      return new UserProfile({
        id: user.id,
        email: user.email,
        name: user.name,
        age: user.age,
        isActive: user.isActive,
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      });
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      throw new HttpException(
        'Failed to retrieve user profile',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Extract device type from user agent string
   * @param userAgent - User agent string
   * @returns Device type classification
   */
  private extractDeviceType(userAgent: string): string {
    const ua = userAgent.toLowerCase();

    if (
      ua.includes('mobile') ||
      ua.includes('android') ||
      ua.includes('iphone')
    ) {
      return 'mobile';
    }

    if (ua.includes('tablet') || ua.includes('ipad')) {
      return 'tablet';
    }

    return 'desktop';
  }
}
