import { AppDataSource } from '../config/database';

/**
 * Adds what a restaurant card needs to show a picture: the cover photo, and
 * the categories that choose the drawing when there is no photo.
 */
export async function withPictures<T extends { id: string }>(restaurants: T[]) {
  if (restaurants.length === 0) return [];
  const ids = restaurants.map((restaurant) => restaurant.id);

  const [photos, categories] = await Promise.all([
    AppDataSource.query(
      `SELECT DISTINCT ON (restaurant_id) restaurant_id, COALESCE(thumbnail_url, url) AS url
       FROM restaurant_photos
       WHERE restaurant_id = ANY($1) AND status = 'ACTIVE'
       ORDER BY restaurant_id, is_cover DESC, sort_order, created_at`,
      [ids]
    ),
    AppDataSource.query(
      `SELECT rc.restaurant_id, array_agg(c.name_fr::text ORDER BY c.name_fr) AS names
       FROM restaurant_categories rc
       JOIN categories c ON c.id = rc.category_id
       WHERE rc.restaurant_id = ANY($1)
       GROUP BY rc.restaurant_id`,
      [ids]
    ),
  ]);
  const photoOf = new Map<string, string>(photos.map((row: any) => [row.restaurant_id, row.url]));
  const categoriesOf = new Map<string, string[]>(categories.map((row: any) => [row.restaurant_id, row.names]));

  return restaurants.map((restaurant) => ({
    ...restaurant,
    cover_photo: photoOf.get(restaurant.id) ?? null,
    category_names: categoriesOf.get(restaurant.id) ?? [],
  }));
}
