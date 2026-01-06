# Authentication System Design

## Overview

This design document outlines a comprehensive authentication system for the existing NestJS API. The system implements JWT-based authentication with HTTP-only cookies, refresh token rotation, and secure session management. The design integrates seamlessly with the existing TypeORM setup and follows NestJS best practices for modularity and security.

## Architecture

The authentication system follows a layered architecture with clear separation of concerns:

```mermaid
graph TB
    A[Client] --> B[Auth Controller]
    B --> C[Auth Service]
    C --> D[Token Manager]
    C --> E[Password Hasher]
    C --> F[Session Manager]

    G[Auth Guard] --> D
    G --> H[Cookie Handler]

    D --> I[JWT Service]
    F --> J[Session Repository]
    C --> K[User Repository]

    J --> L[(Database)]
    K --> L
```

### Core Components

1. **Auth Module**: Central module that orchestrates all authentication functionality
2. **Auth Controller**: Handles HTTP requests for login, logout, register, and refresh
3. **Auth Service**: Business logic for authentication operations
4. **Token Manager**: JWT token generation, validation, and refresh logic
5. **Auth Guard**: Route protection middleware
6. **Cookie Handler**: Secure cookie management
7. **Session Manager**: User session lifecycle management
8. **Password Hasher**: Secure password hashing and verification

## Components and Interfaces

### Auth Module Structure

```typescript
@Module({
  imports: [
    TypeOrmModule.forFeature([User, Session]),
    JwtModule.registerAsync({
      useFactory: (configService: ConfigService) => ({
        secret: configService.get('JWT_SECRET'),
        signOptions: { expiresIn: '15m' },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    TokenManager,
    PasswordHasher,
    SessionManager,
    CookieHandler,
    JwtAuthGuard,
  ],
  exports: [AuthService, JwtAuthGuard],
})
export class AuthModule {}
```

### Auth Controller Interface

```typescript
@Controller('auth')
export class AuthController {
  @Post('register')
  async register(@Body() registerDto: RegisterDto, @Res() response: Response): Promise<AuthResponse>

  @Post('login')
  async login(@Body() loginDto: LoginDto, @Res() response: Response): Promise<AuthResponse>

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  async logout(@Req() request: Request, @Res() response: Response): Promise<void>

  @Post('refresh')
  async refresh(@Req() request: Request, @Res() response: Response): Promise<AuthResponse>

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getProfile(@Req() request: Request): Promise<UserProfile>
}
```

### Auth Service Interface

```typescript
@Injectable()
export class AuthService {
  async register(registerDto: RegisterDto): Promise<User>;
  async login(loginDto: LoginDto): Promise<{ user: User; tokens: TokenPair }>;
  async logout(userId: number, sessionId: string): Promise<void>;
  async refreshTokens(
    refreshToken: string,
  ): Promise<{ user: User; tokens: TokenPair }>;
  async validateUser(email: string, password: string): Promise<User | null>;
  async getUserById(id: number): Promise<User | null>;
}
```

### Token Manager Interface

```typescript
@Injectable()
export class TokenManager {
  generateTokenPair(user: User, sessionId: string): TokenPair;
  validateAccessToken(token: string): Promise<JwtPayload>;
  validateRefreshToken(token: string): Promise<JwtPayload>;
  extractTokenFromCookie(
    cookies: string,
    tokenType: 'access' | 'refresh',
  ): string | null;
}

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

interface JwtPayload {
  sub: number; // user ID
  email: string;
  sessionId: string;
  type: 'access' | 'refresh';
  iat: number;
  exp: number;
}
```

### Cookie Handler Interface

```typescript
@Injectable()
export class CookieHandler {
  setAuthCookies(response: Response, tokens: TokenPair): void;
  clearAuthCookies(response: Response): void;
  getCookieOptions(tokenType: 'access' | 'refresh'): CookieOptions;
}
```

### Session Manager Interface

```typescript
@Injectable()
export class SessionManager {
  createSession(userId: number, deviceInfo: DeviceInfo): Promise<Session>;
  updateSession(sessionId: string): Promise<void>;
  revokeSession(sessionId: string): Promise<void>;
  revokeAllUserSessions(userId: number): Promise<void>;
  cleanupExpiredSessions(): Promise<void>;
  getActiveSessionsCount(userId: number): Promise<number>;
}
```

## Data Models

### Extended User Entity

```typescript
@Entity('users')
export class User extends BaseEntity {
  @Column({ length: 100 })
  @Expose()
  name: string;

  @Column({ unique: true })
  @Expose()
  email: string;

  @Column({ nullable: true })
  @Expose()
  age: number;

  // New authentication fields
  @Column()
  password: string; // bcrypt hashed

  @Column({ default: true })
  @Expose()
  isActive: boolean;

  @Column({ nullable: true })
  lastLoginAt: Date;

  @Column({ default: 0 })
  loginAttempts: number;

  @Column({ nullable: true })
  lockedUntil: Date;

  // Relationships
  @OneToMany(() => Session, (session) => session.user)
  sessions: Session[];
}
```

### Session Entity

```typescript
@Entity('sessions')
export class Session extends BaseEntity {
  @Column()
  userId: number;

  @Column({ unique: true })
  sessionId: string; // UUID

  @Column()
  refreshTokenHash: string; // bcrypt hashed refresh token

  @Column({ nullable: true })
  ipAddress: string;

  @Column({ nullable: true })
  userAgent: string;

  @Column({ nullable: true })
  deviceType: string;

  @Column()
  expiresAt: Date;

  @Column({ default: false })
  isRevoked: boolean;

  @Column({ nullable: true })
  revokedAt: Date;

  @Column()
  lastActivityAt: Date;

  // Relationships
  @ManyToOne(() => User, (user) => user.sessions)
  @JoinColumn({ name: 'userId' })
  user: User;
}
```

### DTOs

```typescript
export class RegisterDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @MinLength(8)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
  password: string;

  @IsString()
  @IsNotEmpty()
  @Length(2, 100)
  name: string;

  @IsOptional()
  @IsInt()
  @Min(13)
  @Max(120)
  age?: number;
}

export class LoginDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  password: string;
}

export class AuthResponse {
  user: UserProfile;
  message: string;
}

export class UserProfile {
  id: number;
  email: string;
  name: string;
  age?: number;
  isActive: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
```

## Security Configuration

### JWT Configuration

```typescript
// Access Token: 15 minutes
// Refresh Token: 7 days
// Algorithm: HS256
// Secret: Environment variable JWT_SECRET (minimum 32 characters)
// Refresh Secret: Environment variable JWT_REFRESH_SECRET
```

### Cookie Configuration

```typescript
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/',
  domain: process.env.COOKIE_DOMAIN,
};

// Access Token Cookie: 'access_token', expires in 15 minutes
// Refresh Token Cookie: 'refresh_token', expires in 7 days
```

### Password Security

```typescript
// bcrypt rounds: 12
// Password requirements:
// - Minimum 8 characters
// - At least one uppercase letter
// - At least one lowercase letter
// - At least one number
// - At least one special character
```

### Rate Limiting

```typescript
// Login attempts: 5 per 15 minutes per IP
// Account lockout: 5 failed attempts locks account for 30 minutes
// Token refresh: 10 per minute per IP
```

## Correctness Properties

_A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees._

### Property 1: User Registration Validation

_For any_ registration request, if the input data is valid (proper email format, strong password, valid name), then a new user should be created in the database with a bcrypt-hashed password and the response should indicate success.
**Validates: Requirements 1.1, 1.4, 1.5**

### Property 2: Registration Input Validation

_For any_ registration request with invalid data (malformed email, weak password, missing fields), the system should return a 400 status with specific validation error messages and no user should be created.
**Validates: Requirements 1.3, 9.3, 9.4**

### Property 3: Password Security Round Trip

_For any_ valid password, after hashing with bcrypt (minimum 12 rounds) and then verifying against the hash, the verification should succeed, and the stored hash should never equal the original password.
**Validates: Requirements 1.4, 2.5, 9.1**

### Property 4: Authentication Success Flow

_For any_ existing user with correct credentials, login should create a session record with device/IP information, generate JWT tokens with proper expiration times (15min access, 7day refresh), set secure HTTP-only cookies, and return user profile information.
**Validates: Requirements 2.1, 2.3, 2.4, 3.1, 3.2, 3.3, 8.1**

### Property 5: Authentication Failure Security

_For any_ login attempt with invalid credentials (wrong password or non-existent email), the system should return a 401 status with a generic error message that doesn't reveal whether the email exists, and no session or tokens should be created.
**Validates: Requirements 2.2, 10.1**

### Property 6: Cookie Security Configuration

_For any_ authentication cookie set by the system, it should have the httpOnly flag (preventing JavaScript access), appropriate secure flag based on environment, SameSite=Strict for CSRF protection, and expiration times matching the corresponding token lifespans.
**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**

### Property 7: Token Validation and Route Protection

_For any_ protected route access, if a valid access token is present in cookies, the request should proceed with user context attached; if no valid token is present, the system should return 401; if the access token is expired but refresh token is valid, automatic token refresh should occur.
**Validates: Requirements 3.4, 7.1, 7.2, 7.3, 7.4**

### Property 8: Token Refresh Security

_For any_ valid refresh token, the refresh operation should generate new access and refresh tokens, update both cookies, update the session record, and invalidate the old refresh token (token rotation).
**Validates: Requirements 5.1, 5.3, 5.4, 5.5**

### Property 9: Refresh Token Failure Handling

_For any_ invalid or expired refresh token, the refresh operation should return 401 status, clear all authentication cookies, and not generate new tokens.
**Validates: Requirements 5.2**

### Property 10: Logout Session Cleanup

_For any_ authenticated user logout request, the system should invalidate the current session, clear all authentication cookies, mark the session as terminated, and return success status.
**Validates: Requirements 6.1, 6.2, 6.3, 6.5**

### Property 11: Session Lifecycle Management

_For any_ user session, token refresh operations should update the last activity timestamp, logout should mark sessions as terminated, and expired sessions should be automatically cleaned up by the system.
**Validates: Requirements 8.2, 8.3, 8.4**

### Property 12: Bulk Session Management

_For any_ user with multiple active sessions, the system should support revoking all sessions for that user simultaneously.
**Validates: Requirements 8.5**

### Property 13: Rate Limiting Protection

_For any_ IP address or user account, after exceeding the configured rate limits (5 login attempts per 15 minutes), subsequent requests should return 429 status with retry information until the rate limit window resets.
**Validates: Requirements 10.2, 10.4**

### Property 14: Security Incident Logging

_For any_ security violation (failed login attempts, invalid tokens, rate limit exceeded), the system should log the incident with relevant details (IP, user agent, timestamp) without exposing sensitive information in error responses.
**Validates: Requirements 10.3, 10.5**

## Error Handling

### Authentication Errors

- **Invalid Credentials**: Return 401 with generic message "Invalid credentials"
- **Account Locked**: Return 423 with "Account temporarily locked due to multiple failed attempts"
- **Rate Limited**: Return 429 with "Too many requests, please try again later"
- **Validation Errors**: Return 400 with specific field validation messages

### Token Errors

- **Expired Token**: Return 401 with "Token expired"
- **Invalid Token**: Return 401 with "Invalid token"
- **Missing Token**: Return 401 with "Authentication required"
- **Token Refresh Failed**: Return 401 and clear cookies

### Session Errors

- **Session Not Found**: Handle gracefully, treat as logged out
- **Session Expired**: Return 401 and clear cookies
- **Concurrent Session Limit**: Return 409 with "Maximum sessions exceeded"

### System Errors

- **Database Connection**: Return 503 with "Service temporarily unavailable"
- **JWT Secret Missing**: Fail application startup with clear error message
- **Password Hashing Error**: Return 500 with "Internal server error" (log details)

## Testing Strategy

### Dual Testing Approach

The authentication system requires both unit tests and property-based tests for comprehensive coverage:

**Unit Tests** focus on:

- Specific examples of successful authentication flows
- Edge cases like account lockout scenarios
- Integration points between auth components
- Error conditions and exception handling
- Specific security configurations

**Property-Based Tests** focus on:

- Universal properties that hold across all inputs
- Token generation and validation across random user data
- Password hashing and verification with random passwords
- Cookie security properties across different environments
- Session management across various user scenarios

### Property-Based Testing Configuration

- **Framework**: Use `@fast-check/jest` for TypeScript property-based testing
- **Iterations**: Minimum 100 iterations per property test
- **Test Tagging**: Each property test must reference its design document property
- **Tag Format**: `// Feature: authentication-system, Property {number}: {property_text}`

### Testing Libraries and Setup

```typescript
// Required dependencies for testing
"@fast-check/jest": "^2.0.0"
"@nestjs/testing": "^11.0.1"
"bcrypt": "^5.1.0"
"@types/bcrypt": "^5.0.0"
"jsonwebtoken": "^9.0.0"
"@types/jsonwebtoken": "^9.0.0"
"cookie-parser": "^1.4.6"
"@types/cookie-parser": "^1.4.6"
```

### Security Testing Requirements

- Test password hashing with various input lengths and character sets
- Verify token expiration handling across different time scenarios
- Test cookie security flags in different environment configurations
- Validate rate limiting with concurrent request scenarios
- Test session cleanup with various session states and timing conditions

Each correctness property must be implemented as a single property-based test that validates the universal behavior described in the property statement.
