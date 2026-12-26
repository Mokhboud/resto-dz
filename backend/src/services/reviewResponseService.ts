import { AppDataSource, queryRows } from '../config/database';
import { AppError } from '../middleware/errorHandler';
import { PUBLIC_REVIEWS } from '../repositories/publicReviews';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STAFF = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'];

/**
 * The owner's public answer under a review: one per review.
 * Visitors read it as "Reply from the owner", so only the restaurant's current owner
 * writes it. Staff can only take a bad reply down.
 */
export class ReviewResponseService {
  async createResponse(userId: string, reviewId: string, responseText: string) {
    if (!UUID.test(reviewId)) throw new AppError(404, 'Review not found', 'REVIEW_NOT_FOUND');

    // Only reviews that visitors can see
    const reviews = await AppDataSource.query(
      `SELECT rev.id, rev.restaurant_id, r.owner_id
       FROM ${PUBLIC_REVIEWS} rev
       JOIN restaurants r ON r.id = rev.restaurant_id
       WHERE rev.id = $1 AND r.deleted_at IS NULL AND r.status = 'ACTIVE'`,
      [reviewId]
    );
    const review = reviews[0];
    if (!review) throw new AppError(404, 'Review not found', 'REVIEW_NOT_FOUND');

    if (review.owner_id !== userId) {
      throw new AppError(403, 'You can only respond to reviews of your own restaurant', 'INSUFFICIENT_PERMISSIONS');
    }

    try {
      const result = await AppDataSource.query(
        `INSERT INTO review_responses (review_id, restaurant_id, user_id, response)
         VALUES ($1, $2, $3, $4)
         RETURNING id, review_id, restaurant_id, user_id, response, created_at, updated_at`,
        [reviewId, review.restaurant_id, userId, responseText]
      );
      return result[0];
    } catch (error: any) {
      if (error.code === '23505') {
        throw new AppError(409, 'This review already has a response', 'RESPONSE_ALREADY_EXISTS');
      }
      throw error;
    }
  }

  /** The reply, if the user wrote it and still owns the restaurant */
  private async ownReply(responseId: string, userId: string) {
    if (!UUID.test(responseId)) throw new AppError(404, 'Response not found', 'RESPONSE_NOT_FOUND');

    const rows = await AppDataSource.query(
      `SELECT resp.id, resp.user_id, r.owner_id
       FROM review_responses resp
       JOIN restaurants r ON r.id = resp.restaurant_id
       WHERE resp.id = $1`,
      [responseId]
    );
    const reply = rows[0];
    if (!reply) throw new AppError(404, 'Response not found', 'RESPONSE_NOT_FOUND');
    return { reply, mine: reply.user_id === userId && reply.owner_id === userId };
  }

  async updateResponse(responseId: string, userId: string, responseText: string) {
    const { mine } = await this.ownReply(responseId, userId);
    if (!mine) throw new AppError(403, 'Insufficient permissions', 'INSUFFICIENT_PERMISSIONS');

    const result = await queryRows(AppDataSource,
      `UPDATE review_responses SET response = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *`,
      [responseText, responseId]
    );
    return result[0];
  }

  async deleteResponse(responseId: string, userId: string, userRoles: string[]) {
    const { mine } = await this.ownReply(responseId, userId);
    if (!mine && !userRoles.some((role) => STAFF.includes(role))) {
      throw new AppError(403, 'Insufficient permissions', 'INSUFFICIENT_PERMISSIONS');
    }

    await AppDataSource.query(`DELETE FROM review_responses WHERE id = $1`, [responseId]);
    return { id: responseId, deleted: true };
  }
}
