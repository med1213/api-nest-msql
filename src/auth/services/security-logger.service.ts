import { Injectable, Logger } from '@nestjs/common';

export interface SecurityEvent {
  type: 'login_success' | 'login_failure' | 'logout' | 'token_refresh' | 'rate_limit_exceeded' | 'account_locked' | 'invalid_token' | 'registration' | 'password_change';
  userId?: number;
  email?: string;
  ipAddress?: string;
  userAgent?: string;
  sessionId?: string;
  details?: Record<string, any>;
  timestamp?: Date;
}

export interface SecurityLogEntry {
  eventId: string;
  type: string;
  userId?: number;
  email?: string; // Hashed for privacy
  ipAddress?: string; // Masked for privacy
  userAgent?: string; // Sanitized
  sessionId?: string;
  details: Record<string, any>;
  timestamp: Date;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

@Injectable()
export class SecurityLoggerService {
  private readonly logger = new Logger('SecurityLogger');
  
  // In-memory storage for recent security events (for monitoring/alerting)
  private readonly recentEvents: SecurityLogEntry[] = [];
  private readonly MAX_RECENT_EVENTS = 1000;

  /**
   * Log a security event
   * @param event - Security event to log
   */
  async logSecurityEvent(event: SecurityEvent): Promise<void> {
    const logEntry = this.createLogEntry(event);
    
    // Log to application logger
    this.logToConsole(logEntry);
    
    // Store in memory for recent events monitoring
    this.storeRecentEvent(logEntry);
    
    // In a production environment, you might also:
    // - Send to external logging service (e.g., ELK stack, Splunk)
    // - Store in database for audit trail
    // - Send alerts for critical events
    // - Integrate with SIEM systems
  }

  /**
   * Log successful login
   * @param userId - User ID
   * @param email - User email
   * @param ipAddress - Client IP
   * @param userAgent - User agent
   * @param sessionId - Session ID
   */
  async logLoginSuccess(userId: number, email: string, ipAddress?: string, userAgent?: string, sessionId?: string): Promise<void> {
    await this.logSecurityEvent({
      type: 'login_success',
      userId,
      email,
      ipAddress,
      userAgent,
      sessionId,
      details: {
        message: 'User successfully logged in'
      }
    });
  }

  /**
   * Log failed login attempt
   * @param email - Attempted email
   * @param ipAddress - Client IP
   * @param userAgent - User agent
   * @param reason - Failure reason
   */
  async logLoginFailure(email?: string, ipAddress?: string, userAgent?: string, reason?: string): Promise<void> {
    await this.logSecurityEvent({
      type: 'login_failure',
      email,
      ipAddress,
      userAgent,
      details: {
        message: 'Failed login attempt',
        reason: reason || 'Invalid credentials'
      }
    });
  }

  /**
   * Log user logout
   * @param userId - User ID
   * @param sessionId - Session ID
   * @param ipAddress - Client IP
   */
  async logLogout(userId: number, sessionId?: string, ipAddress?: string): Promise<void> {
    await this.logSecurityEvent({
      type: 'logout',
      userId,
      sessionId,
      ipAddress,
      details: {
        message: 'User logged out'
      }
    });
  }

  /**
   * Log token refresh
   * @param userId - User ID
   * @param sessionId - Session ID
   * @param ipAddress - Client IP
   */
  async logTokenRefresh(userId: number, sessionId?: string, ipAddress?: string): Promise<void> {
    await this.logSecurityEvent({
      type: 'token_refresh',
      userId,
      sessionId,
      ipAddress,
      details: {
        message: 'Token refreshed successfully'
      }
    });
  }

  /**
   * Log rate limit exceeded
   * @param ipAddress - Client IP
   * @param endpoint - Affected endpoint
   * @param email - User email if available
   */
  async logRateLimitExceeded(ipAddress?: string, endpoint?: string, email?: string): Promise<void> {
    await this.logSecurityEvent({
      type: 'rate_limit_exceeded',
      email,
      ipAddress,
      details: {
        message: 'Rate limit exceeded',
        endpoint: endpoint || 'unknown'
      }
    });
  }

  /**
   * Log account lockout
   * @param userId - User ID
   * @param email - User email
   * @param ipAddress - Client IP
   * @param attempts - Number of failed attempts
   */
  async logAccountLocked(userId: number, email: string, ipAddress?: string, attempts?: number): Promise<void> {
    await this.logSecurityEvent({
      type: 'account_locked',
      userId,
      email,
      ipAddress,
      details: {
        message: 'Account locked due to multiple failed login attempts',
        failedAttempts: attempts || 'unknown'
      }
    });
  }

  /**
   * Log invalid token usage
   * @param ipAddress - Client IP
   * @param userAgent - User agent
   * @param tokenType - Type of token (access/refresh)
   * @param reason - Reason for invalidity
   */
  async logInvalidToken(ipAddress?: string, userAgent?: string, tokenType?: string, reason?: string): Promise<void> {
    await this.logSecurityEvent({
      type: 'invalid_token',
      ipAddress,
      userAgent,
      details: {
        message: 'Invalid token used',
        tokenType: tokenType || 'unknown',
        reason: reason || 'Token validation failed'
      }
    });
  }

  /**
   * Log user registration
   * @param userId - New user ID
   * @param email - User email
   * @param ipAddress - Client IP
   */
  async logRegistration(userId: number, email: string, ipAddress?: string): Promise<void> {
    await this.logSecurityEvent({
      type: 'registration',
      userId,
      email,
      ipAddress,
      details: {
        message: 'New user registered'
      }
    });
  }

  /**
   * Get recent security events for monitoring
   * @param limit - Maximum number of events to return
   * @param type - Filter by event type
   * @returns Recent security events
   */
  getRecentEvents(limit: number = 100, type?: string): SecurityLogEntry[] {
    let events = this.recentEvents;
    
    if (type) {
      events = events.filter(event => event.type === type);
    }
    
    return events
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  /**
   * Get security event statistics
   * @param hours - Number of hours to look back
   * @returns Event statistics
   */
  getEventStatistics(hours: number = 24): Record<string, number> {
    const cutoff = new Date(Date.now() - (hours * 60 * 60 * 1000));
    const recentEvents = this.recentEvents.filter(event => event.timestamp > cutoff);
    
    const stats: Record<string, number> = {};
    
    for (const event of recentEvents) {
      stats[event.type] = (stats[event.type] || 0) + 1;
    }
    
    return stats;
  }

  /**
   * Create a structured log entry from a security event
   * @param event - Security event
   * @returns Structured log entry
   */
  private createLogEntry(event: SecurityEvent): SecurityLogEntry {
    const eventId = this.generateEventId();
    const timestamp = event.timestamp || new Date();
    
    return {
      eventId,
      type: event.type,
      userId: event.userId,
      email: event.email ? this.hashEmail(event.email) : undefined,
      ipAddress: event.ipAddress ? this.maskIpAddress(event.ipAddress) : undefined,
      userAgent: event.userAgent ? this.sanitizeUserAgent(event.userAgent) : undefined,
      sessionId: event.sessionId,
      details: this.sanitizeDetails(event.details || {}),
      timestamp,
      severity: this.determineSeverity(event.type)
    };
  }

  /**
   * Log entry to console with appropriate level
   * @param logEntry - Log entry to output
   */
  private logToConsole(logEntry: SecurityLogEntry): void {
    const logMessage = {
      eventId: logEntry.eventId,
      type: logEntry.type,
      userId: logEntry.userId,
      email: logEntry.email,
      ipAddress: logEntry.ipAddress,
      sessionId: logEntry.sessionId,
      details: logEntry.details,
      timestamp: logEntry.timestamp.toISOString(),
      severity: logEntry.severity
    };

    switch (logEntry.severity) {
      case 'critical':
        this.logger.error(`SECURITY CRITICAL: ${JSON.stringify(logMessage)}`);
        break;
      case 'high':
        this.logger.warn(`SECURITY HIGH: ${JSON.stringify(logMessage)}`);
        break;
      case 'medium':
        this.logger.warn(`SECURITY MEDIUM: ${JSON.stringify(logMessage)}`);
        break;
      case 'low':
        this.logger.log(`SECURITY LOW: ${JSON.stringify(logMessage)}`);
        break;
    }
  }

  /**
   * Store event in recent events memory
   * @param logEntry - Log entry to store
   */
  private storeRecentEvent(logEntry: SecurityLogEntry): void {
    this.recentEvents.push(logEntry);
    
    // Keep only the most recent events
    if (this.recentEvents.length > this.MAX_RECENT_EVENTS) {
      this.recentEvents.shift();
    }
  }

  /**
   * Generate unique event ID
   * @returns Unique event ID
   */
  private generateEventId(): string {
    return `sec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Hash email for privacy while maintaining some traceability
   * @param email - Email to hash
   * @returns Hashed email
   */
  private hashEmail(email: string): string {
    // Simple hash for demonstration - in production, use a proper hashing function
    const [localPart, domain] = email.split('@');
    const hashedLocal = localPart.length > 2 
      ? localPart.substring(0, 2) + '***' 
      : '***';
    return `${hashedLocal}@${domain}`;
  }

  /**
   * Mask IP address for privacy
   * @param ipAddress - IP address to mask
   * @returns Masked IP address
   */
  private maskIpAddress(ipAddress: string): string {
    if (ipAddress.includes(':')) {
      // IPv6 - mask last 4 groups
      const parts = ipAddress.split(':');
      return parts.slice(0, 4).join(':') + ':****:****:****:****';
    } else {
      // IPv4 - mask last octet
      const parts = ipAddress.split('.');
      return parts.slice(0, 3).join('.') + '.***';
    }
  }

  /**
   * Sanitize user agent string
   * @param userAgent - User agent to sanitize
   * @returns Sanitized user agent
   */
  private sanitizeUserAgent(userAgent: string): string {
    // Remove potentially sensitive information and limit length
    return userAgent
      .replace(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g, '[IP]') // Remove IP addresses
      .replace(/[^\w\s\-\.\(\)\/]/g, '') // Remove special characters
      .substring(0, 200); // Limit length
  }

  /**
   * Sanitize details object to remove sensitive information
   * @param details - Details object to sanitize
   * @returns Sanitized details
   */
  private sanitizeDetails(details: Record<string, any>): Record<string, any> {
    const sanitized: Record<string, any> = {};
    
    for (const [key, value] of Object.entries(details)) {
      // Skip sensitive fields
      if (['password', 'token', 'secret', 'key'].some(sensitive => 
        key.toLowerCase().includes(sensitive))) {
        sanitized[key] = '[REDACTED]';
      } else if (typeof value === 'string' && value.length > 500) {
        // Truncate long strings
        sanitized[key] = value.substring(0, 500) + '...';
      } else {
        sanitized[key] = value;
      }
    }
    
    return sanitized;
  }

  /**
   * Determine severity level for event type
   * @param eventType - Type of security event
   * @returns Severity level
   */
  private determineSeverity(eventType: string): 'low' | 'medium' | 'high' | 'critical' {
    switch (eventType) {
      case 'login_success':
      case 'logout':
      case 'token_refresh':
      case 'registration':
        return 'low';
      
      case 'login_failure':
      case 'invalid_token':
        return 'medium';
      
      case 'rate_limit_exceeded':
      case 'account_locked':
        return 'high';
      
      default:
        return 'medium';
    }
  }
}