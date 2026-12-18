import { AppDataSource, queryRows } from '../config/database';
import { AppError } from '../middleware/errorHandler';
import { RestaurantRepository } from '../repositories/restaurantRepository';
import { getStorageProvider } from './storage';

function extractPublicId(url: string): string {
  if (url.startsWith('/uploads/')) {
    return url.split('/').pop() || '';
  }
  const match = url.match(/\/upload\/(?:v\d+\/)?(.+?)(?:\?|$)/);
  if (!match) return '';
  return match[1].replace(/\.[a-zA-Z0-9]+$/, '');
}

export class PhotoService {
  private restaurantRepository: RestaurantRepository;

  constructor() {
    this.restaurantRepository = new RestaurantRepository();
  }

  async uploadRestaurantPhoto(
    restaurantId: string,
    userId: string,
    userRoles: string[],
    file: any,
    caption?: string
  ) {
    const isAdmin = userRoles.includes('ADMIN') || userRoles.includes('SUPER_ADMIN');

    const restaurant = await this.restaurantRepository.findByIdForManagement(restaurantId);
    const isTrusted = isAdmin || restaurant?.owner_id === userId;
    if (!restaurant || restaurant.deleted_at || (!isTrusted && restaurant.status !== 'ACTIVE')) {
      throw new AppError(404, 'Restaurant not found', 'RESTAURANT_NOT_FOUND');
    }
    // Photos from visitors are only shown once an admin has accepted them
    const status = isTrusted ? 'ACTIVE' : 'PENDING';

    const storage = getStorageProvider();
    const uploaded = await storage.upload(file, 'restaurants');

    const existingPhotos = await AppDataSource.query(
      `SELECT COUNT(*) as count FROM restaurant_photos WHERE restaurant_id = $1 AND status = 'ACTIVE'`,
      [restaurantId]
    );
    const isFirstPhoto = parseInt(existingPhotos[0]?.count || '0') === 0;

    const result = await AppDataSource.query(
      `INSERT INTO restaurant_photos (restaurant_id, user_id, url, thumbnail_url, caption, is_cover, sort_order, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, restaurant_id, url, thumbnail_url, caption, is_cover, sort_order, status, created_at`,
      [
        restaurantId,
        userId,
        uploaded.url,
        uploaded.thumbnailUrl,
        caption || null,
        isFirstPhoto && isTrusted,
        parseInt(existingPhotos[0]?.count || '0'),
        status,
      ]
    );

    return result[0];
  }

  async getRestaurantPhotos(restaurantId: string) {
    const photos = await AppDataSource.query(
      `SELECT id, restaurant_id, url, thumbnail_url, caption, is_cover, sort_order, status, created_at
       FROM restaurant_photos
       WHERE restaurant_id = $1 AND status = 'ACTIVE'
       ORDER BY sort_order ASC`,
      [restaurantId]
    );
    return photos;
  }

  /** Photos from visitors that wait for approval, oldest first */
  async getPendingPhotos() {
    return AppDataSource.query(
      `SELECT p.id, p.restaurant_id, p.url, p.thumbnail_url, p.caption, p.created_at,
              r.name AS restaurant_name, u.email AS sent_by
       FROM restaurant_photos p
       JOIN restaurants r ON r.id = p.restaurant_id
       LEFT JOIN users u ON u.id = p.user_id
       WHERE p.status = 'PENDING' AND r.deleted_at IS NULL
       ORDER BY p.created_at
       LIMIT 100`
    );
  }

  /** The first photo of a restaurant becomes its cover */
  async approvePhoto(photoId: string) {
    const result = await queryRows(AppDataSource,
      `UPDATE restaurant_photos p
       SET status = 'ACTIVE',
           is_cover = NOT EXISTS (
             SELECT 1 FROM restaurant_photos o WHERE o.restaurant_id = p.restaurant_id AND o.status = 'ACTIVE'
           )
       WHERE p.id = $1 AND p.status = 'PENDING'
       RETURNING p.id, p.status, p.is_cover`,
      [photoId]
    );
    if (!result[0]) {
      throw new AppError(404, 'Photo not found', 'PHOTO_NOT_FOUND');
    }
    return result[0];
  }

  async deletePhoto(photoId: string, userId: string, userRoles: string[]) {
    const isAdmin = userRoles.includes('ADMIN') || userRoles.includes('SUPER_ADMIN');

    const photos = await AppDataSource.query(
      `SELECT * FROM restaurant_photos WHERE id = $1`,
      [photoId]
    );
    const photo = photos[0];

    if (!photo) {
      throw new AppError(404, 'Photo not found', 'PHOTO_NOT_FOUND');
    }

    const canRefuse = userRoles.includes('MODERATOR') && photo.status === 'PENDING';
    if (!isAdmin && !canRefuse && photo.user_id !== userId) {
      // Owners can also remove photos that visitors added to their restaurant
      const isOwner = await this.restaurantRepository.isOwner(photo.restaurant_id, userId);
      if (!isOwner) {
        throw new AppError(403, 'Insufficient permissions', 'INSUFFICIENT_PERMISSIONS');
      }
    }

    await AppDataSource.query(
      `UPDATE restaurant_photos SET status = 'DELETED' WHERE id = $1`,
      [photoId]
    );

    try {
      const storage = getStorageProvider();
      const publicId = extractPublicId(photo.url);
      if (publicId) {
        await storage.delete(publicId);
      }
    } catch {
      // Photo may already be gone - ignore
    }

    return { id: photoId, deleted: true };
  }

  async setCoverPhoto(photoId: string, restaurantId: string, userId: string, userRoles: string[]) {
    const isAdmin = userRoles.includes('ADMIN') || userRoles.includes('SUPER_ADMIN');

    if (!isAdmin) {
      const isOwner = await this.restaurantRepository.isOwner(restaurantId, userId);
      if (!isOwner) {
        throw new AppError(403, 'Insufficient permissions', 'INSUFFICIENT_PERMISSIONS');
      }
    }

    const result = await queryRows(AppDataSource,
      `UPDATE restaurant_photos SET is_cover = (id = $1)
       WHERE restaurant_id = $2
         AND EXISTS (SELECT 1 FROM restaurant_photos WHERE id = $1 AND restaurant_id = $2 AND status = 'ACTIVE')
       RETURNING id, is_cover`,
      [photoId, restaurantId]
    );
    const cover = result.find((photo: any) => photo.is_cover);

    if (!cover) {
      throw new AppError(404, 'Photo not found', 'PHOTO_NOT_FOUND');
    }

    return cover;
  }
}
