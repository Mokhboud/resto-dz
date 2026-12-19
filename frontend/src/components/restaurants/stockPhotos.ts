import type { Kind } from './DefaultPicture';

/**
 * How many stock photos there are of each kind of food:
 * public/pictures/<kind>-1.webp, <kind>-2.webp...
 * Each is 800 pixels wide, with smaller copies <kind>-1-200.webp and <kind>-1-400.webp.
 * All are free to use (CC0 or public domain). Sources: public/pictures/SOURCES.md
 */
const COUNTS: Record<Kind, number> = {
  pizza: 4, burger: 4, fish: 4, grill: 3, chicken: 3, kebab: 3, pasta: 2,
  asian: 3, sweets: 4, coffee: 4, fries: 9, couscous: 4, plate: 8,
};

/** The same restaurant always gets the same photo. Null when there is no photo of this kind. */
export function stockPhoto(kind: Kind, restaurantId: string): string | null {
  const count = COUNTS[kind];
  if (!count) return null;
  const hash = [...restaurantId].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 0);
  return `/pictures/${kind}-${(hash % count) + 1}.webp`;
}

/** Photo of each category on the home page, the most common categories first */
const CATEGORY_PHOTOS: Record<string, string> = {
  'Traditionnel Algérien': 'couscous-2',
  Pizza: 'pizza-4',
  'Fast Food': 'fries-2',
  Burger: 'burger-4',
  Grill: 'grill-2',
  Poulet: 'chicken-2',
  Familial: 'plate-1',
  Poisson: 'fish-1',
  'Fruits de mer': 'fish-4',
  Turc: 'kebab-3',
  Italien: 'pasta-1',
  Français: 'sweets-3',
  Asiatique: 'asian-3',
  Gastronomique: 'plate-5',
};

export const categoryPhoto = (nameFr: string) =>
  CATEGORY_PHOTOS[nameFr] && `/pictures/${CATEGORY_PHOTOS[nameFr]}.webp`;

/** In the order above; new categories come last */
export function sortCategories<T extends { name_fr: string }>(categories: T[]): T[] {
  const names = Object.keys(CATEGORY_PHOTOS);
  const place = ({ name_fr }: T) => (names.includes(name_fr) ? names.indexOf(name_fr) : names.length);
  return [...categories].sort((a, b) => place(a) - place(b));
}

/** The sizes of a stock photo, so that the browser loads the one that fits */
export const stockSizes = (photo: string) =>
  [200, 400].map((width) => `${photo.replace('.webp', `-${width}.webp`)} ${width}w`).join(', ') + `, ${photo} 800w`;
