/**
 * jest.setup.js
 * Common test setup and configuration
 * Loaded before all test files
 */

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_minimum_32_characters_long';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test_db';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.PORT = '5000';

// Suppress console output during tests (optional - comment out if debugging)
global.console = {
  ...console,
  log: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  // Keep error and debug for troubleshooting
  error: console.error,
  debug: console.debug,
};

// Set longer timeout for integration tests
jest.setTimeout(10000);
