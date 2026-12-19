import type { Kind } from './DefaultPicture';

/**
 * How many stock photos there are of each kind of food:
 * public/pictures/<kind>-1.webp, <kind>-2.webp...
 * All are free to use (CC0 or public domain). Sources: public/pictures/SOURCES.md
 */
const COUNTS: Record<Kind, number> = {
  pizza: 4, burger: 4, fish: 4, grill: 4, chicken: 3, kebab: 3, pasta: 3,
  asian: 3, sweets: 4, coffee: 4, fries: 9, couscous: 4, plate: 8,
};

/** The same restaurant always gets the same photo. Null when there is no photo of this kind. */
export function stockPhoto(kind: Kind, restaurantId: string): string | null {
  const count = COUNTS[kind];
  if (!count) return null;
  const hash = [...restaurantId].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 0);
  return `/pictures/${kind}-${(hash % count) + 1}.webp`;
}
