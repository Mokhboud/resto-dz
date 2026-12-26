import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePageMeta } from '../../utils/usePageMeta';
import { restaurantsApi } from '../../api/restaurants';
import { localName } from '../../utils/localize';
import { wilayaFromSlug, wilayaPath } from '../../utils/seo';
import RestaurantMap from '../../components/map/RestaurantMap';
import { useAuthStore } from '../../stores/authStore';
import RestaurantCard from '../../components/restaurants/RestaurantCard';

export default function RestaurantsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  // On /wilaya/31-oran/ the wilaya comes from the address
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const { isAuthenticated } = useAuthStore();
  
  const search = searchParams.get('search') || '';
  const wilayaId = wilayaFromSlug(slug) || searchParams.get('wilaya_id') || '';
  const categoryId = searchParams.get('category_id') || '';
  const page = Number(searchParams.get('page') || '1');
  const nearbyMode = searchParams.get('nearby') === 'true';
  const nearbyLat = parseFloat(searchParams.get('lat') || '0');
  const nearbyLng = parseFloat(searchParams.get('lng') || '0');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');

  const [searchInput, setSearchInput] = useState(search);

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const { data: wilayasData } = useQuery({
    queryKey: ['wilayas'],
    queryFn: restaurantsApi.getWilayas,
  });

  const { data: categoriesData } = useQuery({
    queryKey: ['categories'],
    queryFn: restaurantsApi.getCategories,
  });

  const { data: nearbyData, isLoading: nearbyLoading } = useQuery({
    queryKey: ['nearby-list', nearbyLat, nearbyLng],
    queryFn: () => restaurantsApi.getNearbyRestaurants(nearbyLat, nearbyLng, 50),
    enabled: nearbyMode && nearbyLat > 0 && nearbyLng !== 0,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['restaurants-list', search, wilayaId, categoryId, page],
    queryFn: () =>
      restaurantsApi.getRestaurants({
        search: search || undefined,
        wilaya_id: wilayaId ? parseInt(wilayaId) : undefined,
        category_id: categoryId || undefined,
        page,
        limit: 12,
      }),
    enabled: !nearbyMode,
  });

  const restaurants = nearbyMode
    ? (nearbyData?.data || [])
    : (data?.data || []);
  const pagination = data?.pagination;
  const wilayas = wilayasData?.data || [];
  const categories = categoriesData?.data || [];
  const loading = nearbyMode ? nearbyLoading : isLoading;

  // A page for each wilaya, so that "restaurant Oran" finds it on Google
  const wilaya = slug ? wilayas.find((w: any) => String(w.id) === wilayaId) : undefined;
  const wilayaLabel = wilaya ? localName(wilaya, i18n.language) : '';
  const wilayaCount = String(pagination?.total ?? wilaya?.restaurant_count ?? '');
  usePageMeta(
    slug ? (wilaya ? t('seo.wilayaTitle', { wilaya: wilayaLabel, count: wilayaCount }) : '') : t('seo.listTitle'),
    slug ? t('seo.wilayaText', { wilaya: wilayaLabel, count: wilayaCount }) : t('seo.homeText'),
    wilaya ? wilayaPath(wilaya) : '/restaurants',
    !!wilaya && wilaya.restaurant_count === 0
  );

  const updateFilters = (
    newSearch?: string,
    newWilayaId?: string,
    newCategoryId?: string
  ) => {
    const params = new URLSearchParams();

    const finalSearch = newSearch !== undefined ? newSearch : search;
    const finalWilayaId = newWilayaId !== undefined ? newWilayaId : wilayaId;
    const finalCategoryId = newCategoryId !== undefined ? newCategoryId : categoryId;

    if (finalSearch.trim()) params.set('search', finalSearch.trim());
    if (finalWilayaId) params.set('wilaya_id', finalWilayaId);
    if (finalCategoryId) params.set('category_id', finalCategoryId);
    params.set('page', '1');

    // Only a wilaya chosen: its own page. On a wilaya page, other filters lead back to the list.
    const chosen = wilayas.find((w: any) => String(w.id) === finalWilayaId);
    if (chosen && !finalSearch.trim() && !finalCategoryId) {
      navigate(wilayaPath(chosen));
    } else if (slug) {
      navigate(`/restaurants?${params}`);
    } else {
      setSearchParams(params, { replace: true });
    }
  };

  const changePage = (newPage: number) => {
    const params = new URLSearchParams(searchParams);
    params.set('page', String(newPage));
    setSearchParams(params, { replace: true });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Header with Map/List toggle */}
      <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
        <h1 className="text-3xl font-bold">
          {nearbyMode
            ? `📍 ${t('list.nearYou')}`
            : wilaya
              ? `🍽️ ${t('seo.wilayaHeading', { wilaya: wilayaLabel })}`
              : `🍽️ ${t('nav.restaurants')}`}
        </h1>
        <div className="flex gap-2">
          {isAuthenticated && (
            <Link
              to="/add-restaurant"
              className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 text-sm"
            >
              {t('nav.addRestaurant')}
            </Link>
          )}
          <button
            onClick={() => setViewMode('list')}
            className={`px-4 py-2 rounded-md text-sm ${viewMode === 'list' ? 'bg-orange-600 text-white' : 'bg-gray-200 text-gray-700'}`}
          >
            📋 {t('list.list')}
          </button>
          <button
            onClick={() => setViewMode('map')}
            className={`px-4 py-2 rounded-md text-sm ${viewMode === 'map' ? 'bg-orange-600 text-white' : 'bg-gray-200 text-gray-700'}`}
          >
            🗺️ {t('list.map')}
          </button>
        </div>
      </div>

      {/* Map view */}
      {viewMode === 'map' && (
        <div className="mb-8">
          <RestaurantMap
            restaurants={restaurants}
            centerLat={nearbyMode ? nearbyLat : wilaya ? Number(wilaya.latitude) : 36.7538}
            centerLng={nearbyMode ? nearbyLng : wilaya ? Number(wilaya.longitude) : 3.0588}
            zoom={nearbyMode ? 13 : wilaya ? 10 : 6}
            height="500px"
          />
        </div>
      )}

      {!nearbyMode && (
        <div className="bg-white border rounded-lg p-4 mb-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">{t('home.searchButton')}</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      updateFilters(searchInput, undefined, undefined);
                    }
                  }}
                  placeholder={t('home.searchPlaceholder')}
                  className="flex-1 min-w-0 px-3 py-2 border rounded-md"
                />
                <button
                  onClick={() => updateFilters(searchInput, undefined, undefined)}
                  className="px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 whitespace-nowrap"
                >
                  {t('home.searchButton')}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">{t('list.wilaya')}</label>
              <select
                value={wilayaId}
                onChange={(e) => updateFilters(undefined, e.target.value, undefined)}
                className="w-full px-3 py-2 border rounded-md bg-white"
              >
                <option value="">{t('list.allWilayas')}</option>
                {wilayas.map((w: any) => (
                  <option key={w.id} value={String(w.id)}>
                    {localName(w, i18n.language)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">{t('list.category')}</label>
              <select
                value={categoryId}
                onChange={(e) => updateFilters(undefined, undefined, e.target.value)}
                className="w-full px-3 py-2 border rounded-md bg-white"
              >
                <option value="">{t('list.allCategories')}</option>
                {categories.map((c: any) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.icon} {localName(c, i18n.language)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(search || wilayaId || categoryId) && (
            <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t">
              <span className="text-xs text-gray-500">{t('list.activeFilters')}</span>
              {search && (
                <span className="bg-orange-100 text-orange-700 px-3 py-1 rounded-full text-xs flex items-center gap-1">
                  {search}
                  <button onClick={() => { setSearchInput(''); updateFilters('', undefined, undefined); }} className="font-bold hover:text-red-500">×</button>
                </span>
              )}
              {wilayaId && (
                <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-xs flex items-center gap-1">
                  {localName(wilayas.find((w: any) => String(w.id) === wilayaId), i18n.language)}
                  <button onClick={() => updateFilters(undefined, '', undefined)} className="font-bold hover:text-red-500">×</button>
                </span>
              )}
              {categoryId && (
                <span className="bg-green-100 text-green-700 px-3 py-1 rounded-full text-xs flex items-center gap-1">
                  {localName(categories.find((c: any) => String(c.id) === categoryId), i18n.language)}
                  <button onClick={() => updateFilters(undefined, undefined, '')} className="font-bold hover:text-red-500">×</button>
                </span>
              )}
              <button
                onClick={() => { setSearchInput(''); if (slug) navigate('/restaurants'); else setSearchParams({}, { replace: true }); }}
                className="text-xs text-gray-500 hover:text-red-500 ms-2"
              >
                {t('list.clearAll')}
              </button>
            </div>
          )}
        </div>
      )}

      {!nearbyMode && pagination && (
        <p className="mb-4 font-medium text-gray-700">{t('list.count', { total: pagination.total })}</p>
      )}

      {/* List view only */}
      {viewMode === 'list' && (
        <>
          {loading && (
            <div className="text-center py-12">
              <div className="text-gray-500">{t('common.loading')}</div>
            </div>
          )}

          {!loading && restaurants.length === 0 && (
            <div className="text-center py-12">
              <div className="text-gray-500">{t(nearbyMode ? 'list.noneNearby' : 'list.none')}</div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {restaurants.map((restaurant: any) => (
              <RestaurantCard key={restaurant.id} restaurant={restaurant} />
            ))}
          </div>


          {!nearbyMode && pagination && pagination.totalPages > 1 && (
            <div className="flex justify-center gap-2 mt-8">
              <button
                onClick={() => changePage(page - 1)}
                disabled={page <= 1}
                className="px-4 py-2 border rounded-md disabled:opacity-50"
              >
                {t('list.previous')}
              </button>
              <span className="px-4 py-2">{t('list.page', { page, total: pagination.totalPages })}</span>
              <button
                onClick={() => changePage(page + 1)}
                disabled={page >= pagination.totalPages}
                className="px-4 py-2 border rounded-md disabled:opacity-50"
              >
                {t('list.next')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}