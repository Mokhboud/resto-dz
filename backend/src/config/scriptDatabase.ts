import dotenv from 'dotenv';

dotenv.config();

/**
 * Connection URL for one-off maintenance scripts (seeds, migrations, backups).
 * Never hard-code credentials in scripts: set DATABASE_URL in backend/.env or
 * in the shell, e.g.  DATABASE_URL=postgresql://user:pass@host/db npx ts-node src/<script>.ts
 */
export function scriptDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not set. Put it in backend/.env or pass it in the environment.');
  }
  return url;
}
