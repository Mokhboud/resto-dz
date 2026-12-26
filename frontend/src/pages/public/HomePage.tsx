import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { restaurantsApi } from '../../api/restaurants';
import { useTranslation } from 'react-i18next';
import { usePageMeta } from '../../utils/usePageMeta';
import RestaurantCard from '../../components/restaurants/RestaurantCard';
import CategoryCard from '../../components/restaurants/CategoryCard';
import { sortCategories } from '../../components/restaurants/stockPhotos';
import { localName } from '../../utils/localize';
import { wilayaPath } from '../../utils/seo';
import { findPosition, type PositionProblem } from '../../utils/findPosition';

/** The categories that have restaurants, the biggest first */
const popularCategories = (categories: any[]) => {
  const ordered = sortCategories(categories);
  if (!ordered.some((category) => 'restaurant_count' in category)) return ordered;
  return ordered
    .filter((category) => category.restaurant_count > 0)
    .sort((a, b) => b.restaurant_count - a.restaurant_count);
};

export default function HomePage() {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [locating, setLocating] = useState(false);
  const [positionProblem, setPositionProblem] = useState<PositionProblem | null>(null);
  const [showAllWilayas, setShowAllWilayas] = useState(false);
  const { t, i18n } = useTranslation();
  usePageMeta(t('seo.homeTitle'), t('seo.homeText'), '/');

  const { data: categoriesData, isLoading: categoriesLoading } = useQuery({
    queryKey: ['categories'],
    queryFn: restaurantsApi.getCategories,
  });

  const { data: wilayasData } = useQuery({
    queryKey: ['wilayas'],
    queryFn: restaurantsApi.getWilayas,
  });

  const { data: rankingData, isLoading: rankingLoading } = useQuery({
    queryKey: ['ranking-top'],
    queryFn: () => restaurantsApi.getRankedRestaurants({ limit: 6 }),
  });

  // Until some restaurants have enough reviews to be ranked, show a few others instead
  const nothingRanked = rankingData?.data?.length === 0;
  const { data: discoverData, isLoading: discoverLoading } = useQuery({
    queryKey: ['home-discover'],
    queryFn: () => restaurantsApi.getRestaurants({ limit: 6 }),
    enabled: nothingRanked,
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/restaurants?search=${encodeURIComponent(searchTerm)}`);
  };

  const handleLocationSearch = async () => {
    setPositionProblem(null);
    setLocating(true);
    try {
      const { lat, lng } = await findPosition();
      navigate(`/restaurants?nearby=true&lat=${lat}&lng=${lng}`);
    } catch (problem) {
      setPositionProblem(problem as PositionProblem);
    } finally {
      setLocating(false);
    }
  };

  const categories: any[] = categoriesData?.data || [];
  const wilayas = wilayasData?.data || [];
  // Biggest first, without the empty ones (all of them in number order if the counts are missing)
  const wilayaList = wilayas.some((w: any) => w.restaurant_count !== undefined)
    ? wilayas.filter((w: any) => w.restaurant_count > 0).sort((a: any, b: any) => b.restaurant_count - a.restaurant_count)
    : wilayas;
  const featured = (nothingRanked ? discoverData : rankingData)?.data || [];

  // Grey boxes keep the place, so that nothing jumps when the answer arrives
  const placeholders = (count: number, height: string) =>
    Array.from({ length: count }, (_, i) => <div key={i} aria-hidden className={`bg-gray-100 rounded-lg ${height}`} />);

  return (
    <div>
      {/* Hero Section */}
      <div className="bg-gradient-to-r from-orange-600 to-red-600 text-white py-16">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <h1 className="text-4xl md:text-5xl font-bold mb-4">
            🇩🇿 {t('home.heroTitle')}
          </h1>
          <p className="text-lg mb-8 text-orange-100">
            {t('app.tagline')}
          </p>

          <form onSubmit={handleSearch} className="max-w-2xl mx-auto">
            <div className="flex gap-2">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t('home.searchPlaceholder')}
                className="flex-1 min-w-0 px-4 py-3 rounded-lg bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-300"
              />
              <button
                type="submit"
                className="px-6 py-3 bg-white text-orange-600 rounded-lg font-semibold hover:bg-orange-50"
              >
                {t('home.searchButton')}
              </button>
            </div>
          </form>

          <button
            onClick={handleLocationSearch}
            disabled={locating}
            className="mt-4 px-6 py-2 bg-white/20 border border-white/40 rounded-lg hover:bg-white/30 disabled:opacity-70"
          >
            {t(locating ? 'location.searching' : 'home.nearby')}
          </button>

          {positionProblem && (
            <div role="alert" className="mt-4 max-w-xl mx-auto bg-white text-gray-800 rounded-lg p-4 text-start">
              <p>{t(`location.${positionProblem}`)}</p>
              <label className="block mt-3 font-medium">
                {t('location.chooseWilaya')}
                <select
                  defaultValue=""
                  onChange={(e) => navigate(`/restaurants?wilaya_id=${e.target.value}`)}
                  className="mt-1 w-full border rounded-md px-3 py-2 font-normal bg-white"
                >
                  <option value="" disabled>{t('list.allWilayas')}</option>
                  {wilayas.map((wilaya: any) => (
                    <option key={wilaya.id} value={wilaya.id}>{localName(wilaya, i18n.language)}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Categories: on phones and tablets two rows that scroll sideways, on computers a grid */}
      <div className="max-w-7xl mx-auto px-4 py-10 sm:py-12">
        <div className="flex items-end justify-between gap-4 mb-5">
          <h2 className="text-2xl font-bold">{t('home.categories')}</h2>
          <Link to="/restaurants" className="text-orange-600 hover:underline text-sm sm:text-base whitespace-nowrap">
            {t('home.viewAll')}
          </Link>
        </div>
        <div className="grid grid-rows-2 grid-flow-col auto-cols-[44%] sm:auto-cols-[23%] overflow-x-auto snap-x snap-mandatory -mx-4 px-4 scroll-px-4 pb-1 [scrollbar-width:none] lg:grid-rows-none lg:grid-flow-row lg:auto-cols-auto lg:grid-cols-7 lg:overflow-visible lg:mx-0 lg:px-0 gap-3 sm:gap-4">
          {categoriesLoading && placeholders(14, 'aspect-[4/3] lg:aspect-[4/5] rounded-2xl')}
          {popularCategories(categories).map((category: any) => (
            <CategoryCard key={category.id} category={category} />
          ))}
        </div>
      </div>

      {/* Top Ranked */}
      <div className="bg-white py-12">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold">{t(nothingRanked ? 'home.discover' : 'home.topRanked')}</h2>
            <Link to={nothingRanked ? '/restaurants' : '/ranking'} className="text-orange-600 hover:underline">
              {t('home.viewAll')}
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {(rankingLoading || discoverLoading) && placeholders(6, 'h-[326px]')}
            {featured.map((restaurant: any) => (
              <RestaurantCard key={restaurant.id} restaurant={restaurant} />
            ))}
          </div>
        </div>
      </div>

      {/* Wilayas */}
      <div className="bg-white py-12">
        <div className="max-w-7xl mx-auto px-4">
          <h2 className="text-2xl font-bold mb-6">{t('home.byWilaya')}</h2>
          <div className="flex flex-wrap gap-2">
            {wilayaList.slice(0, showAllWilayas ? undefined : 16).map((wilaya: any) => (
              <Link
                key={wilaya.id}
                to={wilayaPath(wilaya)}
                className="px-4 py-2 bg-gray-100 rounded-full text-sm hover:bg-orange-100 hover:text-orange-700 transition"
              >
                {localName(wilaya, i18n.language)}
                {wilaya.restaurant_count > 0 && <span className="text-gray-500 ms-1.5">{wilaya.restaurant_count}</span>}
              </Link>
            ))}
            {!showAllWilayas && wilayaList.length > 16 && (
              <button
                type="button"
                onClick={() => setShowAllWilayas(true)}
                className="px-4 py-2 rounded-full text-sm text-orange-700 border border-orange-200 hover:bg-orange-50"
              >
                {t('home.allWilayas', { count: wilayaList.length })}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}