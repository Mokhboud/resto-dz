import { Request, Response, NextFunction } from 'express';
import { RestaurantService } from '../services/restaurantService';
import { parsePagination } from '../utils/pagination';

export class RestaurantController {
  private restaurantService: RestaurantService;

  constructor() {
    this.restaurantService = new RestaurantService();
  }

  /**
   * GET /api/restaurants
   */
  async getRestaurants(req: Request, res: Response, next: NextFunction) {
    try {
      const filters = {
        search: req.query.search as string,
        wilaya_id: req.query.wilaya_id ? parseInt(req.query.wilaya_id as string) : undefined,
        category_id: req.query.category_id as string,
        cuisine_id: req.query.cuisine_id as string,
        min_rating: req.query.min_rating ? parseFloat(req.query.min_rating as string) : undefined,
        price_level: req.query.price_level ? parseInt(req.query.price_level as string) : undefined,
        verified: req.query.verified ? req.query.verified === 'true' : undefined,
        ...parsePagination(req.query),
        sort: req.query.sort as string,
      };

      const result = await this.restaurantService.getRestaurants(filters);

      res.json({
        success: true,
        data: result.data,
        pagination: result.pagination,
        message: 'Restaurants retrieved successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/restaurants/:id
   */
  async getRestaurantById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const restaurant = await this.restaurantService.getRestaurantById(id);

      res.json({
        success: true,
        data: restaurant,
        message: 'Restaurant retrieved successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/restaurants/nearby
   */
  async getNearbyRestaurants(req: Request, res: Response, next: NextFunction) {
    try {
      const lat = parseFloat(req.query.lat as string);
      const lng = parseFloat(req.query.lng as string);
      // Clamp radius to 0.1–50 km so a single call can't scan the whole country
      const rawRadius = parseFloat(req.query.radius as string);
      const radius = Number.isFinite(rawRadius) ? Math.min(Math.max(rawRadius, 0.1), 50) : 5;
      const { limit } = parsePagination(req.query, { maxLimit: 50 });

      if (isNaN(lat) || isNaN(lng)) {
        return res.status(400).json({
          success: false,
          message: 'Valid lat and lng query parameters are required',
          errorCode: 'INVALID_COORDINATES',
        });
      }

      const restaurants = await this.restaurantService.getNearbyRestaurants(lat, lng, radius, limit);

      res.json({
        success: true,
        data: restaurants,
        message: 'Nearby restaurants retrieved successfully',
      });
    } catch (error) {
      next(error);
    }
  }
}