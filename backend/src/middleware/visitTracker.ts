import { Request, Response, NextFunction } from 'express';
import { AppDataSource } from '../config/database';
import { AuthService } from '../services/authService';

const authService = new AuthService();

function userIdFromAuthHeader(header: string | undefined): string | null {
  if (!header?.startsWith('Bearer ')) return null;
  try {
    return authService.verifyAccessToken(header.substring(7)).userId;
  } catch {
    return null; // invalid/expired token: record as anonymous
  }
}

export const visitTracker = async (req: Request, res: Response, next: NextFunction) => {
  // Skip static files and health checks
  if (req.path.includes('/health') || req.path.includes('/uploads') || req.path.includes('/api-docs')) {
    return next();
  }

  // Get IP address
  const ipAddress = req.ip || req.socket.remoteAddress || 'unknown';
  const userAgent = req.get('user-agent') || null;
  const path = req.originalUrl || req.path;
  const method = req.method;

  // This middleware runs before route-level `authenticate`, so req.user isn't
  // set yet: read the user from the bearer token directly (signature check only).
  const userId = userIdFromAuthHeader(req.get('authorization'));

  // Don't block the request — fire and forget
  AppDataSource.query(
    `INSERT INTO visit_logs (user_id, ip_address, user_agent, path, method)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, ipAddress, userAgent, path, method]
  ).catch(() => {
    // Silent fail — tracking should never break the app
  });

  next();
};