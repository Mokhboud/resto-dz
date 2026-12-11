import { Request, Response, NextFunction } from 'express';
import { parsePagination } from '../utils/pagination';
import { AppDataSource } from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { z } from 'zod';

export class FeedbackController {
  /**
   * POST /api/feedback — Submit feedback (public)
   */
  async submitFeedback(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const schema = z.object({
        feedbackType: z.enum(['BUG', 'FEATURE_REQUEST', 'PROBLEM', 'GENERAL']),
        message: z.string().trim().min(1).max(2000),
        rating: z.number().int().min(1).max(5).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          message: 'Validation error',
          errorCode: 'VALIDATION_ERROR',
          details: parsed.error.errors,
        });
      }
      const { feedbackType, message, rating } = parsed.data;
      const userId = req.user?.userId || null;

      const result = await AppDataSource.query(
        `INSERT INTO feedback (user_id, feedback_type, message, rating)
         VALUES ($1, $2, $3, $4)
         RETURNING id, feedback_type, message, rating, created_at`,
        [userId, feedbackType, message, rating || null]
      );

      res.status(201).json({
        success: true,
        data: result[0],
        message: 'Feedback submitted successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/admin/feedback — List all feedback (admin only)
   */
  async getFeedback(req: Request, res: Response, next: NextFunction) {
    try {
      const { page, limit } = parsePagination(req.query, { defaultLimit: 50 });
      const offset = (page - 1) * limit;

      const feedback = await AppDataSource.query(
        `SELECT f.id, f.feedback_type, f.message, f.rating, f.created_at,
                u.email, u.first_name, u.last_name
         FROM feedback f
         LEFT JOIN users u ON u.id = f.user_id
         ORDER BY f.created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset]
      );

      const countResult = await AppDataSource.query(`SELECT COUNT(*) as total FROM feedback`);
      const total = parseInt(countResult[0]?.total || '0');

      res.json({
        success: true,
        data: feedback,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        message: 'Feedback retrieved',
      });
    } catch (error) {
      next(error);
    }
  }
}