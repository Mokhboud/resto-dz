/**
 * The reviews everyone sees, and the only ones that count in averages and in the
 * ranking. Use it in place of the `reviews` table: `LEFT JOIN ${PUBLIC_REVIEWS} rev ON ...`.
 *
 * Left out: hidden reviews, reviews by suspended accounts, and a review written by
 * somebody who later became the owner of the restaurant.
 */
export const PUBLIC_REVIEWS = `(
  SELECT published.*
  FROM reviews published
  JOIN users author ON author.id = published.user_id AND author.status = 'ACTIVE'
  JOIN restaurants reviewed ON reviewed.id = published.restaurant_id
  WHERE published.status = 'PUBLISHED'
    AND reviewed.owner_id IS DISTINCT FROM published.user_id
)`;
