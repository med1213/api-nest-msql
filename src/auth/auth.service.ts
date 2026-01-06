import {
  Injectable,
  ConflictException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { Session } from '../entities/session.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { UserProfile } from './dto/user-profile.dto';
import { PasswordHasher } from './services/password-hasher.service';
import { TokenManager, TokenPair } from './services/token-manager.service';
import { SessionManager, DeviceInfo } from './services/session-manager.service';
import { RateLimiterService } from './services/rate-limiter.service';
import { SecurityLoggerService } from './services/security-logger.service';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenManager: TokenManager,
    private readonly sessionManager: SessionManager,
    private readonly rateLimiterService: RateLimiterService,
    private readonly securityLogger: SecurityLoggerService,
  ) {}

  /**
   * Register a new user
   * @param registerDto - Registration data
   * @returns Promise<User> - Created user
   * @throws ConflictException if email already exists
   * @throws BadRequestException if validation fails
   */
  async register(registerDto: RegisterDto): Promise<User> {
    const { email, password, name, age } = registerDto;

    // Check if user already exists
    const existingUser = await this.userRepository.findOne({
      where: { email: email.toLowerCase() },
    });

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    // Validate password strength (additional validation beyond DTO)
    const passwordValidation =
      this.passwordHasher.validatePasswordStrength(password);
    if (!passwordValidation.isValid) {
      throw new BadRequestException({
        message: 'Password validation failed',
        errors: passwordValidation.errors,
      });
    }

    // Hash the password
    const hashedPassword = await this.passwordHasher.hashPassword(password);

    // Create new user
    const user = this.userRepository.create({
      email: email.toLowerCase(),
      password: hashedPassword,
      name: name.trim(),
      age,
      isActive: true,
      loginAttempts: 0,
    });

    // Save user to database
    const savedUser = await this.userRepository.save(user);

    // Log successful registration
    await this.securityLogger.logRegistration(savedUser.id, savedUser.email);

    // Return user without password
    const { password: _, ...userWithoutPassword } = savedUser;
    return userWithoutPassword as User;
  }

  /**
   * Convert User entity to UserProfile DTO
   * @param user - User entity
   * @returns UserProfile - User profile DTO
   */
  private toUserProfile(user: User): UserProfile {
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
  }

  /**
   * Get user by ID
   * @param id - User ID
   * @returns Promise<User | null> - User or null if not found
   */
  // async getUserById(id: number): Promise<User | null> {
  //   return await this.userRepository.findOne({
  //     where: { id, isActive: true }
  //   });
  // }

  async getUserById(id: number): Promise<User | null> {
    console.log('getUserById called with id:', id, 'type:', typeof id);

    const user = await this.userRepository.findOne({
      where: { id, isActive: true },
    });

    console.log('getUserById found user:', user?.id, user?.email);

    return user;
  }

  /**
   * Login user with credentials
   * @param loginDto - Login credentials
   * @param deviceInfo - Device and request information
   * @returns Promise<{ user: User; tokens: TokenPair }> - User and tokens
   * @throws UnauthorizedException if credentials are invalid or account is locked
   */
  async login(
    loginDto: LoginDto,
    deviceInfo: DeviceInfo,
  ): Promise<{ user: User; tokens: TokenPair }> {
    const { email, password } = loginDto;

    // Find user by email
    const user = await this.userRepository.findOne({
      where: { email: email.toLowerCase() },
    });

    // Check if account is locked (before checking credentials to prevent timing attacks)
    if (user && (await this.rateLimiterService.isAccountLocked(user.id))) {
      await this.securityLogger.logLoginFailure(
        email,
        deviceInfo.ipAddress,
        deviceInfo.userAgent,
        'Account locked',
      );
      throw new UnauthorizedException(
        'Account is temporarily locked due to multiple failed login attempts',
      );
    }

    // Validate credentials
    if (
      !user ||
      !(await this.passwordHasher.verifyPassword(password, user.password))
    ) {
      // Log failed login attempt
      await this.securityLogger.logLoginFailure(
        email,
        deviceInfo.ipAddress,
        deviceInfo.userAgent,
        'Invalid credentials',
      );

      // Increment failed login attempts if user exists
      if (user) {
        const result = await this.rateLimiterService.incrementLoginAttempts(
          user.id,
        );

        // Log account lockout if it occurred
        if (result.isLocked) {
          await this.securityLogger.logAccountLocked(
            user.id,
            user.email,
            deviceInfo.ipAddress,
            result.attempts,
          );
        }
      }

      // Return generic error message to prevent user enumeration
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check if user account is active
    if (!user.isActive) {
      await this.securityLogger.logLoginFailure(
        email,
        deviceInfo.ipAddress,
        deviceInfo.userAgent,
        'Account deactivated',
      );
      throw new UnauthorizedException('Account is deactivated');
    }

    // Create new session
    const session = await this.sessionManager.createSession(
      user.id,
      deviceInfo,
    );

    // Generate token pair
    const tokens = this.tokenManager.generateTokenPair(user, session.sessionId);

    // Update session with refresh token hash
    await this.sessionManager.updateSessionWithRefreshToken(
      session.sessionId,
      tokens.refreshToken,
    );

    // Update user's last login timestamp and reset login attempts
    await this.sessionManager.updateUserLastLogin(user.id);

    // Reset rate limiting on successful login
    await this.rateLimiterService.resetUserLoginAttempts(user.id);
    if (deviceInfo.ipAddress) {
      await this.rateLimiterService.resetLoginRateLimit(deviceInfo.ipAddress);
      await this.rateLimiterService.resetUserLoginRateLimit(email);
    }

    // Log successful login
    await this.securityLogger.logLoginSuccess(
      user.id,
      user.email,
      deviceInfo.ipAddress,
      deviceInfo.userAgent,
      session.sessionId,
    );

    // Return user without password
    const { password: _, ...userWithoutPassword } = user;

    return {
      user: userWithoutPassword as User,
      tokens,
    };
  }

  /**
   * Validate user credentials (used by guards)
   * @param email - User email
   * @param password - User password
   * @returns Promise<User | null> - User if valid, null otherwise
   */
  async validateUser(email: string, password: string): Promise<User | null> {
    const user = await this.userRepository.findOne({
      where: { email: email.toLowerCase(), isActive: true },
    });

    if (
      user &&
      (await this.passwordHasher.verifyPassword(password, user.password))
    ) {
      // Return user without password
      const { password: _, ...result } = user;
      return result as User;
    }

    return null;
  }

  /**
   * Logout user by revoking session
   * @param userId - User ID
   * @param sessionId - Session ID to revoke
   */
  async logout(userId: number, sessionId: string): Promise<void> {
    await this.sessionManager.revokeSession(sessionId);

    // Log logout event
    await this.securityLogger.logLogout(userId, sessionId);
  }

  /**
   * Refresh tokens using refresh token
   * @param refreshToken - Current refresh token
   * @returns Promise<{ user: User; tokens: TokenPair }> - User and new tokens
   * @throws UnauthorizedException if refresh token is invalid
   */
  async refreshTokens(
    refreshToken: string,
  ): Promise<{ user: User; tokens: TokenPair }> {
    try {
      // Validate refresh token
      const payload =
        await this.tokenManager.validateRefreshToken(refreshToken);

      // Validate session and refresh token
      const isValidSession = await this.sessionManager.validateRefreshToken(
        payload.sessionId,
        refreshToken,
      );
      if (!isValidSession) {
        await this.securityLogger.logInvalidToken(
          undefined,
          undefined,
          'refresh',
          'Invalid session or token',
        );
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Get user
      const user = await this.getUserById(payload.sub);
      if (!user || !user.isActive) {
        await this.securityLogger.logInvalidToken(
          undefined,
          undefined,
          'refresh',
          'User not found or inactive',
        );
        throw new UnauthorizedException('User not found or inactive');
      }

      // Generate new token pair
      const newTokens = this.tokenManager.generateTokenPair(
        user,
        payload.sessionId,
      );

      // Update session with new refresh token hash
      await this.sessionManager.updateSessionWithRefreshToken(
        payload.sessionId,
        newTokens.refreshToken,
      );

      // Log successful token refresh
      await this.securityLogger.logTokenRefresh(user.id, payload.sessionId);

      // Return user without password
      const { password: _, ...userWithoutPassword } = user;

      return {
        user: userWithoutPassword as User,
        tokens: newTokens,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }

      // Log invalid token attempt
      await this.securityLogger.logInvalidToken(
        undefined,
        undefined,
        'refresh',
        error.message,
      );
      throw new UnauthorizedException('Invalid refresh token');
    }
  }
}
