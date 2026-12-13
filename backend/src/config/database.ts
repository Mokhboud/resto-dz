import 'reflect-metadata';
import { DataSource } from 'typeorm';
import dotenv from 'dotenv';

dotenv.config();

/** Anything that can run raw SQL: the DataSource itself or a transaction's EntityManager */
export type Queryable = { query: (sql: string, params?: any[]) => Promise<any> };

/**
 * Run SQL and always get the row array back.
 * On Postgres, TypeORM's `query()` returns `[rows, affectedCount]` for UPDATE
 * and DELETE (but plain `rows` for SELECT/INSERT), so `result[0]` after an
 * `UPDATE ... RETURNING` is an array, not the first row. Use this for any
 * UPDATE/DELETE whose RETURNING rows you read.
 */
export async function queryRows<T = any>(db: Queryable, sql: string, params?: any[]): Promise<T[]> {
  const result = await db.query(sql, params);
  return Array.isArray(result) && Array.isArray(result[0]) ? result[0] : result;
}

// Only the TypeORM CLI (run through ts-node) needs these files. The compiled
// server must not load them: they are TypeScript and crash it at startup.
const runningTypeScript = __filename.endsWith('.ts');

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  username: process.env.DB_USERNAME || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_DATABASE || 'resto_dz',
  synchronize: false, // Use migrations only
  logging: process.env.NODE_ENV === 'development',
  migrations: runningTypeScript ? ['src/database/migrations/**/*.ts'] : [],
  ssl:
    process.env.NODE_ENV === 'production'
      ? { rejectUnauthorized: false }
      : false,
});