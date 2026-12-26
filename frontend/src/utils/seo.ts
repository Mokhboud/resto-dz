/**
 * Texts for search engines and link previews. Used by the pages and by the
 * build (restaurantPagesPlugin.ts), so it must not import anything from the browser.
 */

export const SITE_URL = 'https://naklou.onrender.com';

/**
 * Address of a restaurant page. Render only serves the page made for this restaurant
 * (restaurantPagesPlugin.ts) when the address ends with a slash.
 */
export const restaurantPath = (id: string) => `/restaurants/${id}/`;

/** Latin letters only, for addresses: "Béjaïa" gives "bejaia", "Sidi Bel Abbès" gives "sidi-bel-abbes" */
export const slugify = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Page of the restaurants of one wilaya, e.g. /wilaya/31-oran/. Only the number counts. */
export const wilayaPath = (wilaya: { id: number | string; name_fr: string }) =>
  `/wilaya/${String(wilaya.id).padStart(2, '0')}-${slugify(wilaya.name_fr)}/`;

/** Wilaya number in a /wilaya/31-oran address, or '' */
export const wilayaFromSlug = (slug?: string) => {
  const number = parseInt(slug ?? '', 10);
  return number > 0 ? String(number) : '';
};

type Translate = (key: string, values: Record<string, string>) => string;

/** Title and description of a restaurant page. The names are already in the right language. */
export function restaurantSeo(
  restaurant: { address?: string | null; name_ar?: string | null },
  name: string,
  wilaya: string,
  t: Translate
) {
  // Also findable by its Arabic name
  const arabic = restaurant.name_ar && restaurant.name_ar !== name ? ` (${restaurant.name_ar})` : '';
  const place = [restaurant.address, wilaya].filter(Boolean).join(', ');
  return {
    title: t('seo.restaurantTitle', { name, wilaya }),
    description: t('seo.restaurantText', { name: name + arabic, place }),
  };
}
