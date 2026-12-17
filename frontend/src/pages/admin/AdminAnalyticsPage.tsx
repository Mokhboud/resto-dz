import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import apiClient from '../../api/client';
import Tabs from '../../components/admin/Tabs';
import { actionErrorKey } from '../../utils/actionErrors';
import { dateLocale } from '../../utils/localize';

type Tab = 'stats' | 'visits' | 'logins' | 'users';

const LISTS: Record<Exclude<Tab, 'stats'>, string> = {
  visits: '/admin/visits?limit=50',
  logins: '/admin/login-history?limit=50',
  users: '/admin/users?limit=50',
};

const METHOD_COLORS: Record<string, string> = {
  GET: 'bg-green-100 text-green-700',
  POST: 'bg-blue-100 text-blue-700',
};

export default function AdminAnalyticsPage() {
  const { t, i18n } = useTranslation();
  const [activeTab, setActiveTab] = useState<Tab>('stats');

  const { data: statsData } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: async () => (await apiClient.get('/admin/stats')).data,
  });
  const { data: listData, isLoading, error } = useQuery({
    queryKey: ['admin-analytics', activeTab],
    queryFn: async () => (await apiClient.get(LISTS[activeTab as keyof typeof LISTS])).data,
    enabled: activeTab !== 'stats',
  });

  const stats = statsData?.data;
  const rows: any[] = listData?.data || [];
  const locale = dateLocale(i18n.language);
  const time = (value: string) => new Date(value).toLocaleString(locale);

  // Column title and cell for each list
  const columns: Record<keyof typeof LISTS, [string, (row: any) => ReactNode][]> = {
    visits: [
      [t('admin.ip'), (v) => <bdi dir="ltr" className="font-mono text-xs">{v.ip_address}</bdi>],
      [
        t('admin.user'),
        (v) =>
          v.email ? (
            <span className="text-blue-600">{v.email}</span>
          ) : (
            <span className="text-gray-400">{t('admin.visitor')}</span>
          ),
      ],
      [t('admin.page'), (v) => <bdi dir="ltr" className="text-xs text-gray-600">{v.path}</bdi>],
      [
        t('admin.method'),
        (v) => (
          <span className={`px-2 py-1 rounded text-xs ${METHOD_COLORS[v.method] ?? 'bg-orange-100 text-orange-700'}`}>
            {v.method}
          </span>
        ),
      ],
      [t('admin.date'), (v) => time(v.created_at)],
    ],
    logins: [
      [t('auth.email'), (l) => <span className="text-blue-600">{l.email}</span>],
      [t('admin.name'), (l) => <bdi>{l.first_name} {l.last_name}</bdi>],
      [t('admin.date'), (l) => time(l.created_at)],
    ],
    users: [
      [t('admin.name'), (u) => <bdi className="font-medium">{u.first_name} {u.last_name}</bdi>],
      [t('auth.email'), (u) => <span className="text-blue-600">{u.email}</span>],
      [t('profile.phone'), (u) => <bdi dir="ltr">{u.phone || '-'}</bdi>],
      [
        t('profile.roles'),
        (u) => (
          <div className="flex flex-wrap gap-1">
            {u.roles?.map((role: string) => (
              <span key={role} className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-xs">
                {t(`profile.roleNames.${role}`, { defaultValue: role })}
              </span>
            ))}
          </div>
        ),
      ],
      [
        t('profile.status'),
        (u) => (
          <span
            className={`px-2 py-1 rounded text-xs ${
              u.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
            }`}
          >
            {t(`profile.statuses.${u.status}`, { defaultValue: u.status })}
          </span>
        ),
      ],
      [t('admin.registered'), (u) => new Date(u.created_at).toLocaleDateString(locale)],
    ],
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-8">📊 {t('admin.analytics')}</h1>

      <Tabs<Tab>
        active={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'stats', label: `📈 ${t('admin.overview')}` },
          { id: 'visits', label: `👁️ ${t('admin.visits')}` },
          { id: 'logins', label: `🔐 ${t('admin.logins')}` },
          { id: 'users', label: `👥 ${t('admin.users')}` },
        ]}
      />

      {activeTab === 'stats' ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: t('admin.totalVisits'), value: stats?.total_visits, color: 'text-orange-600' },
            { label: t('admin.todayVisits'), value: stats?.today_visits, color: 'text-green-600' },
            { label: t('admin.users'), value: stats?.total_users, color: 'text-blue-600' },
            { label: t('admin.totalLogins'), value: stats?.total_logins, color: 'text-purple-600' },
          ].map(({ label, value, color }) => (
            <div key={label} className="bg-white border rounded-lg p-6 text-center">
              <div className={`text-3xl font-bold ${color}`}>{value ?? '-'}</div>
              <div className="text-sm text-gray-500 mt-1">{label}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white border rounded-lg overflow-hidden">
          {isLoading ? (
            <div className="p-6 text-center text-gray-500">{t('common.loading')}</div>
          ) : error ? (
            <div role="alert" className="p-6 text-center text-red-600">{t(actionErrorKey(error))}</div>
          ) : rows.length === 0 ? (
            <div className="p-6 text-center text-gray-500">{t('admin.empty')}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-start">
                    {columns[activeTab].map(([title]) => (
                      <th key={title} className="px-4 py-3 font-medium text-start">{title}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-t hover:bg-gray-50">
                      {columns[activeTab].map(([title, cell]) => (
                        <td key={title} className="px-4 py-2">{cell(row)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
