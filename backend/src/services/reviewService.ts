import { AppDataSource, queryRows } from '../config/database';
import { AppError } from '../middleware/errorHandler';
import { PUBLIC_REVIEWS } from '../repositories/publicReviews';
import { UserRepository } from '../repositories/userRepository';
import { RestaurantRepository } from '../repositories/restaurantRepository';

/** Weighted overall score, rounded to 2 decimals (matches the DB column) */
export function computeOverallRating(
  food: number, service: number, cleanliness: number, price: number, atmosphere: number
): string {
  return (food * 0.35 + service * 0.2 + cleanliness * 0.2 + price * 0.15 + atmosphere * 0.1).toFixed(2);
}

export class ReviewService {
  private restaurantRepository: RestaurantRepository;
  private userRepository: UserRepository;

  constructor() {
    this.restaurantRepository = new RestaurantRepository();
    this.userRepository = new UserRepository();
  }

  /**
   * Create a review
   */
  async createReview(userId: string, restaurantId: string, data: {
    rating: number;
    comment?: string;
    foodRating?: number;
    serviceRating?: number;
    cleanlinessRating?: number;
    priceRating?: number;
    atmosphereRating?: number;
  }) {
    // Only restaurants that visitors can see
    const restaurant = await this.restaurantRepository.findByIdForManagement(restaurantId);
    if (!restaurant || restaurant.deleted_at || restaurant.status !== 'ACTIVE') {
      throw new AppError(404, 'Restaurant not found', 'RESTAURANT_NOT_FOUND');
    }

    // Owners rating their own restaurant would skew the rankings
    if (restaurant.owner_id === userId) {
      throw new AppError(403, 'You cannot review your own restaurant', 'CANNOT_REVIEW_OWN_RESTAURANT');
    }

    // Otherwise anybody could rate a restaurant many times with made-up addresses
    const author = await this.userRepository.findById(userId);
    if (!author?.email_verified) {
      throw new AppError(403, 'Confirm your email address before writing a review', 'EMAIL_NOT_VERIFIED');
    }

    // Calculate overall rating
    const foodRating = data.foodRating || data.rating;
    const serviceRating = data.serviceRating || data.rating;
    const cleanlinessRating = data.cleanlinessRating || data.rating;
    const priceRating = data.priceRating || data.rating;
    const atmosphereRating = data.atmosphereRating || data.rating;

    const overallRating = computeOverallRating(
      foodRating, serviceRating, cleanlinessRating, priceRating, atmosphereRating
    );

    try {
      const result = await AppDataSource.query(
        `INSERT INTO reviews (restaurant_id, user_id, food_rating, service_rating, cleanliness_rating, price_rating, atmosphere_rating, overall_rating, comment, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'PUBLISHED')
         RETURNING id, restaurant_id, user_id, food_rating, service_rating, cleanliness_rating, price_rating, atmosphere_rating, overall_rating, comment, verified_visit, status, created_at, updated_at`,
        [
          restaurantId,
          userId,
          foodRating,
          serviceRating,
          cleanlinessRating,
          priceRating,
          atmosphereRating,
          overallRating,
          data.comment || null,
        ]
      );

      return result[0];
    } catch (error: any) {
      // Check for unique constraint violation
      if (error.code === '23505') {
        throw new AppError(409, 'You have already reviewed this restaurant', 'REVIEW_ALREADY_EXISTS');
      }
      throw error;
    }
  }

  /**
   * Get reviews for a restaurant
   */
  async getRestaurantReviews(restaurantId: string, page: number = 1, limit: number = 20) {
    const offset = (page - 1) * limit;

    const reviews = await AppDataSource.query(
      `SELECT 
        rev.id, rev.restaurant_id,
        rev.food_rating, rev.service_rating, rev.cleanliness_rating, 
        rev.price_rating, rev.atmosphere_rating, rev.overall_rating,
        rev.comment, rev.verified_visit, rev.status, rev.created_at, rev.updated_at,
        u.id as reviewer_id, u.first_name as reviewer_first_name, u.last_name as reviewer_last_name,
        resp.id as reply_id, resp.response as reply, resp.created_at as reply_at
      FROM ${PUBLIC_REVIEWS} rev
      JOIN users u ON u.id = rev.user_id
      LEFT JOIN review_responses resp ON resp.review_id = rev.id
      WHERE rev.restaurant_id = $1
      ORDER BY rev.created_at DESC
      LIMIT $2 OFFSET $3`,
      [restaurantId, limit, offset]
    );

    // Total count
    const countResult = await AppDataSource.query(
      `SELECT COUNT(*) as total FROM ${PUBLIC_REVIEWS} rev WHERE restaurant_id = $1`,
      [restaurantId]
    );

    const total = parseInt(countResult[0]?.total || '0');

    return {
      data: reviews,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Update a review
   */
  async updateReview(reviewId: string, userId: string, userRoles: string[], data: {
    rating?: number;
    comment?: string;
    foodRating?: number;
    serviceRating?: number;
    cleanlinessRating?: number;
    priceRating?: number;
    atmosphereRating?: number;
  }) {
    // Find review
    const reviews = await AppDataSource.query(
      `SELECT * FROM reviews WHERE id = $1`,
      [reviewId]
    );
    const review = reviews[0];

    if (!review) {
      throw new AppError(404, 'Review not found', 'REVIEW_NOT_FOUND');
    }

    // Only the author can change their words and stars. Admins hide a bad review instead.
    const isOwner = review.user_id === userId;

    if (!isOwner) {
      throw new AppError(403, 'Insufficient permissions', 'INSUFFICIENT_PERMISSIONS');
    }

    if (Object.values(data).every((v) => v === undefined)) {
      throw new AppError(400, 'No valid fields to update', 'NO_FIELDS_TO_UPDATE');
    }

    // Resolve each sub-rating: explicit value > global `rating` > current value.
    // The overall score is computed here from the final values; computing it
    // inside the UPDATE would read the *old* column values.
    const pick = (specific: number | undefined, current: number) =>
      specific ?? data.rating ?? Number(current);

    const foodRating = pick(data.foodRating, review.food_rating);
    const serviceRating = pick(data.serviceRating, review.service_rating);
    const cleanlinessRating = pick(data.cleanlinessRating, review.cleanliness_rating);
    const priceRating = pick(data.priceRating, review.price_rating);
    const atmosphereRating = pick(data.atmosphereRating, review.atmosphere_rating);

    const result = await queryRows(AppDataSource,
      `UPDATE reviews
       SET food_rating = $1, service_rating = $2, cleanliness_rating = $3,
           price_rating = $4, atmosphere_rating = $5, overall_rating = $6,
           comment = $7, updated_at = CURRENT_TIMESTAMP
       WHERE id = $8
       RETURNING *`,
      [
        foodRating,
        serviceRating,
        cleanlinessRating,
        priceRating,
        atmosphereRating,
        computeOverallRating(foodRating, serviceRating, cleanlinessRating, priceRating, atmosphereRating),
        data.comment !== undefined ? data.comment : review.comment,
        reviewId,
      ]
    );

    return result[0];
  }

  /**
   * Delete a review (soft delete — set status to HIDDEN)
   */
  async deleteReview(reviewId: string, userId: string, userRoles: string[]) {
    const reviews = await AppDataSource.query(
      `SELECT * FROM reviews WHERE id = $1`,
      [reviewId]
    );
    const review = reviews[0];

    if (!review) {
      throw new AppError(404, 'Review not found', 'REVIEW_NOT_FOUND');
    }

    const isAdmin = userRoles.includes('ADMIN') || userRoles.includes('SUPER_ADMIN');
    const isOwner = review.user_id === userId;

    // The author takes back their own review for good, and can write a new one later.
    // A review that staff hid stays hidden: deleting it would let the author post it again.
    if (isOwner && !isAdmin) {
      if (review.status !== 'PUBLISHED') {
        throw new AppError(404, 'Review not found', 'REVIEW_NOT_FOUND');
      }
      await AppDataSource.query(`DELETE FROM reviews WHERE id = $1`, [reviewId]);
      return { id: reviewId };
    }

    if (!isAdmin) {
      throw new AppError(403, 'Insufficient permissions', 'INSUFFICIENT_PERMISSIONS');
    }

    const result = await queryRows(AppDataSource,
      `UPDATE reviews SET status = 'HIDDEN', updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id`,
      [reviewId]
    );

    return result[0];
  }
}