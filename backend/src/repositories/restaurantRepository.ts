import { AppDataSource, Queryable, queryRows } from '../config/database';
import { withPictures } from './restaurantPictures';
import { PUBLIC_REVIEWS } from './publicReviews';
import { nameMatch, searchCondition, searchWords, typosAvailable } from './restaurantSearch';

export interface OpeningHoursInput {
  /** 0 is Sunday */
  day_of_week: number;
  is_closed: boolean;
  open_time?: string;
  close_time?: string;
}

export interface RestaurantFilters {
  search?: string;
  wilaya_id?: number;
  category_id?: string;
  cuisine_id?: string;
  min_rating?: number;
  price_level?: number;
  verified?: boolean;
  page?: number;
  limit?: number;
  sort?: string;
}

export class RestaurantRepository {
  /**
   * Get all restaurants with filters and pagination.
   * Words with a small spelling mistake are only looked for when nothing matches exactly:
   * that is slower, and exact matches are better.
   */
  async findAll(filters: RestaurantFilters) {
    const exact = await this.findMatching(filters, false);
    if (exact.pagination.total > 0 || !searchWords(filters.search || '').length || !(await typosAvailable())) {
      return exact;
    }
    return this.findMatching(filters, true);
  }

  private async findMatching(filters: RestaurantFilters, typos: boolean) {
    const {
      search,
      wilaya_id,
      category_id,
      cuisine_id,
      min_rating,
      price_level,
      verified,
      page = 1,
      limit = 20,
      sort = 'created_at',
    } = filters;

    const offset = (page - 1) * limit;
    const words = searchWords(search || '');

    let query = `
      SELECT DISTINCT 
        r.id, r.name, r.name_ar, r.name_fr, r.slug, r.description, r.phone, r.address,
        r.latitude, r.longitude, r.price_level, r.status, r.verified, r.verification_status,
        r.created_at, r.wilaya_id,
        w.name_fr as wilaya_name, w.name_ar as wilaya_name_ar,
        COALESCE(AVG(rev.overall_rating), 0) as avg_rating,
        -- DISTINCT: the category/cuisine joins below repeat each review row
        COUNT(DISTINCT rev.id) as review_count,
        ${words.length ? nameMatch(1) : '0'} as name_match
      FROM restaurants r
      LEFT JOIN wilayas w ON r.wilaya_id = w.id
      LEFT JOIN ${PUBLIC_REVIEWS} rev ON rev.restaurant_id = r.id
      LEFT JOIN restaurant_categories rc ON rc.restaurant_id = r.id
      LEFT JOIN restaurant_cuisines rcu ON rcu.restaurant_id = r.id
      WHERE r.status = 'ACTIVE' AND r.deleted_at IS NULL
    `;

    const params: any[] = [];
    let paramIndex = 1;

    if (words.length) {
      // $1 is the whole text, for name_match above
      params.push(words.join(' '));
      paramIndex++;
      const condition = await searchCondition(words, paramIndex, typos);
      query += ` AND ${condition.sql}`;
      params.push(...condition.params);
      paramIndex += condition.params.length;
    }

    if (wilaya_id) {
      params.push(wilaya_id);
      query += ` AND r.wilaya_id = $${paramIndex}`;
      paramIndex++;
    }

    if (category_id) {
      params.push(category_id);
      query += ` AND rc.category_id = $${paramIndex}`;
      paramIndex++;
    }

    if (cuisine_id) {
      params.push(cuisine_id);
      query += ` AND rcu.cuisine_id = $${paramIndex}`;
      paramIndex++;
    }

    if (price_level) {
      params.push(price_level);
      query += ` AND r.price_level = $${paramIndex}`;
      paramIndex++;
    }

    if (verified !== undefined) {
      params.push(verified);
      query += ` AND r.verified = $${paramIndex}`;
      paramIndex++;
    }

    query += ` GROUP BY r.id, w.name_fr, w.name_ar`;

    if (min_rating) {
      params.push(min_rating);
      query += ` HAVING COALESCE(AVG(rev.overall_rating), 0) >= $${paramIndex}`;
      paramIndex++;
    }

    const sortOptions: Record<string, string> = {
      created_at: 'r.created_at DESC',
      rating: 'avg_rating DESC',
      name: 'r.name ASC',
      review_count: 'review_count DESC',
    };
    // Restaurants whose name has the searched text come first.
    // r.id breaks ties (imports share one created_at), so pages never repeat or skip rows
    query += ` ORDER BY name_match DESC, ${sortOptions[sort] || sortOptions.created_at}, r.id`;

    params.push(limit);
    query += ` LIMIT $${paramIndex}`;
    paramIndex++;

    params.push(offset);
    query += ` OFFSET $${paramIndex}`;

    const restaurants = await AppDataSource.query(query, params);

    let countQuery = `
      SELECT COUNT(DISTINCT r.id) as total
      FROM restaurants r
      LEFT JOIN restaurant_categories rc ON rc.restaurant_id = r.id
      LEFT JOIN restaurant_cuisines rcu ON rcu.restaurant_id = r.id
      WHERE r.status = 'ACTIVE' AND r.deleted_at IS NULL
    `;
    const countParams: any[] = [];
    let countParamIndex = 1;

    if (words.length) {
      const condition = await searchCondition(words, countParamIndex, typos);
      countQuery += ` AND ${condition.sql}`;
      countParams.push(...condition.params);
      countParamIndex += condition.params.length;
    }
    if (wilaya_id) {
      countParams.push(wilaya_id);
      countQuery += ` AND r.wilaya_id = $${countParamIndex}`;
      countParamIndex++;
    }
    if (category_id) {
      countParams.push(category_id);
      countQuery += ` AND rc.category_id = $${countParamIndex}`;
      countParamIndex++;
    }
    if (cuisine_id) {
      countParams.push(cuisine_id);
      countQuery += ` AND rcu.cuisine_id = $${countParamIndex}`;
      countParamIndex++;
    }
    if (price_level) {
      countParams.push(price_level);
      countQuery += ` AND r.price_level = $${countParamIndex}`;
      countParamIndex++;
    }
    if (verified !== undefined) {
      countParams.push(verified);
      countQuery += ` AND r.verified = $${countParamIndex}`;
      countParamIndex++;
    }

    const countResult = await AppDataSource.query(countQuery, countParams);
    const total = parseInt(countResult[0]?.total || '0');

    return {
      data: await withPictures(restaurants),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Find restaurant by ID with all details
   */
  async findById(id: string) {
    const restaurant = await AppDataSource.query(
      `SELECT 
        r.*,
        w.name_fr as wilaya_name, w.name_ar as wilaya_name_ar,
        COALESCE(AVG(rev.overall_rating), 0) as avg_rating,
        COUNT(rev.id) as review_count
      FROM restaurants r
      LEFT JOIN wilayas w ON r.wilaya_id = w.id
      LEFT JOIN ${PUBLIC_REVIEWS} rev ON rev.restaurant_id = r.id
      WHERE r.id = $1 AND r.status = 'ACTIVE' AND r.deleted_at IS NULL
      GROUP BY r.id, w.name_fr, w.name_ar`,
      [id]
    );

    if (!restaurant[0]) return null;

    const categories = await AppDataSource.query(
      `SELECT c.id, c.name_fr, c.name_ar, c.name_en, c.icon
       FROM categories c
       JOIN restaurant_categories rc ON rc.category_id = c.id
       WHERE rc.restaurant_id = $1`,
      [id]
    );

    const cuisines = await AppDataSource.query(
      `SELECT c.id, c.name_fr, c.name_ar, c.name_en, c.icon
       FROM cuisines c
       JOIN restaurant_cuisines rcu ON rcu.cuisine_id = c.id
       WHERE rcu.restaurant_id = $1`,
      [id]
    );

    const openingHours = await AppDataSource.query(
      `SELECT day_of_week, open_time, close_time, is_closed
       FROM opening_hours
       WHERE restaurant_id = $1
       ORDER BY day_of_week, open_time`,
      [id]
    );

    const photos = await AppDataSource.query(
      `SELECT id, url, thumbnail_url, caption, is_cover, sort_order
       FROM restaurant_photos
       WHERE restaurant_id = $1 AND status = 'ACTIVE'
       ORDER BY sort_order`,
      [id]
    );

    return {
      ...restaurant[0],
      categories,
      cuisines,
      opening_hours: openingHours,
      photos,
    };
  }

  /**
   * Find restaurants near coordinates using PostGIS
   */
  async findNearby(lat: number, lng: number, radiusKm: number = 5, limit: number = 20) {
    const restaurants = await AppDataSource.query(
      `SELECT 
        r.id, r.name, r.name_ar, r.name_fr, r.slug, r.description, r.address,
        r.latitude, r.longitude, r.price_level, r.status, r.verified, r.verification_status,
        w.name_fr as wilaya_name, w.name_ar as wilaya_name_ar,
        ST_Distance(r.location, ST_SetSRID(ST_MakePoint($1::double precision, $2::double precision), 4326)::geography) / 1000 as distance_km,
        COALESCE(AVG(rev.overall_rating), 0) as avg_rating,
        COUNT(rev.id) as review_count
      FROM restaurants r
      LEFT JOIN wilayas w ON r.wilaya_id = w.id
      LEFT JOIN ${PUBLIC_REVIEWS} rev ON rev.restaurant_id = r.id
      WHERE r.status = 'ACTIVE' AND r.deleted_at IS NULL
        AND r.location IS NOT NULL
        AND ST_DWithin(r.location, ST_SetSRID(ST_MakePoint($1::double precision, $2::double precision), 4326)::geography, $3 * 1000)
      GROUP BY r.id, w.name_fr, w.name_ar
      ORDER BY distance_km ASC
      LIMIT $4`,
      [lng, lat, radiusKm, limit]
    );

    return withPictures(restaurants);
  }

  /**
   * Create a new restaurant
   */
  async createRestaurant(data: {
    name: string;
    slug: string;
    description?: string;
    phone?: string;
    secondary_phone?: string;
    email?: string;
    website?: string;
    address?: string;
    wilaya_id?: number;
    daira_id?: number;
    commune_id?: number;
    latitude?: number;
    longitude?: number;
    price_level?: number;
    owner_id: string;
  }, db: Queryable = AppDataSource) {
    const result = await db.query(
      `INSERT INTO restaurants (name, slug, description, phone, secondary_phone, email, website, address, wilaya_id, daira_id, commune_id, latitude, longitude, price_level, status, owner_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'PENDING', $15)
       RETURNING *`,
      [
        data.name,
        data.slug,
        data.description || null,
        data.phone || null,
        data.secondary_phone || null,
        data.email || null,
        data.website || null,
        data.address || null,
        data.wilaya_id || null,
        data.daira_id || null,
        data.commune_id || null,
        data.latitude || null,
        data.longitude || null,
        data.price_level || null,
        data.owner_id,
      ]
    );

    if (data.latitude && data.longitude) {
      await db.query(
        `UPDATE restaurants SET location = ST_SetSRID(ST_MakePoint($1::double precision, $2::double precision), 4326)::geography WHERE id = $3`,
        [data.longitude, data.latitude, result[0].id]
      );
    }

    return result[0];
  }

  /**
   * Update a restaurant
   */
  async updateRestaurant(id: string, data: any) {
    const allowedFields = [
      'name', 'description', 'phone', 'secondary_phone', 'email', 'website',
      'address', 'wilaya_id', 'daira_id', 'commune_id', 'latitude', 'longitude',
      'price_level', 'status',
    ];

    const updates: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        updates.push(`${field} = $${paramIndex}`);
        params.push(data[field]);
        if (field === 'name') {
          // The imported Arabic and French names belong to the old name
          for (const translated of ['name_ar', 'name_fr']) {
            updates.push(
              `${translated} = CASE WHEN name IS DISTINCT FROM $${paramIndex}::varchar THEN NULL ELSE ${translated} END`
            );
          }
        }
        paramIndex++;
      }
    }

    if (updates.length === 0) return null;

    params.push(id);
    const query = `UPDATE restaurants SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = $${paramIndex} RETURNING *`;
    const result = await queryRows(AppDataSource, query, params);

    if (data.latitude && data.longitude) {
      await AppDataSource.query(
        `UPDATE restaurants SET location = ST_SetSRID(ST_MakePoint($1::double precision, $2::double precision), 4326)::geography WHERE id = $3`,
        [data.longitude, data.latitude, id]
      );
    }

    return result[0] || null;
  }

  /**
   * Replace all opening hours. Run inside a transaction.
   */
  async replaceOpeningHours(id: string, hours: OpeningHoursInput[], db: Queryable) {
    // Locks the restaurant so that two saves at once can't both insert their rows
    await db.query(`SELECT id FROM restaurants WHERE id = $1 FOR UPDATE`, [id]);
    await db.query(`DELETE FROM opening_hours WHERE restaurant_id = $1`, [id]);
    for (const day of hours) {
      await db.query(
        `INSERT INTO opening_hours (restaurant_id, day_of_week, open_time, close_time, is_closed)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          id,
          day.day_of_week,
          day.is_closed ? null : day.open_time,
          day.is_closed ? null : day.close_time,
          day.is_closed,
        ]
      );
    }
    return db.query(
      `SELECT day_of_week, open_time, close_time, is_closed
       FROM opening_hours WHERE restaurant_id = $1 ORDER BY day_of_week, open_time`,
      [id]
    );
  }

  /**
   * Soft delete
   */
  async softDeleteRestaurant(id: string) {
    const result = await queryRows(AppDataSource,
      `UPDATE restaurants SET status = 'DELETED', deleted_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id`,
      [id]
    );
    return result[0] || null;
  }

  /**
   * Check ownership
   */
  async isOwner(restaurantId: string, userId: string): Promise<boolean> {
    const result = await AppDataSource.query(
      `SELECT id FROM restaurants WHERE id = $1 AND owner_id = $2`,
      [restaurantId, userId]
    );
    return result.length > 0;
  }

  /**
   * Get for management (includes deleted)
   */
  async findByIdForManagement(id: string) {
    const result = await AppDataSource.query(`SELECT * FROM restaurants WHERE id = $1`, [id]);
    return result[0] || null;
  }
}