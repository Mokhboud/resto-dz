import type { Store, Options, ClientRateLimitInfo } from 'express-rate-limit';
import { AppDataSource } from '../config/database';

/**
 * express-rate-limit store backed by the `rate_limits` table, so counters
 * survive restarts/deploys and are shared if the API runs on several instances.
 * Each limiter gets its own prefix because they share one table.
 */
export class PostgresRateLimitStore implements Store {
  private windowMs = 60_000;
  localKeys = false;

  constructor(public prefix: string) {}

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
    // Start a new window if none exists or the old one has expired; otherwise count up.
    const rows = await AppDataSource.query(
      `INSERT INTO rate_limits (key, hits, reset_at)
       VALUES ($1, 1, CURRENT_TIMESTAMP + ($2 || ' milliseconds')::interval)
       ON CONFLICT (key) DO UPDATE SET
         hits     = CASE WHEN rate_limits.reset_at <= CURRENT_TIMESTAMP THEN 1 ELSE rate_limits.hits + 1 END,
         reset_at = CASE WHEN rate_limits.reset_at <= CURRENT_TIMESTAMP THEN EXCLUDED.reset_at ELSE rate_limits.reset_at END
       RETURNING hits, reset_at`,
      [this.prefix + key, String(this.windowMs)]
    );
    return { totalHits: Number(rows[0].hits), resetTime: new Date(rows[0].reset_at) };
  }

  async decrement(key: string): Promise<void> {
    await AppDataSource.query(
      `UPDATE rate_limits SET hits = GREATEST(hits - 1, 0) WHERE key = $1`,
      [this.prefix + key]
    );
  }

  async resetKey(key: string): Promise<void> {
    await AppDataSource.query(`DELETE FROM rate_limits WHERE key = $1`, [this.prefix + key]);
  }
}
