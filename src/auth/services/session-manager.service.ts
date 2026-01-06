import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, MoreThan } from 'typeorm';
import { Session } from '../../entities/session.entity';
import { User } from '../../entities/user.entity';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';

export interface DeviceInfo {
  ipAddress?: string;
  userAgent?: string;
  deviceType?: string;
}

@Injectable()
export class SessionManager {
  constructor(
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  /**
   * Create a new session for a user
   * @param userId - User ID
   * @param deviceInfo - Device and request information
   * @returns Promise<Session> - Created session
   */
  async createSession(userId: number, deviceInfo: DeviceInfo): Promise<Session> {
    // Generate unique session ID
    const sessionId = randomUUID();
    
    // Set expiration to 7 days from now (matching refresh token expiration)
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    // Create session entity
    const session = this.sessionRepository.create({
      userId,
      sessionId,
      refreshTokenHash: '', // Will be set when refresh token is generated
      ipAddress: deviceInfo.ipAddress,
      userAgent: deviceInfo.userAgent,
      deviceType: this.determineDeviceType(deviceInfo.userAgent),
      expiresAt,
      isRevoked: false,
      lastActivityAt: new Date(),
    });

    // Save and return the session
    return await this.sessionRepository.save(session);
  }

  /**
   * Update session activity timestamp
   * @param sessionId - Session ID to update
   */
  async updateSession(sessionId: string): Promise<void> {
    await this.sessionRepository.update(
      { sessionId, isRevoked: false },
      { lastActivityAt: new Date() }
    );
  }

  /**
   * Update session with refresh token hash
   * @param sessionId - Session ID to update
   * @param refreshToken - Refresh token to hash and store
   */
  async updateSessionWithRefreshToken(sessionId: string, refreshToken: string): Promise<void> {
    const refreshTokenHash = await bcrypt.hash(refreshToken, 12);
    await this.sessionRepository.update(
      { sessionId, isRevoked: false },
      { 
        refreshTokenHash,
        lastActivityAt: new Date()
      }
    );
  }

  /**
   * Revoke a specific session
   * @param sessionId - Session ID to revoke
   */
  async revokeSession(sessionId: string): Promise<void> {
    await this.sessionRepository.update(
      { sessionId },
      { 
        isRevoked: true,
        revokedAt: new Date()
      }
    );
  }

  /**
   * Revoke all sessions for a specific user
   * @param userId - User ID whose sessions to revoke
   */
  async revokeAllUserSessions(userId: number): Promise<void> {
    await this.sessionRepository.update(
      { userId, isRevoked: false },
      { 
        isRevoked: true,
        revokedAt: new Date()
      }
    );
  }

  /**
   * Clean up expired sessions from the database
   */
  async cleanupExpiredSessions(): Promise<void> {
    const now = new Date();
    
    // Mark expired sessions as revoked
    await this.sessionRepository.update(
      { 
        expiresAt: LessThan(now),
        isRevoked: false
      },
      { 
        isRevoked: true,
        revokedAt: now
      }
    );

    // Optionally delete very old revoked sessions (older than 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    await this.sessionRepository.delete({
      isRevoked: true,
      revokedAt: LessThan(thirtyDaysAgo)
    });
  }

  /**
   * Get count of active sessions for a user
   * @param userId - User ID
   * @returns Promise<number> - Number of active sessions
   */
  async getActiveSessionsCount(userId: number): Promise<number> {
    return await this.sessionRepository.count({
      where: {
        userId,
        isRevoked: false,
        expiresAt: MoreThan(new Date())
      }
    });
  }

  /**
   * Find session by session ID
   * @param sessionId - Session ID to find
   * @returns Promise<Session | null> - Found session or null
   */
  async findSessionById(sessionId: string): Promise<Session | null> {
    return await this.sessionRepository.findOne({
      where: { 
        sessionId,
        isRevoked: false
      },
      relations: ['user']
    });
  }

  /**
   * Validate refresh token against session
   * @param sessionId - Session ID
   * @param refreshToken - Refresh token to validate
   * @returns Promise<boolean> - True if token is valid
   */
  async validateRefreshToken(sessionId: string, refreshToken: string): Promise<boolean> {
    const session = await this.sessionRepository.findOne({
      where: { 
        sessionId,
        isRevoked: false
      }
    });

    if (!session || !session.refreshTokenHash) {
      return false;
    }

    // Check if session is expired
    if (session.expiresAt < new Date()) {
      // Mark as revoked if expired
      await this.revokeSession(sessionId);
      return false;
    }

    // Verify refresh token hash
    return await bcrypt.compare(refreshToken, session.refreshTokenHash);
  }

  /**
   * Get all active sessions for a user
   * @param userId - User ID
   * @returns Promise<Session[]> - Array of active sessions
   */
  async getUserActiveSessions(userId: number): Promise<Session[]> {
    return await this.sessionRepository.find({
      where: {
        userId,
        isRevoked: false,
        expiresAt: MoreThan(new Date())
      },
      order: {
        lastActivityAt: 'DESC'
      }
    });
  }

  /**
   * Determine device type from user agent string
   * @param userAgent - User agent string
   * @returns string - Device type classification
   */
  private determineDeviceType(userAgent?: string): string {
    if (!userAgent) {
      return 'unknown';
    }

    const ua = userAgent.toLowerCase();

    if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone')) {
      return 'mobile';
    } else if (ua.includes('tablet') || ua.includes('ipad')) {
      return 'tablet';
    } else if (ua.includes('electron')) {
      return 'desktop-app';
    } else {
      return 'desktop';
    }
  }

  /**
   * Update user's last login timestamp
   * @param userId - User ID
   */
  async updateUserLastLogin(userId: number): Promise<void> {
    await this.userRepository.update(
      { id: userId },
      { 
        lastLoginAt: new Date(),
        loginAttempts: 0, // Reset login attempts on successful login
        lockedUntil: undefined // Clear any account lock
      }
    );
  }

  /**
   * Increment user's failed login attempts
   * @param userId - User ID
   * @returns Promise<number> - New login attempts count
   */
  async incrementLoginAttempts(userId: number): Promise<number> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new Error('User not found');
    }

    const newAttempts = user.loginAttempts + 1;
    let updateData: any = { loginAttempts: newAttempts };

    // Lock account after 5 failed attempts for 30 minutes
    if (newAttempts >= 5) {
      const lockUntil = new Date();
      lockUntil.setMinutes(lockUntil.getMinutes() + 30);
      updateData.lockedUntil = lockUntil;
    }

    await this.userRepository.update({ id: userId }, updateData);
    return newAttempts;
  }

  /**
   * Check if user account is locked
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
}