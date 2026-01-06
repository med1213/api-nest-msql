#!/usr/bin/env node

/**
 * Cookie Security Test Script
 * 
 * This script verifies that authentication cookies are configured with proper security flags:
 * - HttpOnly: Prevents JavaScript access (XSS protection)
 * - Secure: HTTPS only in production
 * - SameSite: CSRF protection
 * - Proper expiration times
 */

const http = require('http');

function makeRequest(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      
      res.on('end', () => {
        try {
          const jsonBody = body ? JSON.parse(body) : {};
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: jsonBody,
            cookies: res.headers['set-cookie'] || []
          });
        } catch (e) {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: body,
            cookies: res.headers['set-cookie'] || []
          });
        }
      });
    });
    
    req.on('error', reject);
    
    if (data) {
      req.write(JSON.stringify(data));
    }
    
    req.end();
  });
}

function parseCookie(cookieString) {
  const parts = cookieString.split(';').map(part => part.trim());
  const [nameValue] = parts;
  const [name, value] = nameValue.split('=');
  
  const cookie = {
    name: name.trim(),
    value: value.trim(),
    httpOnly: false,
    secure: false,
    sameSite: null,
    maxAge: null,
    expires: null
  };
  
  parts.slice(1).forEach(part => {
    const [key, val] = part.split('=');
    const lowerKey = key.toLowerCase();
    
    switch (lowerKey) {
      case 'httponly':
        cookie.httpOnly = true;
        break;
      case 'secure':
        cookie.secure = true;
        break;
      case 'samesite':
        cookie.sameSite = val || 'strict';
        break;
      case 'max-age':
        cookie.maxAge = parseInt(val);
        break;
      case 'expires':
        cookie.expires = val;
        break;
    }
  });
  
  return cookie;
}

async function testCookieSecurity() {
  console.log('🔒 Testing Cookie Security Configuration\n');
  
  const testEmail = `cookie.test.${Date.now()}@example.com`;
  const testPassword = 'TestPass123!';
  
  try {
    // Register a test user to get cookies
    console.log('1️⃣ Registering test user to analyze cookies...');
    const registerResponse = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: '/auth/register',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      }
    }, {
      email: testEmail,
      password: testPassword,
      name: 'Cookie Test User'
    });
    
    if (registerResponse.statusCode !== 201) {
      console.log('❌ Failed to register test user:', registerResponse.statusCode);
      return;
    }
    
    console.log('✅ Test user registered successfully\n');
    
    // Analyze cookies
    console.log('2️⃣ Analyzing Cookie Security...\n');
    
    if (registerResponse.cookies.length === 0) {
      console.log('❌ No cookies found in response');
      return;
    }
    
    let accessTokenCookie = null;
    let refreshTokenCookie = null;
    
    registerResponse.cookies.forEach(cookieString => {
      const cookie = parseCookie(cookieString);
      
      if (cookie.name === 'access_token') {
        accessTokenCookie = cookie;
      } else if (cookie.name === 'refresh_token') {
        refreshTokenCookie = cookie;
      }
    });
    
    // Test Access Token Cookie
    if (accessTokenCookie) {
      console.log('🔑 Access Token Cookie Analysis:');
      console.log(`   Name: ${accessTokenCookie.name}`);
      console.log(`   HttpOnly: ${accessTokenCookie.httpOnly ? '✅' : '❌'} ${accessTokenCookie.httpOnly ? 'Enabled' : 'MISSING - XSS Risk!'}`);
      console.log(`   Secure: ${accessTokenCookie.secure ? '✅' : '⚠️'} ${accessTokenCookie.secure ? 'Enabled' : 'Disabled (OK for development)'}`);
      console.log(`   SameSite: ${accessTokenCookie.sameSite ? '✅' : '❌'} ${accessTokenCookie.sameSite || 'MISSING - CSRF Risk!'}`);
      console.log(`   Max-Age: ${accessTokenCookie.maxAge ? '✅' : '❌'} ${accessTokenCookie.maxAge ? accessTokenCookie.maxAge + ' seconds' : 'Not set'}`);
      
      // Validate access token expiration (should be ~15 minutes = 900 seconds)
      if (accessTokenCookie.maxAge) {
        const expectedMaxAge = 15 * 60; // 15 minutes
        const tolerance = 60; // 1 minute tolerance
        if (Math.abs(accessTokenCookie.maxAge - expectedMaxAge) <= tolerance) {
          console.log(`   Expiration: ✅ Correct (~15 minutes)`);
        } else {
          console.log(`   Expiration: ⚠️ Expected ~${expectedMaxAge}s, got ${accessTokenCookie.maxAge}s`);
        }
      }
      console.log('');
    } else {
      console.log('❌ Access token cookie not found');
    }
    
    // Test Refresh Token Cookie
    if (refreshTokenCookie) {
      console.log('🔄 Refresh Token Cookie Analysis:');
      console.log(`   Name: ${refreshTokenCookie.name}`);
      console.log(`   HttpOnly: ${refreshTokenCookie.httpOnly ? '✅' : '❌'} ${refreshTokenCookie.httpOnly ? 'Enabled' : 'MISSING - XSS Risk!'}`);
      console.log(`   Secure: ${refreshTokenCookie.secure ? '✅' : '⚠️'} ${refreshTokenCookie.secure ? 'Enabled' : 'Disabled (OK for development)'}`);
      console.log(`   SameSite: ${refreshTokenCookie.sameSite ? '✅' : '❌'} ${refreshTokenCookie.sameSite || 'MISSING - CSRF Risk!'}`);
      console.log(`   Max-Age: ${refreshTokenCookie.maxAge ? '✅' : '❌'} ${refreshTokenCookie.maxAge ? refreshTokenCookie.maxAge + ' seconds' : 'Not set'}`);
      
      // Validate refresh token expiration (should be ~7 days = 604800 seconds)
      if (refreshTokenCookie.maxAge) {
        const expectedMaxAge = 7 * 24 * 60 * 60; // 7 days
        const tolerance = 3600; // 1 hour tolerance
        if (Math.abs(refreshTokenCookie.maxAge - expectedMaxAge) <= tolerance) {
          console.log(`   Expiration: ✅ Correct (~7 days)`);
        } else {
          console.log(`   Expiration: ⚠️ Expected ~${expectedMaxAge}s, got ${refreshTokenCookie.maxAge}s`);
        }
      }
      console.log('');
    } else {
      console.log('❌ Refresh token cookie not found');
    }
    
    // Security Summary
    console.log('🛡️ Security Summary:');
    
    const securityChecks = [];
    
    if (accessTokenCookie && refreshTokenCookie) {
      securityChecks.push({
        check: 'HttpOnly flags',
        passed: accessTokenCookie.httpOnly && refreshTokenCookie.httpOnly,
        message: 'Prevents JavaScript access (XSS protection)'
      });
      
      securityChecks.push({
        check: 'SameSite flags',
        passed: accessTokenCookie.sameSite && refreshTokenCookie.sameSite,
        message: 'Prevents CSRF attacks'
      });
      
      securityChecks.push({
        check: 'Proper expiration',
        passed: accessTokenCookie.maxAge && refreshTokenCookie.maxAge,
        message: 'Tokens have appropriate lifespans'
      });
      
      securityChecks.push({
        check: 'Secure flag (production)',
        passed: process.env.NODE_ENV === 'production' ? (accessTokenCookie.secure && refreshTokenCookie.secure) : true,
        message: 'HTTPS-only in production environment'
      });
    }
    
    securityChecks.forEach(check => {
      console.log(`   ${check.passed ? '✅' : '❌'} ${check.check}: ${check.message}`);
    });
    
    const allPassed = securityChecks.every(check => check.passed);
    
    console.log(`\n${allPassed ? '🎉' : '⚠️'} Cookie Security: ${allPassed ? 'All checks passed!' : 'Some issues found'}`);
    
    // Environment-specific recommendations
    console.log('\n📝 Environment Recommendations:');
    if (process.env.NODE_ENV === 'production') {
      console.log('   🏭 Production Environment:');
      console.log('     - Ensure COOKIE_SECURE=true');
      console.log('     - Use HTTPS for all requests');
      console.log('     - Set proper COOKIE_DOMAIN');
    } else {
      console.log('   🧪 Development Environment:');
      console.log('     - Secure flag disabled (OK for HTTP)');
      console.log('     - Enable HTTPS for production testing');
      console.log('     - Verify cookie behavior in different browsers');
    }
    
  } catch (error) {
    console.error('❌ Cookie security test failed:', error.message);
  }
}

// Main execution
async function main() {
  await testCookieSecurity();
}

if (require.main === module) {
  main();
}

module.exports = { testCookieSecurity };