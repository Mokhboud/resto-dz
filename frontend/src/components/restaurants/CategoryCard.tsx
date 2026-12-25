import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { localName } from '../../utils/localize';
import { categoryPhoto, stockColor, stockSizes } from './stockPhotos';

/** Photo with the name of a kind of restaurant. Shows its icon when there is no photo. */
export default function CategoryCard({ category }: { category: any }) {
  const { t, i18n } = useTranslation();
  const [failed, setFailed] = useState(false);
  const photo = failed ? undefined : categoryPhoto(category.name_fr);

  return (
    <Link
      to={`/restaurants?category_id=${category.id}`}
      className="group relative block aspect-[4/3] lg:aspect-[4/5] snap-start rounded-2xl overflow-hidden bg-gray-700 shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
      // The colour of the photo while it loads
      style={photo ? { backgroundColor: stockColor(photo) } : undefined}
    >
      {photo ? (
        <img
          src={photo}
          srcSet={stockSizes(photo)}
          sizes="(min-width: 1024px) 190px, (min-width: 640px) 25vw, 45vw"
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition duration-300 group-hover:scale-105"
        />
      ) : (
        <span aria-hidden className="absolute inset-0 bottom-8 flex items-center justify-center text-4xl">
          {category.icon}
        </span>
      )}
      {photo && category.icon && (
        <span
          aria-hidden
          className="absolute top-2 start-2 w-8 h-8 rounded-full bg-white/90 shadow flex items-center justify-center text-base"
        >
          {category.icon}
        </span>
      )}
      <span className="absolute inset-x-0 bottom-0 px-3 pb-2.5 pt-12 bg-gradient-to-t from-black/90 via-black/60 to-transparent text-white text-start">
        <span className="block font-bold text-sm sm:text-base leading-tight drop-shadow">
          {localName(category, i18n.language)}
        </span>
        {category.restaurant_count > 0 && (
          <span className="block text-xs text-white/85 mt-0.5">
            {t('home.restaurantCount', { count: category.restaurant_count })}
          </span>
        )}
      </span>
    </Link>
  );
}
