# Database Migrations

This directory contains TypeORM migrations for the NestJS CRUD API.

## Available Migrations

1. **1704067200000-CreateUserTable.ts** - Creates the initial users table with basic fields
2. **1704067300000-AddAuthenticationFieldsToUser.ts** - Adds authentication fields to users table
3. **1704067400000-CreateSessionTable.ts** - Creates the sessions table for authentication

## Migration Commands

### Run Migrations

```bash
npm run migration:run
```

### Revert Last Migration

```bash
npm run migration:revert
```

### Show Migration Status

```bash
npm run migration:show
```

### Generate New Migration (from entity changes)

```bash
npm run migration:generate -- src/migrations/MigrationName
```

### Create Empty Migration

```bash
npm run migration:create -- src/migrations/MigrationName
```

## Authentication Migration Details

### User Authentication Fields (1704067300000-AddAuthenticationFieldsToUser.ts)

- `password`: bcrypt hashed password (varchar 255)
- `isActive`: account status (boolean, default true)
- `lastLoginAt`: timestamp of last successful login (datetime, nullable)
- `loginAttempts`: consecutive failed login attempts (int, default 0)
- `lockedUntil`: account lock expiration (datetime, nullable)

**Indexes Added:**

- `IDX_users_isActive`: Performance index for active user queries
- `IDX_users_lastLoginAt`: Performance index for login tracking
- `IDX_users_lockedUntil`: Performance index for account lockout queries

### Session Management (1704067400000-CreateSessionTable.ts)

- `userId`: foreign key to users table
- `sessionId`: unique UUID for session identification (varchar 36)
- `refreshTokenHash`: bcrypt hashed refresh token (varchar 255)
- `ipAddress`: client IP address, supports IPv6 (varchar 45)
- `userAgent`: client user agent string (text)
- `deviceType`: device type classification (varchar 50)
- `expiresAt`: session expiration timestamp (datetime)
- `isRevoked`: session revocation status (boolean, default false)
- `revokedAt`: revocation timestamp (datetime, nullable)
- `lastActivityAt`: last session activity timestamp (datetime)

**Indexes Added:**

- `IDX_sessions_userId`: Foreign key index
- `IDX_sessions_sessionId`: Unique session lookup
- `IDX_sessions_expiresAt`: Expiration cleanup queries
- `IDX_sessions_isRevoked`: Revocation status queries
- `IDX_sessions_lastActivityAt`: Activity tracking
- `IDX_sessions_active_cleanup`: Composite index for cleanup operations
- `IDX_sessions_user_active`: Composite index for user session management

## Environment Variables

Make sure to set the following environment variables in your `.env` file:

### Database Configuration

- `DB_HOST` - Database host (default: localhost)
- `DB_PORT` - Database port (default: 3306)
- `DB_USERNAME` - Database username (default: root)
- `DB_PASSWORD` - Database password (default: empty)
- `DB_DATABASE` - Database name (default: nest-api)
- `DB_SYNCHRONIZE` - Auto-sync entities (default: false, should be false in production)
- `DB_MIGRATIONS_RUN` - Auto-run migrations on startup (default: false)
- `DB_LOGGING` - Enable database logging (default: false)

### Authentication Configuration

- `JWT_SECRET` - JWT signing secret (minimum 32 characters)
- `JWT_REFRESH_SECRET` - Refresh token signing secret (minimum 32 characters)
- `JWT_ACCESS_TOKEN_EXPIRATION` - Access token expiration (default: 15m)
- `JWT_REFRESH_TOKEN_EXPIRATION` - Refresh token expiration (default: 7d)

### Cookie Configuration

- `COOKIE_DOMAIN` - Cookie domain (default: localhost)
- `COOKIE_SECURE` - Use secure cookies (default: true in production)
- `COOKIE_SAME_SITE` - SameSite policy (default: strict)
- `COOKIE_HTTP_ONLY` - HTTP-only cookies (default: true)

### Rate Limiting Configuration

- `RATE_LIMIT_LOGIN_ATTEMPTS` - Login attempts per window (default: 5)
- `RATE_LIMIT_LOGIN_WINDOW` - Login rate limit window in ms (default: 900000 = 15min)
- `RATE_LIMIT_REFRESH_ATTEMPTS` - Refresh attempts per window (default: 10)
- `RATE_LIMIT_REFRESH_WINDOW` - Refresh rate limit window in ms (default: 60000 = 1min)
- `ACCOUNT_LOCKOUT_DURATION` - Account lockout duration in ms (default: 1800000 = 30min)

### Security Configuration

- `BCRYPT_ROUNDS` - bcrypt hashing rounds (default: 12)
- `SESSION_CLEANUP_INTERVAL` - Session cleanup interval in ms (default: 3600000 = 1hour)

## Migration Best Practices

1. Always test migrations in development before running in production
2. Keep migrations small and focused on a single change
3. Never modify existing migrations that have been run in production
4. Use descriptive names for migrations
5. Always provide both `up` and `down` methods
6. Test the rollback functionality of your migrations
