import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { apiClient } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import { actionErrorKey } from '../../utils/actionErrors';

export default function AdminDashboardPage() {
  // The route already checks the role
  const { user } = useAuthStore();
  const { t } = useTranslation();
  const isAdmin = user?.roles?.some((role) => ['ADMIN', 'SUPER_ADMIN'].includes(role)) ?? false;

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: async () => (await apiClient.get('/admin/dashboard')).data,
  });
  const stats = data?.data;

  if (isLoading) {
    return <div className="text-center py-12">{t('common.loading')}</div>;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex justify-between items-center mb-8 flex-wrap gap-2">
        <h1 className="text-3xl font-bold">🛡️ {t('admin.title')}</h1>
        <div className="flex gap-2 flex-wrap">
          {isAdmin && (
            <Link
              to="/admin/analytics"
              className="px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 text-sm"
            >
              📊 {t('admin.analytics')}
            </Link>
          )}
          <Link
            to="/admin/verification"
            className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 text-sm"
          >
            🛡️ {t('admin.verification')}
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-md text-sm">{t(actionErrorKey(error))}</div>
      )}

      {stats && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
            {[
              { label: t('admin.users'), value: stats.total_users, color: 'text-blue-600' },
              { label: t('nav.restaurants'), value: stats.total_restaurants, color: 'text-orange-600' },
              { label: t('admin.pendingRestaurants'), value: stats.pending_restaurants, color: 'text-yellow-600' },
              { label: t('admin.verifiedRestaurants'), value: stats.verified_restaurants, color: 'text-green-600' },
              { label: t('owner.reviews'), value: stats.total_reviews, color: 'text-purple-600' },
            ].map(({ label, value, color }) => (
              <div key={label} className="bg-white border rounded-lg p-4 text-center">
                <div className={`text-2xl font-bold ${color}`}>{value}</div>
                <div className="text-sm text-gray-500">{label}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {[
              { label: t('admin.pendingClaims'), value: stats.pending_claims, tab: isAdmin ? 'claims' : '' },
              { label: t('admin.pendingReports'), value: stats.pending_reports, tab: 'reports' },
              { label: t('admin.deletedRestaurants'), value: stats.deleted_restaurants, tab: '' },
            ].map(({ label, value, tab }) => {
              const content = (
                <>
                  <div className="text-sm text-gray-500">{label}</div>
                  <div className="text-2xl font-bold">{value}</div>
                </>
              );
              return tab ? (
                <Link
                  key={label}
                  to={`/admin/verification?tab=${tab}`}
                  className="bg-white border rounded-lg p-4 hover:bg-orange-50"
                >
                  {content}
                </Link>
              ) : (
                <div key={label} className="bg-white border rounded-lg p-4">{content}</div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
