import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { translations } from './src/i18n/translations.ts';
import { restaurantName, wilayaName } from './src/utils/localize.ts';
import { SITE_URL, restaurantPath, restaurantSeo, wilayaPath } from './src/utils/seo.ts';

const API = process.env.SEO_API_URL || 'https://resto-dz-backend.onrender.com/api';
const PAGES = ['/', '/restaurants', '/ranking'];

const texts = translations.fr.translation as Record<string, string>;
const t = (key: string, values: Record<string, string> = {}) =>
  texts[key].replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? '');

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function getPage(page: number) {
  for (let attempt = 1; ; attempt++) {
    try {
      // The free server may need a minute to wake up
      const response = await fetch(`${API}/restaurants?limit=100&page=${page}`, { signal: AbortSignal.timeout(90_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return (await response.json()) as { data: any[]; pagination: { totalPages: number } };
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 5_000 * attempt));
    }
  }
}

async function getWilayas(): Promise<any[]> {
  const response = await fetch(`${API}/wilayas`, { signal: AbortSignal.timeout(90_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return ((await response.json()) as { data: any[] }).data;
}

async function getRestaurants() {
  const first = await getPage(1);
  const found = new Map<string, any>(first.data.map((r) => [r.id, r]));
  for (let page = 2; page <= first.pagination.totalPages; page += 4) {
    const numbers = [0, 1, 2, 3].map((i) => page + i).filter((n) => n <= first.pagination.totalPages);
    for (const { data } of await Promise.all(numbers.map(getPage))) data.forEach((r) => found.set(r.id, r));
  }
  return [...found.values()];
}

export interface Head {
  title: string;
  description: string;
  url: string;
  image?: string;
  data?: object;
}

/** Replaces the title and description of index.html */
export function withHead(html: string, { title, description, url, image, data }: Head) {
  const set = (text: string, pattern: RegExp, value: string) => {
    if (!pattern.test(text)) throw new Error(`index.html has no ${pattern}`);
    return text.replace(pattern, (_, before: string, after: string) => before + escape(value) + after);
  };
  let page = set(html, /(<title>)[^<]*(<\/title>)/, title);
  page = set(page, /(<meta name="description" content=")[^"]*(")/, description);
  page = set(page, /(<meta property="og:title" content=")[^"]*(")/, title);
  page = set(page, /(<meta property="og:description" content=")[^"]*(")/, description);
  page = set(page, /(<meta property="og:url" content=")[^"]*(")/, url);
  if (image) {
    page = set(page, /(<meta property="og:image" content=")[^"]*(")/, image);
    // The size in index.html is that of the default image
    page = page.replace(/\s*<meta property="og:image:(width|height)"[^>]*>/g, '');
  }
  const extra =
    `<link rel="canonical" href="${escape(url)}" />` +
    (data ? `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>` : '');
  return page.replace('</head>', () => `${extra}</head>`);
}

/** Page of the restaurants of one wilaya */
export function wilayaHead(wilaya: any, count: number): Head {
  const values = { wilaya: wilaya.name_fr, count: String(count) };
  const url = SITE_URL + wilayaPath(wilaya);
  return {
    title: t('seo.wilayaTitle', values),
    description: t('seo.wilayaText', values),
    url,
    data: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: t('seo.wilayaHeading', values),
      url,
      breadcrumb: breadcrumb([['Naklou', SITE_URL + '/'], [wilaya.name_fr, url]]),
    },
  };
}

/** "Naklou › Oran › Restaurant" under the result on Google */
const breadcrumb = (steps: [string, string][]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: steps.map(([name, item], index) => ({ '@type': 'ListItem', position: index + 1, name, item })),
});

export function restaurantHead(restaurant: any, wilayaUrl?: string): Head {
  const name = restaurantName(restaurant, 'fr');
  const wilaya = wilayaName(restaurant, 'fr');
  const url = SITE_URL + restaurantPath(restaurant.id);
  const image = /^https:\/\//.test(restaurant.cover_photo ?? '') ? restaurant.cover_photo : undefined;
  const place = restaurantPlace(restaurant, name, wilaya, url, image);
  return {
    ...restaurantSeo(restaurant, name, wilaya, t),
    url,
    image,
    data: {
      '@context': 'https://schema.org',
      '@graph': [
        place,
        ...(wilayaUrl && wilaya ? [breadcrumb([['Naklou', SITE_URL + '/'], [wilaya, wilayaUrl], [name, url]])] : []),
      ],
    },
  };
}

function restaurantPlace(restaurant: any, name: string, wilaya: string, url: string, image?: string) {
  const reviews = Number(restaurant.review_count);
  const cuisines: string[] = (restaurant.category_names ?? []).filter(Boolean);
  return {
    '@type': 'Restaurant',
    name,
    url,
    ...(restaurant.name_ar && restaurant.name_ar !== name && { alternateName: restaurant.name_ar }),
    ...(image && { image }),
    address: {
      '@type': 'PostalAddress',
      ...(restaurant.address && { streetAddress: restaurant.address }),
      addressRegion: wilaya,
      addressCountry: 'DZ',
    },
    ...(restaurant.latitude && {
      geo: { '@type': 'GeoCoordinates', latitude: Number(restaurant.latitude), longitude: Number(restaurant.longitude) },
    }),
    ...(cuisines.length > 0 && { servesCuisine: cuisines }),
    ...(reviews > 0 && {
      aggregateRating: { '@type': 'AggregateRating', ratingValue: Number(restaurant.avg_rating), reviewCount: reviews },
    }),
  };
}

/**
 * After the build, writes one small page per restaurant with its own title,
 * description and link preview, plus sitemap.xml. WhatsApp and Facebook do not run
 * the app, so they only see these pages. Runs on Render, or with RESTAURANT_PAGES=1.
 */
export function restaurantPages(): Plugin {
  let out = 'dist';
  return {
    name: 'restaurant-pages',
    apply: 'build',
    configResolved: (config) => {
      out = join(config.root, config.build.outDir);
    },
    closeBundle: {
      sequential: true,
      async handler() {
        if (!process.env.RENDER && !process.env.RESTAURANT_PAGES) return;
        let restaurants: any[] = [];
        let wilayas: any[] = [];
        try {
          [restaurants, wilayas] = await Promise.all([getRestaurants(), getWilayas()]);
        } catch (error) {
          // The site works without these pages, so never block an update
          console.warn('restaurant-pages: skipped,', error instanceof Error ? error.message : error);
        }
        const html = await readFile(join(out, 'index.html'), 'utf8');

        // Wilaya of each restaurant: by number, or by name while the server does not send the number yet
        const byName = new Map(wilayas.map((w) => [w.name_fr, w]));
        const byId = new Map(wilayas.map((w) => [String(w.id), w]));
        const wilayaOf = (r: any) => byId.get(String(r.wilaya_id)) ?? byName.get(r.wilaya_name);
        const counts = new Map<any, number>();
        restaurants.forEach((r) => {
          const w = wilayaOf(r);
          if (w) counts.set(w, (counts.get(w) ?? 0) + 1);
        });
        const filled = wilayas.filter((w) => counts.has(w));
        for (const w of filled) {
          const folder = join(out, ...wilayaPath(w).split('/').filter(Boolean));
          await mkdir(folder, { recursive: true });
          await writeFile(join(folder, 'index.html'), withHead(html, wilayaHead(w, counts.get(w)!)));
        }

        for (let i = 0; i < restaurants.length; i += 50) {
          await Promise.all(
            restaurants.slice(i, i + 50).map(async (restaurant) => {
              const folder = join(out, 'restaurants', restaurant.id);
              const w = wilayaOf(restaurant);
              await mkdir(folder, { recursive: true });
              await writeFile(
                join(folder, 'index.html'),
                withHead(html, restaurantHead(restaurant, w && SITE_URL + wilayaPath(w)))
              );
            })
          );
        }
        const urls = [...PAGES, ...filled.map(wilayaPath), ...restaurants.map((r) => restaurantPath(r.id))];
        await writeFile(
          join(out, 'sitemap.xml'),
          '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
            urls.map((url) => `<url><loc>${SITE_URL}${url}</loc></url>`).join('\n') +
            '\n</urlset>\n'
        );
        console.log(`restaurant-pages: ${restaurants.length} restaurants, ${filled.length} wilayas`);
      },
    },
  };
}
