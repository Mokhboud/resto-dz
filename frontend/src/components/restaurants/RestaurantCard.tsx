import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { restaurantName, wilayaName } from '../../utils/localize';
import RestaurantPicture from './RestaurantPicture';

interface RestaurantCardProps {
  restaurant: any;
}

export default function RestaurantCard({ restaurant }: RestaurantCardProps) {
  const { t, i18n } = useTranslation();

  const getVerificationBadge = () => {
    const status = restaurant.verification_status || 'UNVERIFIED';
    if (status === 'VERIFIED') {
      return <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">🟢 {t('status.verified')}</span>;
    }
    if (status === 'CLAIMED') {
      return <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">🔵 {t('status.claimed')}</span>;
    }
    return <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full">🟡 {t('status.unverified')}</span>;
  };

  return (
    <Link
      to={`/restaurants/${restaurant.id}`}
      className="bg-white border rounded-lg overflow-hidden hover:shadow-lg transition"
    >
      <RestaurantPicture
        restaurant={restaurant}
        photo={restaurant.cover_photo}
        label="short"
        sizes="(min-width: 1024px) 400px, (min-width: 768px) 50vw, 100vw"
        className="w-full h-40"
      />
      <div className="p-6">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-bold text-lg">{restaurantName(restaurant, i18n.language)}</h2>
          <div className="flex flex-col items-end gap-1">
            {restaurant.verified && <span className="text-blue-500 text-sm">✓</span>}
            {getVerificationBadge()}
          </div>
        </div>
        <p className="text-sm text-gray-500 mt-1">
          {wilayaName(restaurant, i18n.language)} • {restaurant.address || t('details.addressUnknown')}
        </p>
        {restaurant.distance_km && (
          <p className="text-sm text-green-600 mt-1">
            📏 {parseFloat(restaurant.distance_km).toFixed(1)} km
          </p>
        )}
        <div className="flex items-center gap-3 mt-3">
          <span className="text-yellow-500 font-bold">
            ⭐ {parseFloat(restaurant.avg_rating || '0').toFixed(1)}
          </span>
          <span className="text-sm text-gray-500">({restaurant.review_count})</span>
          {restaurant.price_level && (
            <span className="text-xs bg-gray-100 text-gray-700 px-2 py-1 rounded">
              {'$'.repeat(restaurant.price_level)}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}