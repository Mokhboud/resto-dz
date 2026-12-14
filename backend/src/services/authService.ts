import { UserRepository } from '../repositories/userRepository';
import { AppError } from '../middleware/errorHandler';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { logger } from '../config/logger';
import crypto from 'crypto';
import xss from 'xss';
import { emailService, type EmailLanguage } from './emailService';
import { AppDataSource, queryRows } from '../config/database';

const isProduction = process.env.NODE_ENV === 'production';

/**
 * Read a JWT secret from the environment. In production a missing secret is
 * fatal: falling back to a well-known default would let anyone forge tokens.
 */
function getSecret(name: 'JWT_SECRET', devFallback: string): string {
  const value = process.env[name];
  if (value) return value;
  if (isProduction) {
    throw new Error(`${name} must be set in production`);
  }
  return devFallback;
}

export const getAccessSecret = () => getSecret('JWT_SECRET', 'dev-secret-change-me');

const REFRESH_TOKEN_TTL_DAYS = parseInt(process.env.REFRESH_TOKEN_TTL_DAYS || '7', 10);

/** Refresh tokens are stored hashed: a DB leak doesn't expose usable tokens */
const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

// Hash compared against when the email is unknown, so a login attempt takes
// the same time whether or not the account exists.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('timing-equalizer-not-a-real-password', 12);

export class AuthService {
  private userRepository: UserRepository;

  constructor() {
    this.userRepository = new UserRepository();
  }

  /**
   * Generate JWT access token
   */
  private generateAccessToken(userId: string, email: string): string {
    const secret = getAccessSecret();
    const expiresIn = process.env.JWT_EXPIRATION || '15m';
    
    return jwt.sign(
      { userId, email },
      secret,
      { expiresIn } as jwt.SignOptions
    );
  }

  /**
   * Issue a refresh token: an opaque random value whose hash is stored, so it
   * can be revoked (logout, password reset) and rotated on every use.
   */
  private async generateRefreshToken(userId: string): Promise<string> {
    const token = crypto.randomBytes(32).toString('hex');
    await AppDataSource.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, CURRENT_TIMESTAMP + ($3 || ' days')::interval)`,
      [userId, hashToken(token), String(REFRESH_TOKEN_TTL_DAYS)]
    );
    return token;
  }

  /**
   * Register a new user
   */
  async register(userData: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
    password: string;
    language?: EmailLanguage;
  }) {
    const { firstName, lastName, email, phone, password } = userData;

    // Normalize email
    const normalizedEmail = email.toLowerCase().trim();

    // Check if user already exists
    const existingUser = await this.userRepository.findByEmail(normalizedEmail);
    if (existingUser) {
      throw new AppError(409, 'Email already registered', 'EMAIL_ALREADY_EXISTS');
    }

    // Hash password
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Create user
    const user = await this.userRepository.create({
      firstName,
      lastName,
      email: normalizedEmail,
      phone: phone || null,
      passwordHash,
    });

    // Assign USER role
    await this.userRepository.assignRole(user.id, 'USER');

    // Get user roles
    const roles = await this.userRepository.getUserRoles(user.id);

    // Generate tokens
    const accessToken = this.generateAccessToken(user.id, user.email);
    const refreshToken = await this.generateRefreshToken(user.id);

    // Send verification email (non-blocking)
    this.sendVerificationEmail(user.id, userData.language).catch(err => 
      logger.error(`Failed to send verification email: ${err}`)
    );

    logger.info(`New user registered: ${user.email}`);

    return {
      user: {
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        phone: user.phone,
        profile_photo: user.profile_photo,
        status: user.status,
        email_verified: user.email_verified,
        phone_verified: user.phone_verified,
        created_at: user.created_at,
        roles,
      },
      tokens: {
        accessToken,
        refreshToken,
      },
    };
  }

    /**
   * Login user
   */
  async login(email: string, password: string) {
    const normalizedEmail = email.toLowerCase().trim();

    // Find user
    const user = await this.userRepository.findByEmail(normalizedEmail);

    // Always run bcrypt so response time doesn't reveal whether the email exists
    let isPasswordValid = await bcrypt.compare(
      password,
      user?.password_hash || DUMMY_PASSWORD_HASH
    );

    // Legacy: the input sanitizer used to HTML-escape passwords before hashing
    // ("<" -> "&lt;"). Accept that form once, then re-hash the real password.
    const legacyEscaped = xss(password);
    if (user && !isPasswordValid && legacyEscaped !== password) {
      isPasswordValid = await bcrypt.compare(legacyEscaped, user.password_hash);
      if (isPasswordValid) {
        const upgradedHash = await bcrypt.hash(password, 12);
        await AppDataSource.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [upgradedHash, user.id]);
      }
    }
    if (!user || !isPasswordValid) {
      logger.warn(`Failed login attempt for email: ${normalizedEmail}`);
      throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    // Only reveal account status to someone who knows the password
    if (user.status !== 'ACTIVE') {
      throw new AppError(403, 'Account is not active', 'ACCOUNT_INACTIVE');
    }

    // Update last_login
    await this.userRepository.updateLastLogin(user.id);

    // Log login history
    await AppDataSource.query(
      `INSERT INTO login_history (user_id, ip_address, user_agent)
       VALUES ($1, $2, $3)`,
      [user.id, 'tracked', 'login']
    ).catch(() => {
      // Silent fail — tracking should never break login
    });

    // Get user roles
    const roles = await this.userRepository.getUserRoles(user.id);

    // Generate tokens
    const accessToken = this.generateAccessToken(user.id, user.email);
    const refreshToken = await this.generateRefreshToken(user.id);

    logger.info(`User logged in: ${user.email}`);

    return {
      user: {
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        phone: user.phone,
        profile_photo: user.profile_photo,
        status: user.status,
        email_verified: user.email_verified,
        phone_verified: user.phone_verified,
        last_login: user.last_login,
        roles,
      },
      tokens: {
        accessToken,
        refreshToken,
      },
    };
  }


  /**
   * Get current user profile
   */
  async getCurrentUser(userId: string) {
    const user = await this.userRepository.findById(userId);

    if (!user) {
      throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
    }

    const roles = await this.userRepository.getUserRoles(userId);

    return {
      id: user.id,
      first_name: user.first_name,
      last_name: user.last_name,
      email: user.email,
      phone: user.phone,
      profile_photo: user.profile_photo,
      status: user.status,
      email_verified: user.email_verified,
      phone_verified: user.phone_verified,
      created_at: user.created_at,
      last_login: user.last_login,
      roles,
    };
  }

  /**
   * Verify JWT token
   */
  verifyAccessToken(token: string) {
    try {
      const decoded = jwt.verify(token, getAccessSecret()) as jwt.JwtPayload;
      // Refresh tokens issued before they became opaque were JWTs with
      // type 'refresh'; never accept one as an access token.
      if (decoded.type === 'refresh') {
        throw new Error('Refresh token used as access token');
      }
      return decoded as { userId: string; email: string };
    } catch (error) {
      throw new AppError(401, 'Invalid or expired token', 'INVALID_TOKEN');
    }
  }

  /**
   * Exchange a refresh token for a new access/refresh pair. The old refresh
   * token is consumed (deleted) atomically, so each one works only once.
   */
  async refreshTokens(refreshToken: string) {
    const rows = await queryRows(
      AppDataSource,
      `DELETE FROM refresh_tokens
       WHERE token_hash = $1 AND expires_at > CURRENT_TIMESTAMP
       RETURNING user_id`,
      [hashToken(refreshToken)]
    );
    const userId: string | undefined = rows[0]?.user_id;

    const user = userId ? await this.userRepository.findById(userId) : null;
    if (!user || user.status !== 'ACTIVE') {
      throw new AppError(401, 'Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
    }

    return {
      accessToken: this.generateAccessToken(user.id, user.email),
      refreshToken: await this.generateRefreshToken(user.id),
    };
  }

  /**
   * Revoke one refresh token (logout on this device)
   */
  async revokeRefreshToken(refreshToken: string) {
    await AppDataSource.query(`DELETE FROM refresh_tokens WHERE token_hash = $1`, [
      hashToken(refreshToken),
    ]);
  }

  /**
   * Revoke every session of a user (password reset, account suspension)
   */
  async revokeAllSessions(userId: string) {
    await AppDataSource.query(`DELETE FROM refresh_tokens WHERE user_id = $1`, [userId]);
  }

  /**
   * Generate email verification token and send email
   */
  async sendVerificationEmail(userId: string, language?: EmailLanguage) {
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    await AppDataSource.query(
      `UPDATE users SET email_verification_token = $1, email_verification_expires = $2 WHERE id = $3`,
      [token, expires, userId]
    );

    const user = await this.userRepository.findById(userId);
    if (user) {
      await emailService.sendVerificationEmail(user.email, user.first_name, token, language);
    }

    return { message: 'Verification email sent' };
  }

  /**
   * Verify email with token
   */
  async verifyEmail(token: string) {
    const result = await AppDataSource.query(
      `SELECT id, email FROM users 
       WHERE email_verification_token = $1 
         AND email_verification_expires > CURRENT_TIMESTAMP 
         AND email_verified = false`,
      [token]
    );

    const user = result[0];
    if (!user) {
      throw new AppError(400, 'Invalid or expired verification token', 'INVALID_TOKEN');
    }

    await AppDataSource.query(
      `UPDATE users SET email_verified = true, email_verification_token = NULL, email_verification_expires = NULL WHERE id = $1`,
      [user.id]
    );

    return { message: 'Email verified successfully' };
  }

  /**
   * Request password reset
   */
  async requestPasswordReset(email: string, language?: EmailLanguage) {
    const normalizedEmail = email.toLowerCase().trim();
    const user = await this.userRepository.findByEmail(normalizedEmail);

    if (!user) {
      // Don't reveal if email exists
      return { message: 'If the email exists, a reset link has been sent' };
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await AppDataSource.query(
      `UPDATE users SET reset_password_token = $1, reset_password_expires = $2 WHERE id = $3`,
      [token, expires, user.id]
    );

    // Not awaited: a slower answer would reveal that the account exists.
    // sendPasswordResetEmail logs its own failures and never rejects.
    void emailService.sendPasswordResetEmail(user.email, user.first_name, token, language);

    return { message: 'If the email exists, a reset link has been sent' };
  }

  /**
   * Reset password with token
   */
  async resetPassword(token: string, newPassword: string) {
    const result = await AppDataSource.query(
      `SELECT id FROM users 
       WHERE reset_password_token = $1 
         AND reset_password_expires > CURRENT_TIMESTAMP`,
      [token]
    );

    const user = result[0];
    if (!user) {
      throw new AppError(400, 'Invalid or expired reset token', 'INVALID_TOKEN');
    }

    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(newPassword, saltRounds);

    await AppDataSource.query(
      `UPDATE users SET password_hash = $1, reset_password_token = NULL, reset_password_expires = NULL WHERE id = $2`,
      [passwordHash, user.id]
    );

    // Whoever had the old password must not stay signed in
    await this.revokeAllSessions(user.id);

    return { message: 'Password reset successfully' };
  }
}