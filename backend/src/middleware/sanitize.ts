import { Request, Response, NextFunction } from 'express';
import xss from 'xss';

/**
 * Sanitize all text inputs to prevent XSS attacks
 */
export const sanitizeInput = (req: Request, res: Response, next: NextFunction) => {
  // Sanitize body
  if (req.body) {
    req.body = sanitizeObject(req.body);
  }

  // Sanitize query params
  if (req.query) {
    req.query = sanitizeObject(req.query) as any;
  }

  next();
};

const CREDENTIAL_KEYS = new Set(['password', 'newPassword', 'currentPassword', 'token', 'refreshToken']);

/**
 * Recursively sanitize an object's string values
 */
function sanitizeObject(obj: any): any {
  if (typeof obj === 'string') {
    return xss(obj);
  }

  if (Array.isArray(obj)) {
    return obj.map(item => sanitizeObject(item));
  }

  if (obj && typeof obj === 'object') {
    const sanitized: any = {};
    for (const [key, value] of Object.entries(obj)) {
      // Never rewrite credentials: escaping would silently change the password
      // that gets hashed (e.g. "a<b" became "a&lt;b") and break opaque tokens.
      sanitized[key] = CREDENTIAL_KEYS.has(key) ? value : sanitizeObject(value);
    }
    return sanitized;
  }

  return obj;
}