import { AppDataSource } from '../src/config/database';
import { ensureSchema } from '../src/database/ensureSchema';

let isDbInitialized = false;

export const setupTestDatabase = async () => {
  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
    isDbInitialized = true;
  }
  await ensureSchema(AppDataSource);
};

export const teardownTestDatabase = async () => {
  // Only destroy if we initialized it in this test suite
  if (AppDataSource.isInitialized && isDbInitialized) {
    await AppDataSource.destroy();
    isDbInitialized = false;
  }
};

export const cleanupTestData = async () => {
  if (AppDataSource.isInitialized) {
    // Clean up test user created by previous runs
    await AppDataSource.query(
      `DELETE FROM users WHERE email = 'test_user@test.com'`
    );
    // Users created by earlier runs of the auth tests (emails are timestamped)
    await AppDataSource.query(`DELETE FROM users WHERE email LIKE 'test\\_%@example.com'`);
  }
};