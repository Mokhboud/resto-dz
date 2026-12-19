import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import DefaultPicture, { pictureKind } from './DefaultPicture';
import { stockPhoto } from './stockPhotos';

interface Props {
  restaurant: any;
  /** Photo of the restaurant; without one, a stock photo of its kind of food is shown */
  photo?: string | null;
  alt?: string;
  className?: string;
  /** Says on the stock photo that it does not show this restaurant */
  label?: 'short' | 'long';
}

/** Photo of a restaurant. Falls back to a stock photo, then to a drawing. */
export default function RestaurantPicture({ restaurant, photo, alt = '', className = '', label }: Props) {
  const { t } = useTranslation();
  // The addresses that failed, so that a new photo gets its own chance
  const [failed, setFailed] = useState<string[]>([]);

  const categories: string[] =
    restaurant.category_names ?? restaurant.categories?.map((category: any) => category.name_fr) ?? [];
  const kind = pictureKind([restaurant.name, restaurant.name_fr, restaurant.name_ar], categories);
  const stock = stockPhoto(kind, restaurant.id);
  const source = [photo, stock].find((address) => address && !failed.includes(address));
  const isOwnPhoto = !!source && source === photo;

  return (
    <div className={`relative overflow-hidden ${className}`}>
      {source ? (
        <img
          key={source}
          src={source}
          alt={isOwnPhoto ? alt : ''}
          loading="lazy"
          data-stock={isOwnPhoto ? undefined : kind}
          onError={() => setFailed((current) => [...current, source])}
          className="w-full h-full object-cover"
        />
      ) : (
        <DefaultPicture id={restaurant.id} kind={kind} className="w-full h-full" />
      )}
      {label && !isOwnPhoto && (
        <span className="absolute bottom-2 start-2 bg-white/90 text-gray-600 text-xs px-2 py-1 rounded">
          {t(label === 'short' ? 'photos.illustration' : 'photos.illustrationLong')}
        </span>
      )}
    </div>
  );
}
