import crypto from 'crypto';
import { RestaurantRepository, OpeningHoursInput } from '../repositories/restaurantRepository';
import { RestaurantClaimRepository } from '../repositories/restaurantClaimRepository';
import { UserRepository } from '../repositories/userRepository';
import { AppError } from '../middleware/errorHandler';
import { AppDataSource, queryRows } from '../config/database';
import { logger } from '../config/logger';
import { emailService } from './emailService';

export class RestaurantManagementService {
  private restaurantRepository: RestaurantRepository;
  private claimRepository: RestaurantClaimRepository;
  private userRepository: UserRepository;

  constructor() {
    this.restaurantRepository = new RestaurantRepository();
    this.claimRepository = new RestaurantClaimRepository();
    this.userRepository = new UserRepository();
  }

  /**
   * Generate slug from restaurant name
   */
  private generateSlug(name: string): string {
    const base = name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // strip accents: "Café" -> "Cafe"
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    // Random suffix: slugs are UNIQUE in the DB, and two restaurants can share
    // a name (or have an Arabic-only name that strips to nothing).
    const suffix = crypto.randomBytes(3).toString('hex');
    return `${base || 'restaurant'}-${suffix}`;
  }

  /**
   * Create a new restaurant
   */
  async createRestaurant(userId: string, data: any) {
    const slug = this.generateSlug(data.name);

    // Restaurant insert + owner role must succeed or fail together
    return AppDataSource.transaction(async (manager) => {
      const restaurant = await this.restaurantRepository.createRestaurant({
        name: data.name,
        slug,
        description: data.description,
        phone: data.phone,
        secondary_phone: data.secondary_phone,
        email: data.email,
        website: data.website,
        address: data.address,
        wilaya_id: data.wilaya_id,
        daira_id: data.daira_id,
        commune_id: data.commune_id,
        latitude: data.latitude,
        longitude: data.longitude,
        price_level: data.price_level,
        owner_id: userId,
      }, manager);

      // ON CONFLICT DO NOTHING makes this a no-op if the role is already assigned
      await this.userRepository.assignRole(userId, 'RESTAURANT_OWNER', manager);

      return restaurant;
    });
  }

  /**
   * Update a restaurant
   */
  async updateRestaurant(restaurantId: string, userId: string, userRoles: string[], data: any) {
    // Check if restaurant exists
    const restaurant = await this.restaurantRepository.findByIdForManagement(restaurantId);
    if (!restaurant) {
      throw new AppError(404, 'Restaurant not found', 'RESTAURANT_NOT_FOUND');
    }

    // Authorization check
    const isAdmin = userRoles.includes('ADMIN') || userRoles.includes('SUPER_ADMIN');
    const isOwner = restaurant.owner_id === userId;

    if (!isAdmin && !isOwner) {
      throw new AppError(403, 'Insufficient permissions', 'INSUFFICIENT_PERMISSIONS');
    }

    // Don't allow modifying ownership or verification through this endpoint
    const sanitizedData = { ...data };
    delete sanitizedData.owner_id;
    delete sanitizedData.verified;
    delete sanitizedData.verified_at;
    delete sanitizedData.deleted_at;

    const updated = await this.restaurantRepository.updateRestaurant(restaurantId, sanitizedData);

    if (!updated) {
      throw new AppError(400, 'No valid fields to update', 'NO_FIELDS_TO_UPDATE');
    }

    return updated;
  }

  /**
   * Replace the opening hours of a restaurant. Days left out become unknown.
   */
  async updateOpeningHours(restaurantId: string, userId: string, userRoles: string[], hours: OpeningHoursInput[]) {
    const restaurant = await this.restaurantRepository.findByIdForManagement(restaurantId);
    if (!restaurant || restaurant.deleted_at) {
      throw new AppError(404, 'Restaurant not found', 'RESTAURANT_NOT_FOUND');
    }

    const isAdmin = userRoles.includes('ADMIN') || userRoles.includes('SUPER_ADMIN');
    if (!isAdmin && restaurant.owner_id !== userId) {
      throw new AppError(403, 'Insufficient permissions', 'INSUFFICIENT_PERMISSIONS');
    }

    return AppDataSource.transaction((manager) =>
      this.restaurantRepository.replaceOpeningHours(restaurantId, hours, manager)
    );
  }

  /**
   * Soft delete a restaurant
   */
  async softDeleteRestaurant(restaurantId: string, userRoles: string[]) {
    const isAdmin = userRoles.includes('ADMIN') || userRoles.includes('SUPER_ADMIN');
    if (!isAdmin) {
      throw new AppError(403, 'Insufficient permissions', 'INSUFFICIENT_PERMISSIONS');
    }

    const result = await this.restaurantRepository.softDeleteRestaurant(restaurantId);

    if (!result) {
      throw new AppError(404, 'Restaurant not found', 'RESTAURANT_NOT_FOUND');
    }

    return result;
  }

  /**
   * Submit a restaurant claim
   */
  async submitClaim(userId: string, restaurantId: string, data: any) {
    // Check if restaurant exists
    const restaurant = await this.restaurantRepository.findByIdForManagement(restaurantId);
    if (!restaurant) {
      throw new AppError(404, 'Restaurant not found', 'RESTAURANT_NOT_FOUND');
    }

    // Check if user already owns this restaurant
    if (restaurant.owner_id === userId) {
      throw new AppError(400, 'You already own this restaurant', 'ALREADY_OWNER');
    }

    // Check for duplicate active claim
    const hasActiveClaim = await this.claimRepository.hasActiveClaim(restaurantId, userId);
    if (hasActiveClaim) {
      throw new AppError(409, 'You already have a pending claim for this restaurant', 'DUPLICATE_CLAIM');
    }

    // Create claim
    const claim = await this.claimRepository.create({
      restaurantId,
      userId,
      phone: data.phone,
      notes: data.notes,
      proofDocument: data.proofDocument,
      language: data.language,
    });

    return claim;
  }

  /**
   * Get all claims (admin)
   */
  async getAllClaims(page: number, limit: number, status?: string) {
    return this.claimRepository.findAll(page, limit, status);
  }

  /**
   * Approve a claim (admin)
   */
  async approveClaim(claimId: string, adminUserId: string) {
    const claim = await this.claimRepository.findById(claimId);
    if (!claim) {
      throw new AppError(404, 'Claim not found', 'CLAIM_NOT_FOUND');
    }

    if (claim.status !== 'PENDING') {
      throw new AppError(400, 'Claim has already been processed', 'CLAIM_ALREADY_PROCESSED');
    }

    // Don't silently take a restaurant away from a real owner. Restaurants
    // imported or seeded by an admin have that admin as a placeholder owner,
    // and those can still be claimed.
    const restaurant = await this.restaurantRepository.findByIdForManagement(claim.restaurant_id);
    const currentOwnerId: string | null = restaurant?.owner_id ?? null;
    const ownerRoles = currentOwnerId ? await this.userRepository.getUserRoles(currentOwnerId) : [];
    const ownerIsPlaceholder = ownerRoles.includes('ADMIN') || ownerRoles.includes('SUPER_ADMIN');
    if (currentOwnerId && currentOwnerId !== claim.user_id && !ownerIsPlaceholder) {
      throw new AppError(
        409,
        'This restaurant already has an owner. Remove the current owner before approving another claim.',
        'RESTAURANT_ALREADY_OWNED'
      );
    }

    const rivals = await AppDataSource.transaction(async (manager) => {
      await this.claimRepository.updateStatus(claimId, 'APPROVED', adminUserId, manager);

      // Other pending claims for the same restaurant can no longer succeed
      const rejected = await queryRows(
        manager,
        `UPDATE restaurant_claims
         SET status = 'REJECTED', reviewed_by = $1, reviewed_at = CURRENT_TIMESTAMP
         WHERE restaurant_id = $2 AND id <> $3 AND status = 'PENDING'
         RETURNING id`,
        [adminUserId, claim.restaurant_id, claimId]
      );

      await manager.query(
        `UPDATE restaurants
         SET owner_id = $1, verified = true, verified_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP,
             verification_status = CASE WHEN verification_status = 'VERIFIED' THEN 'VERIFIED' ELSE 'CLAIMED' END
         WHERE id = $2`,
        [claim.user_id, claim.restaurant_id]
      );

      await this.userRepository.assignRole(claim.user_id, 'RESTAURANT_OWNER', manager);
      return rejected.map((row: any) => row.id as string);
    });

    void this.emailClaimAnswers([claimId, ...rivals]);

    return { claimId, status: 'APPROVED' };
  }

  /** Not awaited by the callers: a slow mail server must not hold up the admin */
  private async emailClaimAnswers(claimIds: string[]) {
    try {
      for (const claim of await this.claimRepository.findForEmail(claimIds)) {
        await emailService.sendClaimAnswerEmail(
          claim.email,
          claim.first_name,
          { id: claim.restaurant_id, name: claim.restaurant_name },
          claim.status === 'APPROVED',
          claim.language ?? undefined
        );
      }
    } catch (error) {
      logger.error(`Failed to send the answer to an ownership request: ${error}`);
    }
  }

  /**
   * Reject a claim (admin)
   */
  async rejectClaim(claimId: string, adminUserId: string) {
    const claim = await this.claimRepository.findById(claimId);
    if (!claim) {
      throw new AppError(404, 'Claim not found', 'CLAIM_NOT_FOUND');
    }

    if (claim.status !== 'PENDING') {
      throw new AppError(400, 'Claim has already been processed', 'CLAIM_ALREADY_PROCESSED');
    }

    const updated = await this.claimRepository.updateStatus(claimId, 'REJECTED', adminUserId);
    void this.emailClaimAnswers([claimId]);

    return updated;
  }
}