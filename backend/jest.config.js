module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  // Loading the app and hashing passwords can exceed the 5s default on a busy machine
  testTimeout: 60000,
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  transform: {
    '^.+\\.ts$': 'ts-jest',
  },
};