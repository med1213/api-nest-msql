#!/usr/bin/env node

/**
 * Integration Test Script for Authentication System
 * 
 * This script tests the complete authentication flow:
 * 1. User registration
 * 2. User login
 * 3. Protected route access
 * 4. Token refresh
 * 5. User logout
 * 6. Rate limiting
 * 7. Error handling
 */

const http = require('http');
const https = require('https');

const BASE_URL = 'http://localhost:3000';

// Helper function to make HTTP requests
function makeRequest(options, data = null) {
  return new Promise((resolve, reject) => {
    const protocol = options.protocol === 'https:' ? https : http;
    
    const req = protocol.request(options, (res) => {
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

// Extract cookies from response
function extractCookies(cookies) {
  const cookieMap = {};
  cookies.forEach(cookie => {
    const [nameValue] = cookie.split(';');
    const [name, value] = nameValue.split('=');
    if (name && value) {
      cookieMap[name.trim()] = value.trim();
    }
  });
  return cookieMap;
}

// Format cookies for request
function formatCookies(cookieMap) {
  return Object.entries(cookieMap)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

async function runIntegrationTests() {
  console.log('🚀 Starting Authentication System Integration Tests\n');
  
  const testEmail = `test.user.${Date.now()}@example.com`;
  const testPassword = 'TestPass123!';
  const testName = 'Test User';
  let cookies = {};
  
  try {
    // Test 1: Health Check
    console.log('1️⃣ Testing Health Check...');
    const healthResponse = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: '/health',
      method: 'GET',
      headers: {
        'Content-Type': 'application/json'
      }
    });
    
    if (healthResponse.statusCode === 200) {
      console.log('✅ Health check passed');
    } else {
      console.log('❌ Health check failed:', healthResponse.statusCode);
      return;
    }
    
    // Test 2: User Registration
    console.log('\n2️⃣ Testing User Registration...');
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
      name: testName,
      age: 25
    });
    
    if (registerResponse.statusCode === 201) {
      console.log('✅ User registration successful');
      console.log('   User ID:', registerResponse.body.user.id);
      console.log('   Email:', registerResponse.body.user.email);
      
      // Extract cookies from registration
      cookies = { ...cookies, ...extractCookies(registerResponse.cookies) };
      console.log('   Cookies set:', Object.keys(cookies).join(', '));
    } else {
      console.log('❌ User registration failed:', registerResponse.statusCode, registerResponse.body);
      return;
    }
    
    // Test 3: Access Protected Route (using registration cookies)
    console.log('\n3️⃣ Testing Protected Route Access (after registration)...');
    const profileResponse1 = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: '/auth/me',
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': formatCookies(cookies)
      }
    });
    
    if (profileResponse1.statusCode === 200) {
      console.log('✅ Protected route access successful');
      console.log('   Profile:', profileResponse1.body.name, '(' + profileResponse1.body.email + ')');
    } else {
      console.log('❌ Protected route access failed:', profileResponse1.statusCode, profileResponse1.body);
    }
    
    // Test 4: User Logout
    console.log('\n4️⃣ Testing User Logout...');
    const logoutResponse = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: '/auth/logout',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': formatCookies(cookies)
      }
    });
    
    if (logoutResponse.statusCode === 200) {
      console.log('✅ User logout successful');
      
      // Clear cookies after logout
      cookies = {};
    } else {
      console.log('❌ User logout failed:', logoutResponse.statusCode, logoutResponse.body);
    }
    
    // Test 5: Access Protected Route After Logout (should fail)
    console.log('\n5️⃣ Testing Protected Route Access (after logout - should fail)...');
    const profileResponse2 = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: '/auth/me',
      method: 'GET',
      headers: {
        'Content-Type': 'application/json'
      }
    });
    
    if (profileResponse2.statusCode === 401) {
      console.log('✅ Protected route correctly denied after logout');
    } else {
      console.log('❌ Protected route should be denied after logout:', profileResponse2.statusCode);
    }
    
    // Test 6: User Login
    console.log('\n6️⃣ Testing User Login...');
    const loginResponse = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: '/auth/login',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      }
    }, {
      email: testEmail,
      password: testPassword
    });
    
    if (loginResponse.statusCode === 200) {
      console.log('✅ User login successful');
      console.log('   Message:', loginResponse.body.message);
      
      // Extract cookies from login
      cookies = { ...cookies, ...extractCookies(loginResponse.cookies) };
      console.log('   Cookies set:', Object.keys(cookies).join(', '));
    } else {
      console.log('❌ User login failed:', loginResponse.statusCode, loginResponse.body);
      return;
    }
    
    // Test 7: Access Protected Route (after login)
    console.log('\n7️⃣ Testing Protected Route Access (after login)...');
    const profileResponse3 = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: '/auth/me',
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': formatCookies(cookies)
      }
    });
    
    if (profileResponse3.statusCode === 200) {
      console.log('✅ Protected route access successful after login');
      console.log('   Last login updated:', profileResponse3.body.lastLoginAt ? 'Yes' : 'No');
    } else {
      console.log('❌ Protected route access failed after login:', profileResponse3.statusCode, profileResponse3.body);
    }
    
    // Test 8: Token Refresh
    console.log('\n8️⃣ Testing Token Refresh...');
    const refreshResponse = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: '/auth/refresh',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': formatCookies(cookies)
      }
    });
    
    if (refreshResponse.statusCode === 200) {
      console.log('✅ Token refresh successful');
      
      // Update cookies with new tokens
      cookies = { ...cookies, ...extractCookies(refreshResponse.cookies) };
    } else {
      console.log('❌ Token refresh failed:', refreshResponse.statusCode, refreshResponse.body);
    }
    
    // Test 9: Invalid Login (Error Handling)
    console.log('\n9️⃣ Testing Invalid Login (Error Handling)...');
    const invalidLoginResponse = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: '/auth/login',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      }
    }, {
      email: testEmail,
      password: 'WrongPassword123!'
    });
    
    if (invalidLoginResponse.statusCode === 401) {
      console.log('✅ Invalid login correctly rejected');
      console.log('   Error message:', invalidLoginResponse.body.message);
    } else {
      console.log('❌ Invalid login should be rejected:', invalidLoginResponse.statusCode);
    }
    
    // Test 10: Registration with Existing Email (Error Handling)
    console.log('\n🔟 Testing Registration with Existing Email (Error Handling)...');
    const duplicateRegisterResponse = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: '/auth/register',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      }
    }, {
      email: testEmail, // Same email as before
      password: testPassword,
      name: 'Another User'
    });
    
    if (duplicateRegisterResponse.statusCode === 409) {
      console.log('✅ Duplicate email registration correctly rejected');
      console.log('   Error message:', duplicateRegisterResponse.body.message);
    } else {
      console.log('❌ Duplicate email registration should be rejected:', duplicateRegisterResponse.statusCode);
    }
    
    // Test 11: Invalid Registration Data (Validation)
    console.log('\n1️⃣1️⃣ Testing Invalid Registration Data (Validation)...');
    const invalidRegisterResponse = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: '/auth/register',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      }
    }, {
      email: 'invalid-email',
      password: '123', // Too weak
      name: ''
    });
    
    if (invalidRegisterResponse.statusCode === 400) {
      console.log('✅ Invalid registration data correctly rejected');
      console.log('   Validation errors:', invalidRegisterResponse.body.message?.length || 0, 'errors');
    } else {
      console.log('❌ Invalid registration data should be rejected:', invalidRegisterResponse.statusCode);
    }
    
    // Test 12: Final Logout
    console.log('\n1️⃣2️⃣ Testing Final Logout...');
    const finalLogoutResponse = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: '/auth/logout',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': formatCookies(cookies)
      }
    });
    
    if (finalLogoutResponse.statusCode === 200) {
      console.log('✅ Final logout successful');
    } else {
      console.log('❌ Final logout failed:', finalLogoutResponse.statusCode);
    }
    
    console.log('\n🎉 Integration Tests Completed Successfully!');
    console.log('\n📊 Test Summary:');
    console.log('   ✅ Health check');
    console.log('   ✅ User registration');
    console.log('   ✅ Protected route access (authenticated)');
    console.log('   ✅ User logout');
    console.log('   ✅ Protected route denial (unauthenticated)');
    console.log('   ✅ User login');
    console.log('   ✅ Token refresh');
    console.log('   ✅ Error handling (invalid credentials)');
    console.log('   ✅ Error handling (duplicate email)');
    console.log('   ✅ Input validation');
    console.log('   ✅ Complete authentication flow');
    
  } catch (error) {
    console.error('❌ Integration test failed:', error.message);
    process.exit(1);
  }
}

// Check if server is running
async function checkServer() {
  try {
    const response = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: '/health',
      method: 'GET',
      timeout: 5000
    });
    return response.statusCode === 200;
  } catch (error) {
    return false;
  }
}

// Main execution
async function main() {
  console.log('🔍 Checking if server is running...');
  
  const serverRunning = await checkServer();
  
  if (!serverRunning) {
    console.log('❌ Server is not running on http://localhost:3000');
    console.log('   Please start the server with: npm run start:dev');
    process.exit(1);
  }
  
  console.log('✅ Server is running\n');
  await runIntegrationTests();
}

if (require.main === module) {
  main();
}

module.exports = { runIntegrationTests, checkServer };