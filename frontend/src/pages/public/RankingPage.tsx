import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePageMeta } from '../../utils/usePageMeta';
import { restaurantsApi } from '../../api/restaurants';
import RestaurantPicture from '../../components/restaurants/RestaurantPicture';
import { localName, restaurantName, wilayaName } from '../../utils/localize';

export default function RankingPage() {
  const { t, i18n } = useTranslation();
  usePageMeta(t('seo.rankingTitle'), t('seo.homeText'), '/ranking');
  const [wilayaId, setWilayaId] = useState('');
  const [page] = useState(1);

  const { data: wilayasData } = useQuery({
    queryKey: ['wilayas'],
    queryFn: restaurantsApi.getWilayas,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['ranking', wilayaId, page],
    queryFn: () =>
      restaurantsApi.getRankedRestaurants({
        wilaya_id: wilayaId ? parseInt(wilayaId) : undefined,
        page,
        limit: 20,
      }),
  });

  const restaurants = data?.data || [];
  const meta = data?.meta;
  const minReviews = meta?.min_reviews_to_rank ?? 3;
  const wilayas = wilayasData?.data || [];

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-2">🏆 {t('ranking.title')}</h1>
      <p className="text-gray-500 mb-8">
        {t('ranking.explain')} {t('ranking.minimum', { n: minReviews })}
        {meta && restaurants.length > 0 && <> • {t('ranking.average', { n: meta.global_average_rating })}</>}
        <br />
        <span className="text-xs">{t('ranking.pictureNote')}</span>
      </p>

      <div className="mb-6">
        <select
          value={wilayaId}
          onChange={(e) => setWilayaId(e.target.value)}
          className="px-4 py-2 border rounded-md"
        >
          <option value="">{t('list.allWilayas')}</option>
          {wilayas.map((w: any) => (
            <option key={w.id} value={w.id}>
              {localName(w, i18n.language)}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="text-center py-12">{t('common.loading')}</div>
      ) : data && restaurants.length === 0 ? (
        <div className="bg-white border rounded-lg p-8 text-center">
          <p className="text-gray-600 mb-4">{t('ranking.empty', { n: minReviews })}</p>
          <Link
            to={wilayaId ? `/restaurants?wilaya_id=${wilayaId}` : '/restaurants'}
            className="inline-block px-6 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700"
          >
            {t('ranking.findRestaurant')}
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {restaurants.map((restaurant: any) => (
            <Link
              key={restaurant.id}
              to={`/restaurants/${restaurant.id}`}
              className="bg-white border rounded-lg p-4 sm:p-6 flex items-center gap-3 sm:gap-4 hover:shadow-lg transition"
            >
              <div className="text-xl sm:text-3xl font-bold text-orange-600 sm:w-16 text-center">
                #{restaurant.rank}
              </div>
              <RestaurantPicture
                restaurant={restaurant}
                photo={restaurant.cover_photo}
                sizes="64px"
                className="w-16 h-16 rounded-md shrink-0"
              />
              <div className="flex-1 min-w-0 break-words">
                <h2 className="font-bold text-lg">{restaurantName(restaurant, i18n.language)}</h2>
                <p className="text-sm text-gray-500">{wilayaName(restaurant, i18n.language)}</p>
              </div>
              <div className="text-end">
                <div className="text-lg font-bold text-yellow-500">
                  ⭐ {parseFloat(restaurant.avg_rating || '0').toFixed(1)}
                </div>
                <div className="text-sm text-gray-500">
                  {t('reviews.count', { n: restaurant.review_count })}
                </div>
                <div className="text-xs bg-orange-100 text-orange-700 px-2 py-1 rounded mt-1">
                  {t('ranking.score', { n: restaurant.ranking_score })}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}