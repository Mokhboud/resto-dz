import { useState } from 'react';
import DefaultPicture, { pictureKind } from './DefaultPicture';

interface Props {
  restaurant: any;
  /** Photo to show; without one, a drawing is shown */
  photo?: string | null;
  alt?: string;
  className?: string;
}

/** Photo of a restaurant, or a drawing of its kind of food while it has none */
export default function RestaurantPicture({ restaurant, photo, alt = '', className = '' }: Props) {
  // The address that failed, so that a new photo gets its own chance
  const [failed, setFailed] = useState('');

  if (photo && photo !== failed) {
    return (
      <img
        src={photo}
        alt={alt}
        loading="lazy"
        onError={() => setFailed(photo)}
        className={`object-cover ${className}`}
      />
    );
  }

  const categories: string[] =
    restaurant.category_names ?? restaurant.categories?.map((category: any) => category.name_fr) ?? [];
  return (
    <DefaultPicture
      id={restaurant.id}
      kind={pictureKind([restaurant.name, restaurant.name_fr, restaurant.name_ar], categories)}
      className={className}
    />
  );
}
