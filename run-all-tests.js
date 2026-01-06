#!/usr/bin/env node

/**
 * Comprehensive Test Runner
 * 
 * Runs all integration tests for the authentication system:
 * 1. Basic integration tests (registration → login → logout flow)
 * 2. Cookie security verification
 * 3. Rate limiting tests
 */

const { runIntegrationTests, checkServer } = require('./test-integration');
const { testCookieSecurity } = require('./test-cookie-security');
const { testRateLimiting } = require('./test-rate-limiting');

async function runAllTests() {
  console.log('🧪 Authentication System - Comprehensive Test Suite');
  console.log('=' .repeat(60));
  console.log('');
  
  // Check if server is running
  console.log('🔍 Checking server status...');
  const serverRunning = await checkServer();
  
  if (!serverRunning) {
    console.log('❌ Server is not running on http://localhost:3000');
    console.log('');
    console.log('Please start the server first:');
    console.log('  npm run start:dev');
    console.log('');
    console.log('Then run this test suite again:');
    console.log('  node run-all-tests.js');
    process.exit(1);
  }
  
  console.log('✅ Server is running');
  console.log('');
  
  const testResults = {
    integration: false,
    cookieSecurity: false,
    rateLimiting: false
  };
  
  try {
    // Test 1: Basic Integration Tests
    console.log('🔄 Running Basic Integration Tests...');
    console.log('-'.repeat(40));
    await runIntegrationTests();
    testResults.integration = true;
    console.log('');
    
    // Small delay between test suites
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Test 2: Cookie Security Tests
    console.log('🔒 Running Cookie Security Tests...');
    console.log('-'.repeat(40));
    await testCookieSecurity();
    testResults.cookieSecurity = true;
    console.log('');
    
    // Small delay between test suites
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Test 3: Rate Limiting Tests
    console.log('⏱️ Running Rate Limiting Tests...');
    console.log('-'.repeat(40));
    await testRateLimiting();
    testResults.rateLimiting = true;
    console.log('');
    
  } catch (error) {
    console.error('❌ Test suite failed:', error.message);
  }
  
  // Final Summary
  console.log('🏁 Final Test Results');
  console.log('=' .repeat(60));
  console.log('');
  
  console.log('Test Suite Results:');
  console.log(`  ${testResults.integration ? '✅' : '❌'} Basic Integration Tests`);
  console.log(`  ${testResults.cookieSecurity ? '✅' : '❌'} Cookie Security Tests`);
  console.log(`  ${testResults.rateLimiting ? '✅' : '❌'} Rate Limiting Tests`);
  console.log('');
  
  const allPassed = Object.values(testResults).every(result => result);
  
  if (allPassed) {
    console.log('🎉 All Tests Passed!');
    console.log('');
    console.log('✅ Authentication System Verification Complete');
    console.log('');
    console.log('Verified Features:');
    console.log('  • User registration and login');
    console.log('  • JWT token management');
    console.log('  • HTTP-only cookie security');
    console.log('  • Session management');
    console.log('  • Rate limiting protection');
    console.log('  • Account lockout security');
    console.log('  • Token refresh mechanism');
    console.log('  • Proper error handling');
    console.log('  • Input validation');
    console.log('  • Complete authentication flow');
    console.log('');
    console.log('🚀 The authentication system is ready for production!');
  } else {
    console.log('⚠️ Some Tests Failed');
    console.log('');
    console.log('Please review the test output above and fix any issues.');
    console.log('');
    
    const failedTests = Object.entries(testResults)
      .filter(([_, passed]) => !passed)
      .map(([test, _]) => test);
    
    console.log('Failed test suites:');
    failedTests.forEach(test => {
      console.log(`  • ${test}`);
    });
  }
  
  console.log('');
  console.log('📚 Additional Resources:');
  console.log('  • API Documentation: http://localhost:3000/api');
  console.log('  • Authentication Guide: ./AUTHENTICATION.md');
  console.log('  • Environment Setup: .env.example');
  console.log('');
}

// Handle process termination gracefully
process.on('SIGINT', () => {
  console.log('\n\n⏹️ Test suite interrupted by user');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n\n⏹️ Test suite terminated');
  process.exit(0);
});

// Main execution
if (require.main === module) {
  runAllTests().catch(error => {
    console.error('❌ Test runner failed:', error);
    process.exit(1);
  });
}

module.exports = { runAllTests };