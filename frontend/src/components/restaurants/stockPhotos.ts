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

/** Main colour of each stock photo, shown while it loads instead of an empty box */
const COLORS: Record<string, string> = {
  'asian-1': '#b2a794',
  'asian-2': '#a89376',
  'asian-3': '#c0c1aa',
  'burger-1': '#8e837b',
  'burger-2': '#856159',
  'burger-3': '#a49083',
  'burger-4': '#8a776a',
  'chicken-1': '#8d6841',
  'chicken-2': '#7c471d',
  'chicken-3': '#948168',
  'coffee-1': '#4b4a42',
  'coffee-2': '#5f5e52',
  'coffee-3': '#5f6952',
  'coffee-4': '#695646',
  'couscous-1': '#827258',
  'couscous-2': '#b76143',
  'couscous-3': '#8e6948',
  'couscous-4': '#9b7b53',
  'fish-1': '#71665a',
  'fish-2': '#7e705e',
  'fish-3': '#554732',
  'fish-4': '#6c6e6b',
  'fries-1': '#5d5558',
  'fries-2': '#ae967f',
  'fries-3': '#523729',
  'fries-4': '#9a8772',
  'fries-5': '#916d41',
  'fries-6': '#9e7b5b',
  'fries-7': '#988674',
  'fries-8': '#514539',
  'fries-9': '#979a96',
  'grill-1': '#4e4030',
  'grill-2': '#a67451',
  'grill-3': '#9b886c',
  'kebab-1': '#9b7c67',
  'kebab-2': '#926e47',
  'kebab-3': '#b7966a',
  'pasta-1': '#a8977d',
  'pasta-2': '#c1b995',
  'pizza-1': '#8a7e64',
  'pizza-2': '#ad8574',
  'pizza-3': '#b3aa85',
  'pizza-4': '#aa864c',
  'plate-1': '#b0a995',
  'plate-2': '#cea67a',
  'plate-3': '#6b6366',
  'plate-4': '#8e8a7a',
  'plate-5': '#817971',
  'plate-6': '#827e6b',
  'plate-7': '#949383',
  'plate-8': '#6a4e43',
  'sweets-1': '#8d7d80',
  'sweets-2': '#736a64',
  'sweets-3': '#867c77',
  'sweets-4': '#5d5749',
};

/** Main colour of a stock photo, from its address. Undefined for other photos. */
export const stockColor = (photo: string): string | undefined =>
  COLORS[photo.replace(/^\/pictures\//, '').replace(/\.webp$/, '')];

/** The sizes of a stock photo, so that the browser loads the one that fits */
export const stockSizes = (photo: string) =>
  [200, 400].map((width) => `${photo.replace('.webp', `-${width}.webp`)} ${width}w`).join(', ') + `, ${photo} 800w`;
