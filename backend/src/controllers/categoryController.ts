import { Request, Response, NextFunction } from 'express';
import { AppDataSource } from '../config/database';

export class CategoryController {
  /**
   * GET /api/categories
   */
  async getCategories(req: Request, res: Response, next: NextFunction) {
    try {
      // restaurant_count: the restaurants that visitors can see in this category
      const categories = await AppDataSource.query(
        `SELECT c.id, c.name_fr, c.name_ar, c.name_en, c.icon,
                (SELECT COUNT(*)::int FROM restaurant_categories rc
                   JOIN restaurants r ON r.id = rc.restaurant_id
                   WHERE rc.category_id = c.id AND r.status = 'ACTIVE' AND r.deleted_at IS NULL) AS restaurant_count
         FROM categories c
         WHERE c.status = 'ACTIVE'
         ORDER BY c.name_fr ASC`
      );

      res.json({
        success: true,
        data: categories,
        message: 'Categories retrieved successfully',
      });
    } catch (error) {
      next(error);
    }
  }
}