/** Name of a wilaya, category or cuisine in the current language */
export const localName = (item: any, language: string): string => {
  if (!item) return '';
  return item[`name_${language}`] || item.name_fr || item.name_en || '';
};

/** Restaurant name in the visitor's alphabet when we have it, otherwise the name on its sign */
export const restaurantName = (restaurant: any, language: string): string => {
  if (language === 'ar') return restaurant.name_ar || restaurant.name;
  const hasLatinLetters = /[a-z]/i.test(restaurant.name || '');
  return (!hasLatinLetters && restaurant.name_fr) || restaurant.name;
};

/** Name of a menu section or dish: in Arabic for Arabic readers when the owner gave one */
export const menuName = (item: any, language: string): string =>
  (language === 'ar' && item.name_ar) || item.name;

/** Where an owner goes after editing: the public page only exists for restaurants that are online */
export const pageAfterEdit = (restaurant: any): string =>
  restaurant.status === 'ACTIVE' ? `/restaurants/${restaurant.id}` : '/owner';

/** Wilaya of a restaurant returned by the API */
export const wilayaName = (restaurant: any, language: string): string =>
  (language === 'ar' && restaurant.wilaya_name_ar) || restaurant.wilaya_name || '';

/** True for the French sentence the first import gave to most restaurants */
export const isStandardDescription = (description?: string | null): boolean =>
  /^Restaurant [aà] .+ proposant une cuisine locale\.$/.test(description?.trim() ?? '');

/** Locale used for dates */
export const dateLocale = (language: string): string =>
  ({ ar: 'ar-DZ', fr: 'fr-FR', en: 'en-GB' })[language] ?? 'fr-FR';

/** Weekday name, where 0 is Sunday as stored in opening_hours */
export const weekdayName = (day: number, language: string): string =>
  // 4 January 1970 was a Sunday
  new Date(Date.UTC(1970, 0, 4 + day)).toLocaleDateString(dateLocale(language), {
    weekday: 'long',
    timeZone: 'UTC',
  });
