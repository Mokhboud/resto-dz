import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { AppDataSource, queryRows } from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

export const REVIEW_REPORT_REASONS = ['FAKE', 'OFFENSIVE', 'SPAM', 'PRIVATE_INFO', 'OTHER'] as const;

const reportSchema = z.object({
  reason: z.enum(REVIEW_REPORT_REASONS),
  description: z.string().trim().max(500).optional(),
});

const reviewId = z.string().uuid();

/** Wrong input is the visitor's mistake (400), and a review address that can't exist is not found (404) */
const failed = (error: unknown, next: NextFunction) => {
  if (error instanceof z.ZodError) {
    return next(new AppError(400, 'Validation error', 'VALIDATION_ERROR'));
  }
  next(error);
};

const decisionSchema = z.object({
  // HIDE takes the review off the site, KEEP leaves it: either way its reports are closed
  action: z.enum(['HIDE', 'KEEP']),
});

/**
 * Reports of reviews, kept in the `reports` table with target_type REVIEW.
 * Closed reports keep who decided and when (reviewed_by, reviewed_at).
 */
export class ReviewReportController {
  /**
   * POST /api/reviews/:id/report
   */
  async submitReport(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { reason, description } = reportSchema.parse(req.body);
      const userId = req.user!.userId;
      if (!reviewId.safeParse(req.params.id).success) throw new AppError(404, 'Review not found', 'REVIEW_NOT_FOUND');

      const [review] = await AppDataSource.query(
        `SELECT user_id FROM reviews WHERE id = $1 AND status = 'PUBLISHED'`,
        [req.params.id]
      );
      if (!review) throw new AppError(404, 'Review not found', 'REVIEW_NOT_FOUND');
      if (review.user_id === userId) {
        throw new AppError(403, 'You cannot report your own review', 'CANNOT_REPORT_OWN_REVIEW');
      }

      const [already] = await AppDataSource.query(
        `SELECT 1 FROM reports WHERE reporter_id = $1 AND target_type = 'REVIEW' AND target_id = $2 AND status = 'PENDING'`,
        [userId, req.params.id]
      );
      if (already) throw new AppError(409, 'You have already reported this review', 'DUPLICATE_REPORT');

      const [report] = await AppDataSource.query(
        `INSERT INTO reports (reporter_id, target_type, target_id, reason, description)
         VALUES ($1, 'REVIEW', $2, $3, $4)
         RETURNING id, reason, status, created_at`,
        [userId, req.params.id, reason, description || null]
      );
      res.status(201).json({ success: true, data: report, message: 'Report sent' });
    } catch (error) {
      failed(error, next);
    }
  }

  /**
   * GET /api/admin/review-reports: reviews with open reports, the most reported first
   */
  async getReported(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const reviews = await AppDataSource.query(
        `SELECT rev.id, rev.comment, rev.overall_rating, rev.status, rev.created_at,
                r.id AS restaurant_id, r.name AS restaurant_name,
                concat_ws(' ', author.first_name, author.last_name) AS author_name, author.email AS author_email,
                COUNT(rep.id)::int AS report_count,
                array_agg(DISTINCT rep.reason) AS reasons,
                array_remove(array_agg(rep.description ORDER BY rep.created_at), NULL) AS descriptions,
                MIN(rep.created_at) AS first_reported_at
         FROM reports rep
         JOIN reviews rev ON rev.id = rep.target_id
         JOIN restaurants r ON r.id = rev.restaurant_id
         JOIN users author ON author.id = rev.user_id
         WHERE rep.target_type = 'REVIEW' AND rep.status = 'PENDING'
         GROUP BY rev.id, r.id, author.id
         ORDER BY report_count DESC, first_reported_at
         LIMIT 100`
      );
      res.json({ success: true, data: reviews, message: 'Reported reviews retrieved' });
    } catch (error) {
      failed(error, next);
    }
  }

  /**
   * PUT /api/admin/review-reports/:id with { action: 'HIDE' | 'KEEP' }, :id being the review
   */
  async decide(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { action } = decisionSchema.parse(req.body);
      if (!reviewId.safeParse(req.params.id).success) throw new AppError(404, 'No open report for this review', 'REPORT_NOT_FOUND');
      const result = await AppDataSource.transaction(async (db) => {
        const closed = await queryRows(db,
          `UPDATE reports
           SET status = $1, reviewed_by = $2, reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
           WHERE target_type = 'REVIEW' AND target_id = $3 AND status = 'PENDING'
           RETURNING id`,
          [action === 'HIDE' ? 'RESOLVED' : 'DISMISSED', req.user!.userId, req.params.id]
        );
        if (!closed.length) throw new AppError(404, 'No open report for this review', 'REPORT_NOT_FOUND');
        if (action === 'HIDE') {
          await db.query(`UPDATE reviews SET status = 'HIDDEN', updated_at = CURRENT_TIMESTAMP WHERE id = $1`, [
            req.params.id,
          ]);
        }
        return { id: req.params.id, action, reports_closed: closed.length };
      });
      res.json({ success: true, data: result, message: 'Decision saved' });
    } catch (error) {
      failed(error, next);
    }
  }
}
