import { Request, Response, NextFunction } from 'express';
import { MenuService } from '../services/menuService';
import { AuthRequest } from '../middleware/auth';
import { z } from 'zod';

const categorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  name_ar: z.string().max(100).nullable().optional(),
  display_order: z.number().int().optional(),
});

const itemSchema = z.object({
  name: z.string().trim().min(1).max(200),
  name_ar: z.string().max(200).nullable().optional(),
  description: z.string().max(1000).nullable().optional(),
  price: z.number().min(0).max(9999999.99).nullable().optional(),
  is_available: z.boolean().optional(),
  is_popular: z.boolean().optional(),
  is_spicy: z.boolean().optional(),
  is_vegetarian: z.boolean().optional(),
  display_order: z.number().int().optional(),
});

const orderSchema = z.object({
  // With a category: the order of its dishes. Without: the order of the categories.
  category_id: z.string().uuid().optional(),
  ids: z
    .array(z.string().uuid())
    .min(1)
    .max(500)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Each id can be given only once' }),
});

export class MenuController {
  private menuService: MenuService;

  constructor() {
    this.menuService = new MenuService();
  }

  /**
   * GET /api/restaurants/:id/menu — Public
   */
  async getMenu(req: Request, res: Response, next: NextFunction) {
    try {
      const menu = await this.menuService.getRestaurantMenu(req.params.id);
      res.json({
        success: true,
        data: menu,
        message: 'Menu retrieved successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/restaurants/:id/menu/categories — Owner only
   */
  async createCategory(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const validated = categorySchema.parse(req.body);
      const userId = req.user?.userId;
      const userRoles = req.user?.roles || [];

      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required', errorCode: 'AUTHENTICATION_REQUIRED' });
      }

      const category = await this.menuService.createCategory(req.params.id, userId, userRoles, validated);
      res.status(201).json({ success: true, data: category, message: 'Category created' });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ success: false, message: 'Validation error', errorCode: 'VALIDATION_ERROR', details: error.errors });
      }
      next(error);
    }
  }

  /**
   * POST /api/restaurants/:id/menu/items — Owner only
   */
  async createItem(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const validated = itemSchema.extend({ category_id: z.string().uuid() }).parse(req.body);
      const userId = req.user?.userId;
      const userRoles = req.user?.roles || [];

      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required', errorCode: 'AUTHENTICATION_REQUIRED' });
      }

      const item = await this.menuService.createItem(req.params.id, userId, userRoles, validated);
      res.status(201).json({ success: true, data: item, message: 'Item created' });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ success: false, message: 'Validation error', errorCode: 'VALIDATION_ERROR', details: error.errors });
      }
      next(error);
    }
  }

  /**
   * GET /api/owner/restaurants/:id/menu — Owner only
   */
  async getMenuForOwner(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const menu = await this.menuService.getMenuForOwner(req.params.id, req.user!.userId, req.user!.roles || []);
      res.json({ success: true, data: menu, message: 'Menu retrieved successfully' });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/owner/restaurants/:id/menu/order — Owner only
   */
  async reorder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { ids, category_id } = orderSchema.parse(req.body);
      await this.menuService.reorder(req.params.id, req.user!.userId, req.user!.roles || [], ids, category_id);
      res.json({ success: true, data: { ids }, message: 'Menu order updated' });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ success: false, message: 'Validation error', errorCode: 'VALIDATION_ERROR', details: error.errors });
      }
      next(error);
    }
  }

  /**
   * PUT /api/menu/categories/:id — Owner only
   */
  async updateCategory(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const validated = categorySchema.partial().parse(req.body);
      const category = await this.menuService.updateCategory(req.params.id, req.user!.userId, req.user!.roles || [], validated);
      res.json({ success: true, data: category, message: 'Category updated' });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ success: false, message: 'Validation error', errorCode: 'VALIDATION_ERROR', details: error.errors });
      }
      next(error);
    }
  }

  /**
   * PUT /api/menu/items/:id — Owner only
   */
  async updateItem(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const validated = itemSchema.partial().parse(req.body);
      const item = await this.menuService.updateItem(req.params.id, req.user!.userId, req.user!.roles || [], validated);
      res.json({ success: true, data: item, message: 'Item updated' });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ success: false, message: 'Validation error', errorCode: 'VALIDATION_ERROR', details: error.errors });
      }
      next(error);
    }
  }

  /**
   * DELETE /api/menu/categories/:id — Owner only
   */
  async deleteCategory(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      const userRoles = req.user?.roles || [];
      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required', errorCode: 'AUTHENTICATION_REQUIRED' });
      }
      const result = await this.menuService.deleteCategory(req.params.id, userId, userRoles);
      res.json({ success: true, data: result, message: 'Category deleted' });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/menu/items/:id — Owner only
   */
  async deleteItem(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      const userRoles = req.user?.roles || [];
      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required', errorCode: 'AUTHENTICATION_REQUIRED' });
      }
      const result = await this.menuService.deleteItem(req.params.id, userId, userRoles);
      res.json({ success: true, data: result, message: 'Item deleted' });
    } catch (error) {
      next(error);
    }
  }
}