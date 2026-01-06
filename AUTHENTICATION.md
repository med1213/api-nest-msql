# Authentication System Documentation

## Overview

This API implements a comprehensive JWT-based authentication system with the following features:

- User registration and login
- JWT access tokens (15-minute expiration)
- JWT refresh tokens (7-day expiration)
- HTTP-only cookies for secure token storage
- Rate limiting and account lockout protection
- Session management with device tracking
- Password security with bcrypt hashing

## Authentication Flow

### 1. User Registration

**Endpoint:** `POST /auth/register`

Register a new user account with email, password, and profile information.

```bash
curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john.doe@example.com",
    "password": "SecurePass123!",
    "name": "John Doe",
    "age": 30
  }'
```

**Password Requirements:**

- Minimum 8 characters
- At least one uppercase letter
- At least one lowercase letter
- At least one number
- At least one special character (@$!%\*?&)

### 2. User Login

**Endpoint:** `POST /auth/login`

Authenticate with email and password to receive access and refresh tokens.

```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john.doe@example.com",
    "password": "SecurePass123!"
  }'
```

**Response:** Sets HTTP-only cookies with access and refresh tokens.

### 3. Access Protected Routes

Include the access token in requests to protected endpoints:

```bash
# Using cookies (automatic if cookies are enabled)
curl -X GET http://localhost:3000/auth/me \
  -H "Cookie: access_token=your_access_token_here"

# Or using Authorization header
curl -X GET http://localhost:3000/auth/me \
  -H "Authorization: Bearer your_access_token_here"
```

### 4. Token Refresh

**Endpoint:** `POST /auth/refresh`

Automatically refresh expired access tokens using the refresh token.

```bash
curl -X POST http://localhost:3000/auth/refresh \
  -H "Cookie: refresh_token=your_refresh_token_here"
```

### 5. User Logout

**Endpoint:** `POST /auth/logout`

Invalidate the current session and clear authentication cookies.

```bash
curl -X POST http://localhost:3000/auth/logout \
  -H "Cookie: access_token=your_access_token_here"
```

### 6. Get User Profile

**Endpoint:** `GET /auth/me`

Retrieve the authenticated user's profile information.

```bash
curl -X GET http://localhost:3000/auth/me \
  -H "Cookie: access_token=your_access_token_here"
```

## Security Features

### Rate Limiting

- **Login attempts:** 5 per 15 minutes per IP address
- **Account lockout:** 5 failed attempts locks account for 30 minutes
- **Token refresh:** 10 per minute per IP address

### Cookie Security

All authentication cookies are configured with:

- `HttpOnly`: Prevents JavaScript access (XSS protection)
- `Secure`: HTTPS only in production
- `SameSite=Strict`: CSRF protection
- Appropriate expiration times

### Session Management

- Each login creates a new session with device/IP tracking
- Sessions are automatically cleaned up when expired
- Support for revoking all user sessions
- Token rotation on refresh for enhanced security

## Error Responses

### Authentication Errors

- `400 Bad Request`: Invalid input data or validation errors
- `401 Unauthorized`: Invalid credentials or expired tokens
- `409 Conflict`: Email already exists (registration)
- `423 Locked`: Account temporarily locked due to failed attempts
- `429 Too Many Requests`: Rate limit exceeded

### Example Error Response

```json
{
  "statusCode": 401,
  "message": "Invalid credentials",
  "error": "Unauthorized"
}
```

## API Documentation

Visit `http://localhost:3000/api` to access the interactive Swagger documentation with detailed endpoint information, request/response schemas, and example requests.

## Environment Variables

Required environment variables for authentication:

```env
# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-here
JWT_REFRESH_SECRET=your-super-secret-refresh-key-here
JWT_ACCESS_TOKEN_EXPIRATION=15m
JWT_REFRESH_TOKEN_EXPIRATION=7d

# Cookie Configuration
COOKIE_DOMAIN=localhost
COOKIE_SECURE=false
COOKIE_SAME_SITE=strict
COOKIE_HTTP_ONLY=true

# Rate Limiting
RATE_LIMIT_LOGIN_ATTEMPTS=5
RATE_LIMIT_LOGIN_WINDOW=900000
RATE_LIMIT_REFRESH_ATTEMPTS=10
RATE_LIMIT_REFRESH_WINDOW=60000
ACCOUNT_LOCKOUT_DURATION=1800000

# Security
BCRYPT_ROUNDS=12
SESSION_CLEANUP_INTERVAL=3600000
```

## Integration Examples

### Frontend Integration (JavaScript)

```javascript
// Login
const login = async (email, password) => {
  const response = await fetch('/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include', // Include cookies
    body: JSON.stringify({ email, password }),
  });

  if (response.ok) {
    const data = await response.json();
    console.log('Login successful:', data.user);
  }
};

// Access protected route
const getProfile = async () => {
  const response = await fetch('/auth/me', {
    credentials: 'include', // Include cookies
  });

  if (response.ok) {
    const profile = await response.json();
    console.log('User profile:', profile);
  }
};

// Logout
const logout = async () => {
  await fetch('/auth/logout', {
    method: 'POST',
    credentials: 'include',
  });
};
```

### Mobile App Integration

For mobile applications, you can extract tokens from the response and store them securely:

```javascript
// Login and extract tokens
const login = async (email, password) => {
  const response = await fetch('/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });

  // Extract tokens from Set-Cookie headers
  const cookies = response.headers.get('set-cookie');
  // Parse and store tokens securely (e.g., in secure storage)
};
```

## Testing

The authentication system includes comprehensive test coverage:

- Unit tests for all services and utilities
- Integration tests for complete authentication flows
- Property-based tests for security properties
- E2E tests for API endpoints

Run tests with:

```bash
npm test              # Unit tests
npm run test:e2e      # Integration tests
npm run test:cov      # Coverage report
```
