import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { localName } from '../../utils/localize';
import { categoryPhoto, stockColor, stockSizes } from './stockPhotos';

/** Photo with the name of a kind of restaurant. Shows its icon when there is no photo. */
export default function CategoryCard({ category }: { category: any }) {
  const { i18n } = useTranslation();
  const [failed, setFailed] = useState(false);
  const photo = failed ? undefined : categoryPhoto(category.name_fr);

  return (
    <Link
      to={`/restaurants?category_id=${category.id}`}
      className="group relative block aspect-[4/3] rounded-xl overflow-hidden bg-gray-700 shadow-sm hover:shadow-lg transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
      // The colour of the photo while it loads
      style={photo ? { backgroundColor: stockColor(photo) } : undefined}
    >
      {photo ? (
        <img
          src={photo}
          srcSet={stockSizes(photo)}
          sizes="(min-width: 1024px) 190px, (min-width: 768px) 25vw, 50vw"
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
      <span className="absolute inset-x-0 bottom-0 px-3 pb-3 pt-10 bg-gradient-to-t from-black/85 via-black/55 to-transparent text-white text-center font-semibold text-sm sm:text-base leading-tight">
        {localName(category, i18n.language)}
      </span>
    </Link>
  );
}
