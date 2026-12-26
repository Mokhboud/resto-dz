import { type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import apiClient from '../../api/client';
import Tabs from '../../components/admin/Tabs';
import { useAuthStore } from '../../stores/authStore';
import { actionErrorKey } from '../../utils/actionErrors';
import { dateLocale } from '../../utils/localize';
import { sizedPhoto } from '../../utils/photoSizes';

type Tab = 'claims' | 'photos' | 'reviews' | 'submitted' | 'pending' | 'reports' | 'feedback';

const LISTS: Record<Tab, string> = {
  claims: '/admin/restaurant-claims?status=PENDING&limit=100',
  photos: '/admin/photos/pending',
  reviews: '/admin/review-reports',
  submitted: '/admin/restaurants/user-submitted',
  pending: '/admin/restaurants/pending?limit=100',
  reports: '/admin/restaurant-reports',
  feedback: '/admin/feedback?limit=100',
};
// The server refuses these to moderators
const ADMIN_TABS: Tab[] = ['claims', 'feedback'];

const FEEDBACK_TYPES: Record<string, string> = {
  GENERAL: 'feedback.general',
  BUG: 'feedback.bug',
  FEATURE_REQUEST: 'feedback.feature',
  PROBLEM: 'feedback.problem',
};

const BUTTON = 'px-3 py-1 rounded text-xs text-center disabled:opacity-50';
const GRAY = `${BUTTON} bg-gray-100 text-gray-700 hover:bg-gray-200`;
const GREEN = `${BUTTON} bg-green-600 text-white hover:bg-green-700`;
const ORANGE = `${BUTTON} bg-orange-500 text-white hover:bg-orange-600`;
const RED = `${BUTTON} bg-red-600 text-white hover:bg-red-700`;

type Action = { method: 'put' | 'delete'; url: string; data?: object; confirm?: string };

function Badge({ color, children }: { color: string; children: ReactNode }) {
  return <span className={`text-xs px-2 py-0.5 rounded ${color}`}>{children}</span>;
}

function Card({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="bg-white border rounded-lg p-4 flex items-start justify-between gap-4">
      <div className="flex-1 min-w-0 break-words">{children}</div>
      {actions && <div className="flex flex-col gap-2">{actions}</div>}
    </div>
  );
}

export default function AdminVerificationPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const isAdmin = user?.roles?.some((role) => ['ADMIN', 'SUPER_ADMIN'].includes(role)) ?? false;
  const allowedTabs = (Object.keys(LISTS) as Tab[]).filter((tab) => isAdmin || !ADMIN_TABS.includes(tab));
  const activeTab = allowedTabs.find((tab) => tab === searchParams.get('tab')) ?? allowedTabs[0];

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-moderation', activeTab],
    queryFn: async () => (await apiClient.get(LISTS[activeTab])).data,
  });
  const rows: any[] = data?.data || [];
  const total: number = data?.pagination?.total ?? rows.length;

  const actionMutation = useMutation({
    mutationFn: ({ method, url, data }: Action) => apiClient.request({ method, url, data }),
    // Also after an error: the list may be out of date
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      return queryClient.invalidateQueries({ queryKey: ['admin-moderation'] });
    },
  });
  const pending = actionMutation.isPending;
  const run = (action: Action) => {
    if (action.confirm && !window.confirm(action.confirm)) return;
    actionMutation.mutate(action);
  };

  const date = (value: string) => new Date(value).toLocaleDateString(dateLocale(i18n.language));
  // The public page only exists for restaurants that are online
  const viewLink = (id: string, online = true) => (
    <a href={online ? `/restaurants/${id}` : `/restaurants/${id}/edit`} target="_blank" rel="noopener noreferrer" className={GRAY}>
      {t('admin.view')}
    </a>
  );

  const renderClaim = (claim: any) => (
    <Card
      key={claim.id}
      actions={
        <>
          {viewLink(claim.restaurant_id)}
          <button
            type="button"
            className={GREEN}
            disabled={pending}
            onClick={() =>
              run({
                method: 'put',
                url: `/admin/restaurant-claims/${claim.id}/approve`,
                confirm: t('admin.confirmApprove', { email: claim.user_email, name: claim.restaurant_name }),
              })
            }
          >
            ✅ {t('admin.approve')}
          </button>
          <button
            type="button"
            className={ORANGE}
            disabled={pending}
            onClick={() =>
              run({
                method: 'put',
                url: `/admin/restaurant-claims/${claim.id}/reject`,
                confirm: t('admin.confirmRejectClaim', { email: claim.user_email }),
              })
            }
          >
            ❌ {t('admin.reject')}
          </button>
        </>
      }
    >
      <h3 className="font-bold text-lg"><bdi>{claim.restaurant_name}</bdi></h3>
      <p className="text-sm text-gray-500">
        👤 <bdi>{claim.user_first_name} {claim.user_last_name}</bdi> • <bdi>{claim.user_email}</bdi>
      </p>
      {claim.phone && (
        <p className="text-sm text-gray-500">📞 <bdi dir="ltr">{claim.phone}</bdi></p>
      )}
      {claim.notes && <p className="text-sm text-gray-700 mt-1" dir="auto">{claim.notes}</p>}
      <p className="text-xs text-gray-400 mt-1">{date(claim.created_at)}</p>
    </Card>
  );

  const renderPhoto = (photo: any) => (
    <Card
      key={photo.id}
      actions={
        <>
          {viewLink(photo.restaurant_id)}
          <button
            type="button"
            className={GREEN}
            disabled={pending}
            onClick={() => run({ method: 'put', url: `/admin/photos/${photo.id}/approve` })}
          >
            ✅ {t('admin.approve')}
          </button>
          <button
            type="button"
            className={ORANGE}
            disabled={pending}
            onClick={() =>
              run({ method: 'delete', url: `/restaurant-photos/${photo.id}`, confirm: t('photos.confirmDelete') })
            }
          >
            ❌ {t('admin.reject')}
          </button>
        </>
      }
    >
      <h3 className="font-bold text-lg"><bdi>{photo.restaurant_name}</bdi></h3>
      <a href={photo.url} target="_blank" rel="noopener noreferrer">
        <img
          src={sizedPhoto(photo.url, 800)}
          alt={photo.caption || t('photos.alt')}
          loading="lazy"
          className="mt-2 max-h-72 max-w-full rounded-md border"
        />
      </a>
      {photo.caption && <p className="text-sm text-gray-700 mt-1" dir="auto">{photo.caption}</p>}
      <p className="text-xs text-gray-400 mt-1">
        {date(photo.created_at)} {photo.sent_by && <>• {t('admin.sentBy')} <bdi>{photo.sent_by}</bdi></>}
      </p>
    </Card>
  );

  const renderRestaurant = (r: any) => (
    <Card
      key={r.id}
      actions={
        <>
          {(isAdmin || r.status === 'ACTIVE') && viewLink(r.id, r.status === 'ACTIVE')}
          {isAdmin && r.verification_status !== 'VERIFIED' && (
            <button
              type="button"
              className={GREEN}
              disabled={pending}
              onClick={() => run({ method: 'put', url: `/admin/restaurants/${r.id}/verify` })}
            >
              ✅ {t('admin.verify')}
            </button>
          )}
          {isAdmin && (
            <>
              <button
                type="button"
                className={ORANGE}
                disabled={pending}
                onClick={() =>
                  run({
                    method: 'put',
                    url: `/admin/restaurants/${r.id}/reject`,
                    confirm: t('admin.confirmReject', { name: r.name }),
                  })
                }
              >
                ❌ {t('admin.reject')}
              </button>
              <button
                type="button"
                className={RED}
                disabled={pending}
                onClick={() =>
                  run({
                    method: 'delete',
                    url: `/restaurants/${r.id}`,
                    confirm: t('menu.deleteDish', { name: r.name }),
                  })
                }
              >
                🗑️ {t('menu.delete')}
              </button>
            </>
          )}
        </>
      }
    >
      <div className="flex items-center gap-2 flex-wrap">
        <h3 className="font-bold text-lg"><bdi>{r.name}</bdi></h3>
        {r.status === 'PENDING' ? (
          <Badge color="bg-orange-100 text-orange-700">⏳ {t('owner.statuses.PENDING')}</Badge>
        ) : r.verification_status === 'VERIFIED' ? (
          <Badge color="bg-green-100 text-green-700">🟢 {t('status.verified')}</Badge>
        ) : (
          <Badge color="bg-yellow-100 text-yellow-700">🟡 {t('status.unverified')}</Badge>
        )}
      </div>
      <p className="text-sm text-gray-500 mt-1">
        📍 {r.wilaya_name || '-'} {r.address && <bdi>• {r.address}</bdi>}
      </p>
      {r.phone && (
        <p className="text-sm text-gray-500">📞 <bdi dir="ltr">{r.phone}</bdi></p>
      )}
      {r.submitted_by && (
        <p className="text-xs text-gray-400 mt-1">{t('admin.sentBy')} <bdi>{r.submitted_by}</bdi></p>
      )}
    </Card>
  );

  const renderReport = (report: any) => {
    const isDone = ['RESOLVED', 'DISMISSED'].includes(report.status);
    const suggestion = report.suggestion || {};
    const hasValue = !!(suggestion.phone || suggestion.address || suggestion.latitude !== undefined);
    const canHide = !hasValue && ['CLOSED', 'NOT_EXISTS', 'DUPLICATE'].includes(report.reason) && report.restaurant_status === 'ACTIVE';
    const mapLink = (lat: any, lng: any) => (
      <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline" dir="ltr">
        {Number(lat).toFixed(5)}, {Number(lng).toFixed(5)}
      </a>
    );
    const row = (label: string, now: ReactNode, proposed: ReactNode) => (
      <div className="grid grid-cols-[auto_1fr] gap-x-3 text-sm mt-1">
        <span className="text-gray-500">{label}</span>
        <span>
          <span className="line-through text-gray-400 me-2"><bdi>{now || '-'}</bdi></span>
          <span className="font-semibold text-green-700"><bdi>{proposed}</bdi></span>
        </span>
      </div>
    );
    return (
      <Card
        key={report.id}
        actions={
          <>
            {report.restaurant_id && viewLink(report.restaurant_id)}
            {!isDone && hasValue && (
              <button
                type="button"
                className={GREEN}
                disabled={pending}
                onClick={() =>
                  run({ method: 'put', url: `/admin/restaurant-reports/${report.id}/apply`, confirm: t('admin.confirmApply') })
                }
              >
                ✅ {t('admin.applyCorrection')}
              </button>
            )}
            {!isDone && canHide && (
              <button
                type="button"
                className={RED}
                disabled={pending}
                onClick={() =>
                  run({ method: 'put', url: `/admin/restaurant-reports/${report.id}/apply`, confirm: t('admin.confirmHideRestaurant') })
                }
              >
                🙈 {t('admin.hideRestaurant')}
              </button>
            )}
            {!isDone && (
              <button
                type="button"
                className={hasValue || canHide ? GRAY : GREEN}
                disabled={pending}
                onClick={() =>
                  run({ method: 'put', url: `/admin/reports/${report.id}/status`, data: { status: 'RESOLVED' } })
                }
              >
                {hasValue || canHide ? t('admin.keepAsIs') : `✅ ${t('admin.markDone')}`}
              </button>
            )}
          </>
        }
      >
        <div className="flex items-center gap-2 flex-wrap">
          <Badge color="bg-red-100 text-red-700">
            {t(`report.reasons.${report.reason}`, { defaultValue: report.reason })}
          </Badge>
          {isDone && <Badge color="bg-green-100 text-green-700">{t('admin.done')}</Badge>}
          <span className="text-xs text-gray-500">{date(report.created_at)}</span>
        </div>
        <h3 className="font-bold mt-2"><bdi>{report.restaurant_name || '-'}</bdi></h3>
        {suggestion.phone && row(t('admin.fieldPhone'), report.current_phone, suggestion.phone)}
        {suggestion.address && row(t('admin.fieldAddress'), report.current_address, suggestion.address)}
        {suggestion.latitude !== undefined &&
          row(
            t('admin.fieldPlace'),
            report.current_latitude ? mapLink(report.current_latitude, report.current_longitude) : null,
            mapLink(suggestion.latitude, suggestion.longitude)
          )}
        {report.description && <p className="text-sm text-gray-600 mt-1" dir="auto">{report.description}</p>}
        {report.reporter_email && (
          <p className="text-xs text-gray-400 mt-1">{t('admin.sentBy')} <bdi>{report.reporter_email}</bdi></p>
        )}
      </Card>
    );
  };

  const renderReportedReview = (review: any) => (
    <Card
      key={review.id}
      actions={
        <>
          {viewLink(review.restaurant_id)}
          <button
            type="button"
            className={RED}
            disabled={pending}
            onClick={() =>
              run({
                method: 'put',
                url: `/admin/review-reports/${review.id}`,
                data: { action: 'HIDE' },
                confirm: t('admin.confirmHideReview'),
              })
            }
          >
            🙈 {t('admin.hideReview')}
          </button>
          <button
            type="button"
            className={GRAY}
            disabled={pending}
            onClick={() => run({ method: 'put', url: `/admin/review-reports/${review.id}`, data: { action: 'KEEP' } })}
          >
            ✅ {t('admin.keepReview')}
          </button>
        </>
      }
    >
      <div className="flex items-center gap-2 flex-wrap">
        <Badge color="bg-red-100 text-red-700">🚩 {t('admin.reportCount', { n: review.report_count })}</Badge>
        {review.reasons.map((reason: string) => (
          <Badge key={reason} color="bg-gray-100 text-gray-700">
            {t(`reviewReport.reasons.${reason}`, { defaultValue: reason })}
          </Badge>
        ))}
      </div>
      <h3 className="font-bold mt-2"><bdi>{review.restaurant_name}</bdi></h3>
      <p className="mt-1">
        <span className="text-yellow-500">⭐ {parseFloat(review.overall_rating || '0').toFixed(1)}</span>
        {review.comment && <span className="ms-2 text-gray-800" dir="auto">{review.comment}</span>}
      </p>
      <p className="text-xs text-gray-500 mt-1">
        {t('admin.writtenBy')} <bdi>{review.author_name}</bdi> • <bdi>{review.author_email}</bdi> • {date(review.created_at)}
      </p>
      {review.descriptions.map((text: string, index: number) => (
        <p key={index} className="text-sm text-gray-600 mt-1 border-s-2 border-red-200 ps-2" dir="auto">{text}</p>
      ))}
    </Card>
  );

  const renderFeedback = (item: any) => (
    <Card key={item.id}>
      <div className="flex items-center gap-2 flex-wrap">
        <Badge color="bg-blue-100 text-blue-700">
          {t(FEEDBACK_TYPES[item.feedback_type] ?? '', { defaultValue: item.feedback_type })}
        </Badge>
        {item.rating && <span className="text-sm">{'⭐'.repeat(item.rating)}</span>}
        <span className="text-xs text-gray-500">{date(item.created_at)}</span>
      </div>
      <p className="mt-2 text-gray-700 whitespace-pre-line" dir="auto">{item.message}</p>
      {item.email && (
        <p className="text-xs text-gray-400 mt-1">{t('admin.sentBy')} <bdi>{item.email}</bdi></p>
      )}
    </Card>
  );

  const renderers: Record<Tab, (row: any) => ReactNode> = {
    claims: renderClaim,
    photos: renderPhoto,
    reviews: renderReportedReview,
    submitted: renderRestaurant,
    pending: renderRestaurant,
    reports: renderReport,
    feedback: renderFeedback,
  };
  const icons: Record<Tab, string> = { claims: '🔑', photos: '📸', reviews: '🚩', submitted: '👤', pending: '🟡', reports: '⚠️', feedback: '💬' };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-6">🛡️ {t('admin.verification')}</h1>

      <Tabs<Tab>
        active={activeTab}
        onChange={(tab) => {
          actionMutation.reset();
          setSearchParams({ tab }, { replace: true });
        }}
        tabs={allowedTabs.map((tab) => ({ id: tab, label: `${icons[tab]} ${t(`admin.tabs.${tab}`)}` }))}
      />
      <p className="text-sm text-gray-500 mb-4">{t(`admin.help.${activeTab}`)}</p>

      {actionMutation.isError && (
        <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-md text-sm mb-4">
          {t(actionErrorKey(actionMutation.error))}
        </div>
      )}

      {isLoading ? (
        <div className="text-center py-8 text-gray-500">{t('common.loading')}</div>
      ) : error ? (
        <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-md text-sm">{t(actionErrorKey(error))}</div>
      ) : rows.length === 0 ? (
        <div className="text-center py-8 text-gray-500 bg-white border rounded-lg">{t('admin.empty')}</div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-gray-500">
            {total > rows.length ? t('admin.showing', { n: rows.length, total }) : t('admin.count', { total })}
          </p>
          {rows.map(renderers[activeTab])}
        </div>
      )}
    </div>
  );
}
