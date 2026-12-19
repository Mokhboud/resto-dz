import rateLimit from 'express-rate-limit';
import type { Request } from 'express';
import type { AuthRequest } from './auth';
import { PostgresRateLimitStore } from './postgresRateLimitStore';

/**
 * Rate limiting configurations for different endpoint types.
 *
 * NOTE: The Express app sets `app.set('trust proxy', 1)` because we
 * run behind Render's reverse proxy. The `validate: { trustProxy: false }`
 * option below silences express-rate-limit's strict validation, which
 * would otherwise throw ERR_ERL_UNEXPECTED_X_FORWARDED_FOR.
 */

const trustProxyValidation = {
  validate: { trustProxy: false as const },
  // Tests hammer the same endpoints from one IP; limits would make them flaky
  skip: () => process.env.NODE_ENV === 'test',
};

/**
 * Persist counters in Postgres so limits survive restarts and deploys.
 * If the DB is unreachable, let requests through rather than failing them.
 */
const persistentStore = (prefix: string) => ({
  store: new PostgresRateLimitStore(prefix),
  passOnStoreError: true,
});

// Strict rate limit for auth endpoints (login, register)
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 requests per 15 minutes
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.',
    errorCode: 'RATE_LIMIT_EXCEEDED',
  },
  skipSuccessfulRequests: true, // Only count failed attempts
  ...persistentStore('auth:'),
  ...trustProxyValidation,
});

// New accounts, so one person cannot create many to write fake reviews.
// Not too strict: many mobile users share one IP (see userOrIpKey below).
export const registerRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // 10 new accounts per hour
  message: {
    success: false,
    message: 'Too many new accounts. Please try again later.',
    errorCode: 'RATE_LIMIT_EXCEEDED',
  },
  skipFailedRequests: true, // A typing mistake in the form creates no account
  ...persistentStore('register:'),
  ...trustProxyValidation,
});

/**
 * Key by user ID when the route is authenticated (the limiter runs after
 * `authenticate`), otherwise by IP. Many Algerian mobile users share an IP
 * behind carrier-grade NAT, so IP-only keys would throttle unrelated users.
 */
const userOrIpKey = (req: Request): string =>
  (req as AuthRequest).user?.userId ? `user:${(req as AuthRequest).user!.userId}` : `ip:${req.ip}`;

// Moderate rate limit for write operations (reviews, favorites, claims)
export const writeRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // 30 requests per 15 minutes
  keyGenerator: userOrIpKey,
  message: {
    success: false,
    message: 'Too many requests. Please try again later.',
    errorCode: 'RATE_LIMIT_EXCEEDED',
  },
  ...persistentStore('write:'),
  ...trustProxyValidation,
});

// General API rate limit (all endpoints)
export const generalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // 200 requests per 15 minutes
  message: {
    success: false,
    message: 'Too many requests. Please try again later.',
    errorCode: 'RATE_LIMIT_EXCEEDED',
  },
  ...trustProxyValidation,
});

// Photo upload rate limit
export const uploadRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20, // 20 uploads per hour
  keyGenerator: userOrIpKey,
  message: {
    success: false,
    message: 'Upload limit reached. Please try again later.',
    errorCode: 'RATE_LIMIT_EXCEEDED',
  },
  ...persistentStore('upload:'),
  ...trustProxyValidation,
});
