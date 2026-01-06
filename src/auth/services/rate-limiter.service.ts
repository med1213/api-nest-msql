import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { User } from '../../entities/user.entity';

interface RateLimitAttempt {
  key: string;
  attempts: number;
  windowStart: Date;
  lockedUntil?: Date;
}

@Injectable()
export class RateLimiterService {
  private readonly attempts = new Map<string, RateLimitAttempt>();
  
  // Rate limiting configuration
  private readonly LOGIN_ATTEMPTS_PER_IP = 5;
  private readonly LOGIN_ATTEMPTS_PER_USER = 5;
  private readonly WINDOW_SIZE_MINUTES = 15;
  private readonly LOCKOUT_DURATION_MINUTES = 30;
  private readonly REFRESH_ATTEMPTS_PER_IP = 10;
  private readonly REFRESH_WINDOW_MINUTES = 1;

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {
    // Clean up old attempts every 5 minutes
    setInterval(() => this.cleanupOldAttempts(), 5 * 60 * 1000);
  }

  /**
   * Check if IP is rate limited for login attempts
   * @param ipAddress - Client IP address
   * @returns Promise<{ isLimited: boolean; retryAfter?: number }> - Rate limit status
   */
  async checkLoginRateLimit(ipAddress: string): Promise<{ isLimited: boolean; retryAfter?: number }> {
    const key = `login_ip_${ipAddress}`;
    return this.checkRateLimit(key, this.LOGIN_ATTEMPTS_PER_IP, this.WINDOW_SIZE_MINUTES);
  }

  /**
   * Check if user is rate limited for login attempts
   * @param email - User email
   * @returns Promise<{ isLimited: boolean; retryAfter?: number }> - Rate limit status
   */
  async checkUserLoginRateLimit(email: string): Promise<{ isLimited: boolean; retryAfter?: number }> {
    const key = `login_user_${email.toLowerCase()}`;
    return this.checkRateLimit(key, this.LOGIN_ATTEMPTS_PER_USER, this.WINDOW_SIZE_MINUTES);
  }

  /**
   * Check if IP is rate limited for refresh token attempts
   * @param ipAddress - Client IP address
   * @returns Promise<{ isLimited: boolean; retryAfter?: number }> - Rate limit status
   */
  async checkRefreshRateLimit(ipAddress: string): Promise<{ isLimited: boolean; retryAfter?: number }> {
    const key = `refresh_ip_${ipAddress}`;
    return this.checkRateLimit(key, this.REFRESH_ATTEMPTS_PER_IP, this.REFRESH_WINDOW_MINUTES);
  }

  /**
   * Record a failed login attempt for IP
   * @param ipAddress - Client IP address
   */
  async recordLoginAttempt(ipAddress: string): Promise<void> {
    const key = `login_ip_${ipAddress}`;
    this.recordAttempt(key, this.WINDOW_SIZE_MINUTES);
  }

  /**
   * Record a failed login attempt for user
   * @param email - User email
   */
  async recordUserLoginAttempt(email: string): Promise<void> {
    const key = `login_user_${email.toLowerCase()}`;
    this.recordAttempt(key, this.WINDOW_SIZE_MINUTES);
  }

  /**
   * Record a refresh token attempt for IP
   * @param ipAddress - Client IP address
   */
  async recordRefreshAttempt(ipAddress: string): Promise<void> {
    const key = `refresh_ip_${ipAddress}`;
    this.recordAttempt(key, this.REFRESH_WINDOW_MINUTES);
  }

  /**
   * Reset rate limit for successful login (IP)
   * @param ipAddress - Client IP address
   */
  async resetLoginRateLimit(ipAddress: string): Promise<void> {
    const key = `login_ip_${ipAddress}`;
    this.attempts.delete(key);
  }

  /**
   * Reset rate limit for successful login (user)
   * @param email - User email
   */
  async resetUserLoginRateLimit(email: string): Promise<void> {
    const key = `login_user_${email.toLowerCase()}`;
    this.attempts.delete(key);
  }

  /**
   * Check if account is locked due to failed attempts
   * @param userId - User ID
   * @returns Promise<boolean> - True if account is locked
   */
  async isAccountLocked(userId: number): Promise<boolean> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user || !user.lockedUntil) {
      return false;
    }

    // Check if lock period has expired
    if (user.lockedUntil < new Date()) {
      // Clear the lock
      await this.userRepository.update(
        { id: userId },
        { lockedUntil: undefined, loginAttempts: 0 }
      );
      return false;
    }

    return true;
  }

  /**
   * Increment failed login attempts and potentially lock account
   * @param userId - User ID
   * @returns Promise<{ attempts: number; isLocked: boolean; lockedUntil?: Date }> - Updated attempt info
   */
  async incrementLoginAttempts(userId: number): Promise<{ attempts: number; isLocked: boolean; lockedUntil?: Date }> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new Error('User not found');
    }

    const newAttempts = user.loginAttempts + 1;
    let updateData: any = { loginAttempts: newAttempts };
    let lockedUntil: Date | undefined;

    // Lock account after 5 failed attempts for 30 minutes
    if (newAttempts >= this.LOGIN_ATTEMPTS_PER_USER) {
      lockedUntil = new Date();
      lockedUntil.setMinutes(lockedUntil.getMinutes() + this.LOCKOUT_DURATION_MINUTES);
      updateData.lockedUntil = lockedUntil;
    }

    await this.userRepository.update({ id: userId }, updateData);
    
    return {
      attempts: newAttempts,
      isLocked: newAttempts >= this.LOGIN_ATTEMPTS_PER_USER,
      lockedUntil
    };
  }

  /**
   * Reset user login attempts on successful login
   * @param userId - User ID
   */
  async resetUserLoginAttempts(userId: number): Promise<void> {
    await this.userRepository.update(
      { id: userId },
      { 
        loginAttempts: 0,
        lockedUntil: undefined
      }
    );
  }

  /**
   * Generic rate limit checker
   * @param key - Unique key for the rate limit
   * @param maxAttempts - Maximum attempts allowed
   * @param windowMinutes - Time window in minutes
   * @returns Rate limit status
   */
  private checkRateLimit(key: string, maxAttempts: number, windowMinutes: number): { isLimited: boolean; retryAfter?: number } {
    const attempt = this.attempts.get(key);
    const now = new Date();

    if (!attempt) {
      return { isLimited: false };
    }

    // Check if we're in a lockout period
    if (attempt.lockedUntil && attempt.lockedUntil > now) {
      const retryAfter = Math.ceil((attempt.lockedUntil.getTime() - now.getTime()) / 1000);
      return { isLimited: true, retryAfter };
    }

    // Check if window has expired
    const windowStart = new Date(attempt.windowStart);
    const windowEnd = new Date(windowStart.getTime() + (windowMinutes * 60 * 1000));
    
    if (now > windowEnd) {
      // Window expired, reset
      this.attempts.delete(key);
      return { isLimited: false };
    }

    // Check if attempts exceed limit
    if (attempt.attempts >= maxAttempts) {
      // Set lockout period
      const lockedUntil = new Date(now.getTime() + (this.LOCKOUT_DURATION_MINUTES * 60 * 1000));
      attempt.lockedUntil = lockedUntil;
      
      const retryAfter = Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000);
      return { isLimited: true, retryAfter };
    }

    return { isLimited: false };
  }

  /**
   * Record an attempt for rate limiting
   * @param key - Unique key for the rate limit
   * @param windowMinutes - Time window in minutes
   */
  private recordAttempt(key: string, windowMinutes: number): void {
    const now = new Date();
    const attempt = this.attempts.get(key);

    if (!attempt) {
      // First attempt in window
      this.attempts.set(key, {
        key,
        attempts: 1,
        windowStart: now
      });
      return;
    }

    // Check if window has expired
    const windowStart = new Date(attempt.windowStart);
    const windowEnd = new Date(windowStart.getTime() + (windowMinutes * 60 * 1000));
    
    if (now > windowEnd) {
      // Window expired, start new window
      this.attempts.set(key, {
        key,
        attempts: 1,
        windowStart: now
      });
    } else {
      // Increment attempts in current window
      attempt.attempts++;
    }
  }

  /**
   * Clean up old attempts from memory
   */
  private cleanupOldAttempts(): void {
    const now = new Date();
    const maxAge = Math.max(this.WINDOW_SIZE_MINUTES, this.REFRESH_WINDOW_MINUTES, this.LOCKOUT_DURATION_MINUTES);
    const cutoff = new Date(now.getTime() - (maxAge * 60 * 1000));

    for (const [key, attempt] of this.attempts.entries()) {
      // Remove if window start is too old and no active lockout
      if (attempt.windowStart < cutoff && (!attempt.lockedUntil || attempt.lockedUntil < now)) {
        this.attempts.delete(key);
      }
    }
  }

  /**
   * Get rate limit status for debugging/monitoring
   * @param key - Rate limit key
   * @returns Current rate limit status
   */
  getRateLimitStatus(key: string): RateLimitAttempt | null {
    return this.attempts.get(key) || null;
  }

  /**
   * Clear all rate limits (for testing/admin purposes)
   */
  clearAllRateLimits(): void {
    this.attempts.clear();
  }
}