import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import DefaultPicture, { pictureKind } from './DefaultPicture';
import { stockColor, stockPhoto, stockSizes } from './stockPhotos';
import { photoSrcSet, sizedPhoto } from '../../utils/photoSizes';

interface Props {
  restaurant: any;
  /** Photo of the restaurant; without one, a stock photo of its kind of food is shown */
  photo?: string | null;
  alt?: string;
  className?: string;
  /** Says on the stock photo that it does not show this restaurant */
  label?: 'short' | 'long';
  /** Width on the screen, as in the `sizes` attribute of an image */
  sizes?: string;
  /** For the main picture at the top of a page: load it first */
  priority?: boolean;
  /**
   * For a frame much wider than the photo: show all of it, sharp, with a blurred copy
   * filling the sides, instead of stretching it and cutting off the top and bottom
   */
  wide?: boolean;
}

/** Photo of a restaurant. Falls back to a stock photo, then to a drawing. */
export default function RestaurantPicture({ restaurant, photo, alt = '', className = '', label, sizes = '100vw', priority, wide }: Props) {
  const { t } = useTranslation();
  // The addresses that failed, so that a new photo gets its own chance
  const [failed, setFailed] = useState<string[]>([]);

  const categories: string[] =
    restaurant.category_names ?? restaurant.categories?.map((category: any) => category.name_fr) ?? [];
  const kind = pictureKind([restaurant.name, restaurant.name_fr, restaurant.name_ar], categories);
  const stock = stockPhoto(kind, restaurant.id);
  const source = [photo, stock].find((address) => address && !failed.includes(address));
  const isOwnPhoto = !!source && source === photo;
  const srcSet = !source ? undefined : isOwnPhoto ? photoSrcSet(source) : stockSizes(source);
  const src = !source ? undefined : isOwnPhoto ? sizedPhoto(source, 800) : source;

  return (
    <div
      className={`relative overflow-hidden bg-gray-100 ${className}`}
      // The colour of the photo while it loads
      style={source && !isOwnPhoto ? { backgroundColor: stockColor(source) } : undefined}
    >
      {source && wide && (
        // The same file as the photo, so it is loaded only once
        <img
          aria-hidden
          alt=""
          src={src}
          srcSet={srcSet}
          sizes={sizes}
          className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-80"
        />
      )}
      {source ? (
        <img
          key={source}
          srcSet={srcSet}
          sizes={srcSet ? sizes : undefined}
          src={src}
          alt={isOwnPhoto ? alt : ''}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          data-stock={isOwnPhoto ? undefined : kind}
          onError={() => setFailed((current) => [...current, source])}
          className={`relative w-full h-full ${wide ? 'object-contain' : 'object-cover'}`}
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
