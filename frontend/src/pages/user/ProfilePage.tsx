import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { authApi } from '../../api/auth';
import { useAuthStore } from '../../stores/authStore';

export default function ProfilePage() {
  const { user } = useAuthStore();
  const { t } = useTranslation();

  const { data, isLoading } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.me(),
  });

  const profile = data?.data || user;

  if (isLoading && !profile) {
    return <div className="text-center py-12">{t('common.loading')}</div>;
  }

  if (!profile) {
    return <div className="text-center py-12">{t('profile.loginRequired')}</div>;
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-8">👤 {t('profile.title')}</h1>
      <div className="bg-white border rounded-lg p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-sm text-gray-500">{t('auth.firstName')}</label>
            <p className="font-semibold">{profile.first_name}</p>
          </div>
          <div>
            <label className="text-sm text-gray-500">{t('auth.lastName')}</label>
            <p className="font-semibold">{profile.last_name}</p>
          </div>
          <div>
            <label className="text-sm text-gray-500">{t('auth.email')}</label>
            <p className="font-semibold break-words">{profile.email}</p>
          </div>
          <div>
            <label className="text-sm text-gray-500">{t('profile.phone')}</label>
            <p className="font-semibold">{profile.phone || '—'}</p>
          </div>
          <div>
            <label className="text-sm text-gray-500">{t('profile.status')}</label>
            <p className="font-semibold">{t(`profile.statuses.${profile.status}`, String(profile.status))}</p>
          </div>
          <div>
            <label className="text-sm text-gray-500">{t('profile.roles')}</label>
            <div className="flex flex-wrap gap-2">
              {profile.roles?.map((role: string) => (
                <span key={role} className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-xs">
                  {t(`profile.roleNames.${role}`, role)}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}