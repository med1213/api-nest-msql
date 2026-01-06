import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

@Injectable()
export class PasswordHasher {
  private readonly saltRounds = 12;

  /**
   * Hash a password using bcrypt with 12 rounds
   * @param password - Plain text password to hash
   * @returns Promise<string> - Bcrypt hashed password
   */
  async hashPassword(password: string): Promise<string> {
    try {
      return await bcrypt.hash(password, this.saltRounds);
    } catch (error) {
      throw new Error('Password hashing failed');
    }
  }

  /**
   * Verify a password against a hash using constant-time comparison
   * @param password - Plain text password to verify
   * @param hash - Bcrypt hash to compare against
   * @returns Promise<boolean> - True if password matches hash
   */
  async verifyPassword(password: string, hash: string): Promise<boolean> {
    try {
      // bcrypt.compare uses constant-time comparison internally
      return await bcrypt.compare(password, hash);
    } catch (error) {
      // Return false on any error to prevent timing attacks
      return false;
    }
  }

  /**
   * Validate password strength according to requirements
   * @param password - Password to validate
   * @returns object with isValid boolean and error messages array
   */
  validatePasswordStrength(password: string): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Minimum 8 characters
    if (password.length < 8) {
      errors.push('Password must be at least 8 characters long');
    }

    // At least one uppercase letter
    if (!/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }

    // At least one lowercase letter
    if (!/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }

    // At least one number
    if (!/\d/.test(password)) {
      errors.push('Password must contain at least one number');
    }

    // At least one special character
    if (!/[@$!%*?&]/.test(password)) {
      errors.push('Password must contain at least one special character (@$!%*?&)');
    }

    // Check against common passwords (basic implementation)
    const commonPasswords = [
      'password', '123456', '123456789', 'qwerty', 'abc123', 
      'password123', 'admin', 'letmein', 'welcome', 'monkey'
    ];
    
    if (commonPasswords.includes(password.toLowerCase())) {
      errors.push('Password is too common, please choose a different password');
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }
}