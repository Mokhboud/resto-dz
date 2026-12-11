import { AppDataSource } from '../config/database';
import { logger } from '../config/logger';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Delete rows that are no longer useful so these tables don't grow forever:
 * old visit logs, expired refresh tokens and expired rate-limit counters.
 */
export async function runMaintenance(): Promise<void> {
  const retentionDays = parseInt(process.env.VISIT_LOG_RETENTION_DAYS || '90', 10);
  const tasks: Array<[string, string, any[]]> = [
    ['visit_logs', `DELETE FROM visit_logs WHERE created_at < CURRENT_TIMESTAMP - ($1 || ' days')::interval`, [String(retentionDays)]],
    ['refresh_tokens', `DELETE FROM refresh_tokens WHERE expires_at < CURRENT_TIMESTAMP`, []],
    ['rate_limits', `DELETE FROM rate_limits WHERE reset_at < CURRENT_TIMESTAMP`, []],
  ];

  // Independent steps: one failing (e.g. a missing table) must not skip the others
  for (const [table, sql, params] of tasks) {
    try {
      await AppDataSource.query(sql, params);
    } catch (error) {
      logger.error(`Maintenance cleanup of ${table} failed`, { error: (error as Error).message });
    }
  }
}

/** Run cleanup once at startup, then daily. The timer doesn't keep the process alive. */
export function startMaintenanceJobs(): void {
  void runMaintenance();
  setInterval(runMaintenance, DAY_MS).unref();
}
