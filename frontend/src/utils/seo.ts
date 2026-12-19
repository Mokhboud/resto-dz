/**
 * Texts for search engines and link previews. Used by the pages and by the
 * build (restaurantPagesPlugin.ts), so it must not import anything from the browser.
 */

export const SITE_URL = 'https://resto-dz-frontend.onrender.com';

/**
 * Address of a restaurant page. Render only serves the page made for this restaurant
 * (restaurantPagesPlugin.ts) when the address ends with a slash.
 */
export const restaurantPath = (id: string) => `/restaurants/${id}/`;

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
