import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { restaurantsApi } from '../../api/restaurants';
import { restaurantName, wilayaName } from '../../utils/localize';

export default function FavoritesPage() {
  const queryClient = useQueryClient();
  const { t, i18n } = useTranslation();

  const { data, isLoading } = useQuery({
    queryKey: ['favorites'],
    queryFn: () => restaurantsApi.getFavorites(),
  });

  const removeMutation = useMutation({
    mutationFn: (restaurantId: string) => restaurantsApi.removeFavorite(restaurantId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['favorites'] });
    },
  });

  const favorites = data?.data || [];

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-8">❤️ {t('favorites.title')}</h1>

      {isLoading ? (
        <div className="text-center py-12">{t('common.loading')}</div>
      ) : favorites.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          {t('favorites.empty')}
        </div>
      ) : (
        <div className="space-y-4">
          {favorites.map((fav: any) => (
            <div key={fav.restaurant_id} className="bg-white border rounded-lg p-6 flex items-center justify-between">
              <Link to={`/restaurants/${fav.restaurant_id}`} className="flex-1">
                <h2 className="font-bold text-lg">{restaurantName(fav, i18n.language)}</h2>
                <p className="text-sm text-gray-500">{wilayaName(fav, i18n.language)}</p>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-yellow-500">⭐ {parseFloat(fav.avg_rating || '0').toFixed(1)}</span>
                  <span className="text-sm text-gray-500">({t('reviews.count', { n: fav.review_count })})</span>
                </div>
              </Link>
              <button
                onClick={() => removeMutation.mutate(fav.restaurant_id)}
                className="text-red-500 hover:text-red-700"
              >
                {t('favorites.remove')}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}