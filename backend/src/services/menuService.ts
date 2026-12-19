import { AppDataSource, queryRows } from '../config/database';
import { AppError } from '../middleware/errorHandler';
import { RestaurantRepository } from '../repositories/restaurantRepository';

export class MenuService {
  private restaurantRepository: RestaurantRepository;

  constructor() {
    this.restaurantRepository = new RestaurantRepository();
  }

  /**
   * Menu as its owner edits it: also has the dishes hidden from visitors
   */
  async getMenuForOwner(restaurantId: string, userId: string, userRoles: string[]) {
    await this.checkOwnership(restaurantId, userId, userRoles);
    return this.getRestaurantMenu(restaurantId, true);
  }

  /**
   * Get full menu for a restaurant
   */
  async getRestaurantMenu(restaurantId: string, includeHidden = false) {
    const categories = await AppDataSource.query(
      `SELECT id, name, name_ar, display_order, is_active
       FROM menu_categories
       WHERE restaurant_id = $1 AND (is_active = true OR $2)
       ORDER BY display_order, created_at, id`,
      [restaurantId, includeHidden]
    );

    const items = await AppDataSource.query(
      `SELECT id, category_id, name, name_ar, description, price, 
              is_available, is_popular, is_spicy, is_vegetarian, display_order
       FROM menu_items
       WHERE restaurant_id = $1 AND (is_available = true OR $2)
       ORDER BY display_order, created_at, id`,
      [restaurantId, includeHidden]
    );

    // Group items by category
    const menu = categories.map((cat: any) => ({
      ...cat,
      items: items.filter((item: any) => item.category_id === cat.id),
    }));

    return menu;
  }

  /**
   * Create menu category
   */
  async createCategory(restaurantId: string, userId: string, userRoles: string[], data: { name: string; name_ar?: string | null; display_order?: number }) {
    await this.checkOwnership(restaurantId, userId, userRoles);

    const result = await AppDataSource.query(
      `INSERT INTO menu_categories (restaurant_id, name, name_ar, display_order)
       VALUES ($1, $2, $3, COALESCE($4::int, (SELECT MAX(display_order) + 1 FROM menu_categories WHERE restaurant_id = $1), 0))
       RETURNING id, name, name_ar, display_order`,
      // Without an order, the new section goes last
      [restaurantId, data.name, data.name_ar || null, data.display_order ?? null]
    );
    return result[0];
  }

  /**
   * Create menu item
   */
  async createItem(restaurantId: string, userId: string, userRoles: string[], data: any) {
    await this.checkOwnership(restaurantId, userId, userRoles);

    // The category must belong to the same restaurant, otherwise an owner could
    // attach items to another restaurant's category.
    const category = await AppDataSource.query(
      `SELECT id FROM menu_categories WHERE id = $1 AND restaurant_id = $2`,
      [data.category_id, restaurantId]
    );
    if (!category[0]) {
      throw new AppError(404, 'Category not found', 'CATEGORY_NOT_FOUND');
    }

    const result = await AppDataSource.query(
      `INSERT INTO menu_items (restaurant_id, category_id, name, name_ar, description, price, is_available, is_popular, is_spicy, is_vegetarian, display_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
               COALESCE($11::int, (SELECT MAX(display_order) + 1 FROM menu_items WHERE category_id = $2), 0))
       RETURNING id, name, price, is_available`,
      [
        restaurantId,
        data.category_id,
        data.name,
        data.name_ar || null,
        data.description || null,
        data.price ?? null,
        data.is_available !== false,
        data.is_popular || false,
        data.is_spicy || false,
        data.is_vegetarian || false,
        data.display_order ?? null,
      ]
    );
    return result[0];
  }

  /**
   * Save the order of the categories, or of the dishes of one category
   */
  async reorder(restaurantId: string, userId: string, userRoles: string[], ids: string[], categoryId?: string) {
    await this.checkOwnership(restaurantId, userId, userRoles);

    const table = categoryId ? 'menu_items' : 'menu_categories';
    const scope = `restaurant_id = $2${categoryId ? ' AND category_id = $3' : ''}`;
    const params = [ids, restaurantId, ...(categoryId ? [categoryId] : [])];

    const found = await AppDataSource.query(`SELECT id FROM ${table} WHERE id = ANY($1::uuid[]) AND ${scope}`, params);
    if (found.length !== ids.length) {
      throw new AppError(404, 'Not found in this menu', categoryId ? 'ITEM_NOT_FOUND' : 'CATEGORY_NOT_FOUND');
    }
    await AppDataSource.query(
      `UPDATE ${table}
       SET display_order = array_position($1::uuid[], id) - 1, updated_at = CURRENT_TIMESTAMP
       WHERE id = ANY($1::uuid[]) AND ${scope}`,
      params
    );
  }

  /**
   * Update a menu category. Fields left out stay unchanged.
   */
  async updateCategory(categoryId: string, userId: string, userRoles: string[], data: any) {
    return this.update('menu_categories', 'CATEGORY_NOT_FOUND', ['name', 'name_ar'], categoryId, userId, userRoles, data);
  }

  /**
   * Update a menu item. Fields left out stay unchanged.
   */
  async updateItem(itemId: string, userId: string, userRoles: string[], data: any) {
    const fields = [
      'name', 'name_ar', 'description', 'price',
      'is_available', 'is_popular', 'is_spicy', 'is_vegetarian',
    ];
    return this.update('menu_items', 'ITEM_NOT_FOUND', fields, itemId, userId, userRoles, data);
  }

  /** The table and field names come from the code above, never from the request */
  private async update(
    table: 'menu_categories' | 'menu_items',
    notFoundCode: string,
    fields: string[],
    id: string,
    userId: string,
    userRoles: string[],
    data: any
  ) {
    const rows = await AppDataSource.query(`SELECT restaurant_id FROM ${table} WHERE id = $1`, [id]);
    if (!rows[0]) {
      throw new AppError(404, 'Not found', notFoundCode);
    }
    await this.checkOwnership(rows[0].restaurant_id, userId, userRoles);

    const changed = fields.filter((field) => data[field] !== undefined);
    if (changed.length === 0) {
      throw new AppError(400, 'No valid fields to update', 'NO_FIELDS_TO_UPDATE');
    }
    const updated = await queryRows(
      AppDataSource,
      `UPDATE ${table}
       SET ${changed.map((field, i) => `${field} = $${i + 2}`).join(', ')}, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 RETURNING *`,
      [id, ...changed.map((field) => data[field])]
    );
    return updated[0];
  }

  /**
   * Delete menu category
   */
  async deleteCategory(categoryId: string, userId: string, userRoles: string[]) {
    // Get restaurant_id from category
    const catResult = await AppDataSource.query(
      `SELECT restaurant_id FROM menu_categories WHERE id = $1`,
      [categoryId]
    );
    if (!catResult[0]) {
      throw new AppError(404, 'Category not found', 'CATEGORY_NOT_FOUND');
    }

    await this.checkOwnership(catResult[0].restaurant_id, userId, userRoles);

    await AppDataSource.query(
      `DELETE FROM menu_categories WHERE id = $1`,
      [categoryId]
    );
    return { id: categoryId, deleted: true };
  }

  /**
   * Delete menu item
   */
  async deleteItem(itemId: string, userId: string, userRoles: string[]) {
    const itemResult = await AppDataSource.query(
      `SELECT restaurant_id FROM menu_items WHERE id = $1`,
      [itemId]
    );
    if (!itemResult[0]) {
      throw new AppError(404, 'Item not found', 'ITEM_NOT_FOUND');
    }

    await this.checkOwnership(itemResult[0].restaurant_id, userId, userRoles);

    await AppDataSource.query(
      `DELETE FROM menu_items WHERE id = $1`,
      [itemId]
    );
    return { id: itemId, deleted: true };
  }

  /**
   * Check ownership or admin
   */
  private async checkOwnership(restaurantId: string, userId: string, userRoles: string[]) {
    const isAdmin = userRoles.includes('ADMIN') || userRoles.includes('SUPER_ADMIN');
    if (isAdmin) return;

    const isOwner = await this.restaurantRepository.isOwner(restaurantId, userId);
    if (!isOwner) {
      throw new AppError(403, 'You can only manage your own restaurant', 'INSUFFICIENT_PERMISSIONS');
    }
  }
}