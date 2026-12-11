import { Request, Response, NextFunction } from 'express';
import { logger } from '../config/logger';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public message: string,
    public errorCode: string,
    public isOperational: boolean = true
  ) {
    super(message);
    Object.setPrototypeOf(this, AppError.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
}

const SENSITIVE_KEYS = /pass(word)?|token|secret|authorization/i;

/** Copy of the request body with credentials masked, safe to write to logs */
function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, SENSITIVE_KEYS.test(k) ? '[REDACTED]' : redact(v)])
    );
  }
  return value;
}

export const errorHandler = (
  err: Error | AppError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (err instanceof AppError) {
    logger.warn({
      message: err.message,
      errorCode: err.errorCode,
      statusCode: err.statusCode,
      path: req.path,
      method: req.method,
    });

    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      errorCode: err.errorCode,
    });
  }

  // Postgres "invalid input syntax" (e.g. /restaurants/abc where a UUID is
  // expected) is a bad request, not a server error
  if ((err as any).code === '22P02') {
    return res.status(400).json({
      success: false,
      message: 'Invalid identifier or value format',
      errorCode: 'INVALID_FORMAT',
    });
  }

  // Log unexpected errors
  logger.error({
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
    body: redact(req.body),
    query: redact(req.query),
  });

  // Don't expose internal errors in production
  const message =
    process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message;

  return res.status(500).json({
    success: false,
    message,
    errorCode: 'INTERNAL_SERVER_ERROR',
  });
};