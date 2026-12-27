import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { apiClient } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import { actionErrorKey } from '../../utils/actionErrors';
import { restaurantName } from '../../utils/localize';

// An admin receives every restaurant of the site, so show them in steps
const PAGE_SIZE = 20;

const STATUS_COLORS: Record<string, string> = {
  ACTIVE: 'bg-green-100 text-green-700',
  PENDING: 'bg-yellow-100 text-yellow-700',
};

export default function OwnerDashboardPage() {
  // The route already checks the role
  const { user } = useAuthStore();
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState('');
  const [visible, setVisible] = useState(PAGE_SIZE);

  const { data: dashboardData } = useQuery({
    queryKey: ['owner-dashboard'],
    queryFn: async () => (await apiClient.get('/owner/dashboard')).data,
  });

  const { data: restaurantsData, isLoading, error } = useQuery({
    queryKey: ['owner-restaurants'],
    queryFn: async () => (await apiClient.get('/owner/restaurants')).data,
  });

  const stats = dashboardData?.data;
  const restaurants: any[] = restaurantsData?.data || [];
  const isAdmin = user?.roles?.some((role) => ['ADMIN', 'SUPER_ADMIN'].includes(role)) ?? false;

  const term = search.trim().toLowerCase();
  const found = restaurants.filter((restaurant) =>
    [restaurant.name, restaurant.name_ar, restaurant.name_fr].some((name) => name?.toLowerCase().includes(term))
  );

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-8">🏪 {t('nav.ownerDashboard')}</h1>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            { label: t('nav.restaurants'), value: stats.restaurants_count },
            { label: t('owner.reviews'), value: stats.total_reviews },
            { label: t('owner.averageRating'), value: parseFloat(stats.average_rating).toFixed(1) },
            { label: t('owner.favorites'), value: stats.total_favorites },
          ].map(({ label, value }) => (
            <div key={label} className="bg-white border rounded-lg p-4 text-center">
              <div className="text-2xl font-bold text-orange-600">{value}</div>
              <div className="text-sm text-gray-500">{label}</div>
            </div>
          ))}
        </div>
      )}

      <h2 className="text-xl font-bold mb-4">{t(isAdmin ? 'owner.allRestaurants' : 'owner.myRestaurants')}</h2>

      {restaurants.length > PAGE_SIZE && (
        <div className="mb-4">
          <input
            type="search"
            dir="auto"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisible(PAGE_SIZE);
            }}
            aria-label={t('owner.search')}
            placeholder={t('owner.search')}
            className="w-full px-3 py-2 border rounded-md"
          />
          <p className="text-sm text-gray-500 mt-2">{t('list.count', { total: found.length })}</p>
        </div>
      )}

      {isLoading ? (
        <div className="text-center py-12">{t('common.loading')}</div>
      ) : error ? (
        <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-md text-sm">{t(actionErrorKey(error))}</div>
      ) : restaurants.length === 0 ? (
        <div className="bg-white border rounded-lg p-6 text-center text-gray-500">
          <p>{t('owner.empty')}</p>
          <Link to="/add-restaurant" className="inline-block mt-3 text-orange-600 hover:underline">
            {t('nav.addRestaurant')}
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {found.slice(0, visible).map((restaurant) => (
            <div key={restaurant.id} className="bg-white border rounded-lg p-4 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="font-bold text-lg break-words">{restaurantName(restaurant, i18n.language)}</h3>
                  <span
                    className={`inline-block mt-1 px-3 py-1 rounded-full text-sm ${
                      STATUS_COLORS[restaurant.status] ?? 'bg-gray-100 text-gray-700'
                    }`}
                  >
                    {t(`owner.statuses.${restaurant.status}`, { defaultValue: restaurant.status })}
                  </span>
                </div>
                <div className="text-end whitespace-nowrap">
                  <div className="text-yellow-500">⭐ {parseFloat(restaurant.avg_rating || '0').toFixed(1)}</div>
                  <div className="text-sm text-gray-500">{t('reviews.count', { n: restaurant.review_count })}</div>
                </div>
              </div>

              {restaurant.status === 'PENDING' && (
                <p className="text-sm text-gray-500 mt-2">{t('owner.pendingHint')}</p>
              )}

              <div className="flex flex-wrap gap-x-5 gap-y-2 mt-3 text-sm text-orange-600">
                {/* Visitors can only open restaurants that are online */}
                {restaurant.status === 'ACTIVE' && (
                  <Link to={`/restaurants/${restaurant.id}`} className="hover:underline">
                    👁️ {t('owner.viewPage')}
                  </Link>
                )}
                <Link to={`/restaurants/${restaurant.id}/edit`} className="hover:underline">
                  ✏️ {t('details.edit')}
                </Link>
                <Link to={`/restaurants/${restaurant.id}/hours`} className="hover:underline">
                  🕐 {t('hours.edit')}
                </Link>
                <Link to={`/restaurants/${restaurant.id}/menu`} className="hover:underline">
                  🍽️ {t('menu.editButton')}
                </Link>
                {/* The poster sends customers to the public page, so only for restaurants that are online */}
                {restaurant.status === 'ACTIVE' && (
                  <Link to={`/restaurants/${restaurant.id}/poster`} className="hover:underline font-semibold">
                    🖨️ {t('poster.button')}
                  </Link>
                )}
              </div>
            </div>
          ))}
          {found.length > visible && (
            <button
              type="button"
              onClick={() => setVisible(visible + PAGE_SIZE)}
              className="w-full px-4 py-3 bg-white border rounded-lg text-orange-600 hover:bg-orange-50"
            >
              {t('owner.showMore')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
