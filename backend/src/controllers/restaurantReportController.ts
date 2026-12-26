import { Request, Response, NextFunction } from 'express';
import { AppDataSource } from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { z } from 'zod';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reports that, once confirmed, mean visitors should not see the restaurant any more */
const HIDE_REASONS = ['CLOSED', 'NOT_EXISTS', 'DUPLICATE'];

/** An Algerian number: 05 55 12 34 56, 021 23 45 67, +213 555 12 34 56. Kept as 0XXXXXXXXX. */
const algerianPhone = z
  .string()
  .transform((text) => text.replace(/[\s.\-()]/g, ''))
  .refine((digits) => /^(\+213|00213|0)[2-9]\d{7,8}$/.test(digits), { message: 'Invalid phone' })
  .transform((digits) => digits.replace(/^(\+213|00213)/, '0'));

const reportSchema = z
  .object({
    reason: z.enum(['CLOSED', 'NOT_EXISTS', 'WRONG_ADDRESS', 'WRONG_LOCATION', 'WRONG_PHONE', 'WRONG_INFO', 'DUPLICATE', 'OTHER']),
    description: z.string().trim().max(500).optional(),
    // The right value, when the visitor knows it
    phone: algerianPhone.optional(),
    address: z.string().trim().min(5).max(255).optional(),
    // Taken by the phone's GPS while the visitor stands at the restaurant; Algeria only
    latitude: z.number().min(18).max(38).optional(),
    longitude: z.number().min(-9).max(12).optional(),
  })
  .refine((data) => (data.latitude === undefined) === (data.longitude === undefined), {
    message: 'Latitude and longitude go together',
    path: ['latitude'],
  });

export class RestaurantReportController {
  /**
   * POST /api/restaurants/:id/report — anybody can tell what is wrong, and give the right value
   */
  async submitReport(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const validated = reportSchema.parse(req.body);
      const userId = req.user?.userId || null;
      const restaurantId = req.params.id;

      const exists = UUID.test(restaurantId)
        ? await AppDataSource.query(
            `SELECT id FROM restaurants WHERE id = $1 AND status = 'ACTIVE' AND deleted_at IS NULL`,
            [restaurantId]
          )
        : [];
      if (!exists[0]) {
        return res.status(404).json({ success: false, message: 'Restaurant not found', errorCode: 'NOT_FOUND' });
      }

      const suggestion = {
        ...(validated.phone && { phone: validated.phone }),
        ...(validated.address && { address: validated.address }),
        ...(validated.latitude !== undefined && { latitude: validated.latitude, longitude: validated.longitude }),
      };

      const result = await AppDataSource.query(
        `INSERT INTO reports (reporter_id, target_type, target_id, reason, description, suggestion)
         VALUES ($1, 'RESTAURANT', $2, $3, $4, $5)
         RETURNING id, reason, status, created_at`,
        [
          userId,
          restaurantId,
          validated.reason,
          validated.description || null,
          Object.keys(suggestion).length ? JSON.stringify(suggestion) : null,
        ]
      );

      res.status(201).json({
        success: true,
        data: result[0],
        message: 'Report submitted. Thank you for helping us improve!',
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ success: false, message: 'Validation error', errorCode: 'VALIDATION_ERROR', details: error.errors });
      }
      next(error);
    }
  }

  /**
   * GET /api/admin/restaurant-reports — open reports first, with what the restaurant shows now
   */
  async getReports(req: Request, res: Response, next: NextFunction) {
    try {
      const reports = await AppDataSource.query(
        `SELECT rep.id, rep.reason, rep.description, rep.status, rep.created_at, rep.suggestion,
                r.id as restaurant_id, r.name as restaurant_name, r.status as restaurant_status,
                r.phone as current_phone, r.address as current_address,
                r.latitude as current_latitude, r.longitude as current_longitude,
                u.email as reporter_email
         FROM reports rep
         LEFT JOIN restaurants r ON r.id = rep.target_id
         LEFT JOIN users u ON u.id = rep.reporter_id
         WHERE rep.target_type = 'RESTAURANT'
         ORDER BY (rep.status IN ('RESOLVED', 'DISMISSED')), rep.created_at DESC
         LIMIT 100`
      );

      res.json({
        success: true,
        data: reports,
        message: 'Reports retrieved',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/admin/restaurant-reports/:id/apply — staff confirm the report: the restaurant
   * gets the right phone, address or place, or is hidden when it is closed. Nothing is deleted.
   */
  async applyReport(req: AuthRequest, res: Response, next: NextFunction) {
    const reportId = req.params.id;
    if (!UUID.test(reportId)) {
      return res.status(404).json({ success: false, message: 'Report not found', errorCode: 'REPORT_NOT_FOUND' });
    }

    const queryRunner = AppDataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const rows = await queryRunner.query(
        `SELECT id, target_id, reason, suggestion, status FROM reports
         WHERE id = $1 AND target_type = 'RESTAURANT' FOR UPDATE`,
        [reportId]
      );
      const report = rows[0];
      if (!report) {
        await queryRunner.rollbackTransaction();
        return res.status(404).json({ success: false, message: 'Report not found', errorCode: 'REPORT_NOT_FOUND' });
      }
      if (['RESOLVED', 'DISMISSED'].includes(report.status)) {
        await queryRunner.rollbackTransaction();
        return res.status(409).json({ success: false, message: 'Report already handled', errorCode: 'REPORT_ALREADY_HANDLED' });
      }

      const suggestion = report.suggestion || {};
      const changes: string[] = [];
      const values: unknown[] = [];
      const set = (sql: string, value?: unknown) => {
        if (value === undefined) {
          changes.push(sql);
        } else {
          values.push(value);
          changes.push(sql.replace('?', `$${values.length}`));
        }
      };
      if (suggestion.phone) {
        set('phone = ?', suggestion.phone);
        set('phone_checked_at = CURRENT_TIMESTAMP');
      }
      if (suggestion.address) set('address = ?', suggestion.address);
      if (suggestion.latitude !== undefined && suggestion.longitude !== undefined) {
        set('latitude = ?', suggestion.latitude);
        set('longitude = ?', suggestion.longitude);
      }
      const hide = !changes.length && HIDE_REASONS.includes(report.reason);
      if (hide) set(`status = 'SUSPENDED'`);

      if (!changes.length) {
        await queryRunner.rollbackTransaction();
        return res.status(400).json({ success: false, message: 'Nothing to apply', errorCode: 'NOTHING_TO_APPLY' });
      }

      values.push(report.target_id);
      await queryRunner.query(
        `UPDATE restaurants SET ${changes.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = $${values.length}`,
        values
      );
      await queryRunner.query(
        `UPDATE reports SET status = 'RESOLVED', reviewed_by = $2, reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [reportId, req.user?.userId ?? null]
      );
      await queryRunner.commitTransaction();

      res.json({ success: true, data: { id: reportId, hidden: hide }, message: 'Correction applied' });
    } catch (error) {
      await queryRunner.rollbackTransaction().catch(() => {});
      next(error);
    } finally {
      await queryRunner.release();
    }
  }
}
