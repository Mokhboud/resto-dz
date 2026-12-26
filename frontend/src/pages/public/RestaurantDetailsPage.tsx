import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { usePageMeta } from '../../utils/usePageMeta';
import { SITE_URL, restaurantPath, restaurantSeo } from '../../utils/seo';
import { restaurantsApi } from '../../api/restaurants';
import { useAuthStore } from '../../stores/authStore';
import OpenBadge from '../../components/restaurants/OpenBadge';
import ShareButton from '../../components/restaurants/ShareButton';
import PhotoGallery from '../../components/restaurants/PhotoGallery';
import PhotoUpload, { PHOTO_INPUT_ID } from '../../components/restaurants/PhotoUpload';
import RestaurantPicture from '../../components/restaurants/RestaurantPicture';
import ReviewReport from '../../components/restaurants/ReviewReport';
import { apiClient } from '../../api/client';
import { authApi } from '../../api/auth';
import MenuDisplay from '../../components/menu/MenuDisplay';
import { telNumber, whatsappNumber } from '../../utils/phone';
import { actionErrorKey } from '../../utils/actionErrors';
import { dateLocale, localName, restaurantName, weekdayName, wilayaName, isStandardDescription } from '../../utils/localize';

const REPORT_REASONS = [
  'CLOSED',
  'NOT_EXISTS',
  'WRONG_ADDRESS',
  'WRONG_PHONE',
  'WRONG_INFO',
  'DUPLICATE',
  'OTHER',
];

const PHOTOS_ID = 'photos';
const actionClass = 'inline-block px-4 py-2 rounded-md text-sm transition';

/** Rows grouped by day, in the order received, so a day with two time ranges shows on one line */
function hoursByDay(rows: any[]) {
  const days: { day: number; rows: any[] }[] = [];
  for (const row of rows) {
    const day = row.day_of_week % 7;
    const found = days.find((d) => d.day === day);
    if (found) found.rows.push(row);
    else days.push({ day, rows: [row] });
  }
  return days;
}

export default function RestaurantDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { isAuthenticated, user } = useAuthStore();
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [showClaimForm, setShowClaimForm] = useState(false);
  const [claimPhone, setClaimPhone] = useState('');
  const [claimNotes, setClaimNotes] = useState('');
  const [claimError, setClaimError] = useState('');
  const [claimSuccess, setClaimSuccess] = useState(false);

  const [showReportForm, setShowReportForm] = useState(false);
  const [reportReason, setReportReason] = useState('WRONG_INFO');
  const [reportNotes, setReportNotes] = useState('');
  const [reportSuccess, setReportSuccess] = useState(false);

  const reportMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiClient.post(`/restaurants/${id}/report`, data);
      return response.data;
    },
    onSuccess: () => {
      setReportSuccess(true);
      setShowReportForm(false);
      setReportNotes('');
    },
    onError: (err: any) => {
      alert(t(actionErrorKey(err)));
    },
  });

  const claimMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiClient.post(`/restaurants/${id}/claim`, data);
      return response.data;
    },
    onSuccess: () => {
      setClaimSuccess(true);
      setShowClaimForm(false);
      setClaimPhone('');
      setClaimNotes('');
      setClaimError('');
    },
    onError: (err: any) => {
      setClaimError(actionErrorKey(err));
    },
  });

  const { data: restaurantData, isLoading } = useQuery({
    queryKey: ['restaurant', id],
    queryFn: () => restaurantsApi.getRestaurantById(id!),
    enabled: !!id,
  });

  const { data: reviewsData } = useQuery({
    queryKey: ['restaurant-reviews', id],
    queryFn: () => restaurantsApi.getRestaurantReviews(id!),
    enabled: !!id,
  });

  const favoriteMutation = useMutation({
    mutationFn: () => restaurantsApi.addFavorite(id!),
    onSuccess: () => {
      alert(t('favorites.added'));
    },
    onError: (err: any) => {
      alert(t(actionErrorKey(err)));
    },
  });

  const reviewMutation = useMutation({
    mutationFn: (data: any) => restaurantsApi.createReview(id!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['restaurant-reviews', id] });
      queryClient.invalidateQueries({ queryKey: ['restaurant', id] });
      setShowReviewForm(false);
      setReviewComment('');
      alert(t('reviews.submitted'));
    },
    onError: (err: any) => {
      // Explained in the form, with a button to get the email again
      if (err?.response?.data?.errorCode === 'EMAIL_NOT_VERIFIED') return;
      alert(t(actionErrorKey(err)));
    },
  });

  const mustConfirmEmail = (reviewMutation.error as any)?.response?.data?.errorCode === 'EMAIL_NOT_VERIFIED';
  const resendMutation = useMutation({
    mutationFn: authApi.resendVerification,
    onError: (err: any) => {
      alert(t(actionErrorKey(err)));
    },
  });

  const restaurant = restaurantData?.data;
  const reviews = reviewsData?.data || [];
  const coverPhoto = restaurant?.photos?.find((photo: any) => photo.is_cover) ?? restaurant?.photos?.[0];

  const seo = restaurant
    ? restaurantSeo(
        restaurant,
        restaurantName(restaurant, i18n.language),
        wilayaName(restaurant, i18n.language),
        (key, values) => t(key, values)
      )
    : { title: isLoading ? '' : t('details.unavailable'), description: t('seo.homeText') };
  // Keep pages of hidden restaurants out of search engines
  usePageMeta(seo.title, seo.description, restaurantPath(id!), !restaurant);

  // People copy the address to share it: the link preview needs the final slash
  useEffect(() => {
    const { pathname, search, hash } = window.location;
    if (!pathname.endsWith('/')) window.history.replaceState(window.history.state, '', restaurantPath(id!) + search + hash);
  }, [id]);

  // Back from signing in to add a photo
  const isLoaded = !!restaurant;
  useEffect(() => {
    if (isLoaded && window.location.hash === `#${PHOTOS_ID}`) document.getElementById(PHOTOS_ID)?.scrollIntoView();
  }, [isLoaded]);

  const photosPath = `${restaurantPath(id!)}#${PHOTOS_ID}`;
  const addFirstPhoto = () => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: photosPath } });
      return;
    }
    document.getElementById(PHOTOS_ID)?.scrollIntoView();
    document.getElementById(PHOTO_INPUT_ID)?.click();
  };

  // Owner of *this* restaurant (or an admin), not just anyone with the owner role
  const isAdmin = user?.roles?.some((r) => ['ADMIN', 'SUPER_ADMIN'].includes(r)) ?? false;
  const isOwner = isAdmin || (!!user && restaurant?.owner_id === user.id);

  if (isLoading) {
    return <div className="text-center py-12">{t('common.loading')}</div>;
  }

  if (!restaurant) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="text-6xl mb-4">🍽️</div>
        <h1 className="text-2xl font-bold mb-2">{t('details.unavailable')}</h1>
        <p className="text-gray-500 mb-6">
          {t('details.unavailableText')}
        </p>
        <a
          href="/restaurants"
          className="inline-block px-6 py-3 bg-orange-600 text-white rounded-md hover:bg-orange-700"
        >
          {t('details.browse')}
        </a>
      </div>
    );
  }

  // Phone numbers and hours on older records were not checked and many are invented, so
  // only show the ones from the map import or from the owner
  const infoIsReliable = !!restaurant.imported_at || !!restaurant.owner_id;
  const openingHours = infoIsReliable ? (restaurant.opening_hours ?? []) : [];
  const phone = infoIsReliable ? restaurant.phone : null;
  const whatsapp = phone ? whatsappNumber(phone) : null;
  const website =
    infoIsReliable && /^https?:\/\//i.test(restaurant.website || '') ? restaurant.website : null;

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    reviewMutation.mutate({ rating: reviewRating, comment: reviewComment });
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="bg-white border rounded-lg overflow-hidden mb-6">
        <RestaurantPicture
          restaurant={restaurant}
          photo={coverPhoto?.url}
          alt={coverPhoto?.caption || t('photos.alt')}
          label="long"
          sizes="(min-width: 1024px) 990px, 100vw"
          priority
          wide
          className="w-full h-48 sm:h-72"
        />
        {!coverPhoto && (
          <div className="bg-orange-50 border-b border-orange-100 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-gray-700">{t('photos.firstText')}</p>
            <button
              type="button"
              onClick={addFirstPhoto}
              className="px-4 py-2 bg-orange-600 text-white rounded-md text-sm font-semibold hover:bg-orange-700"
            >
              📷 {t('photos.addFirst')}
            </button>
          </div>
        )}
        <div className="p-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold">{restaurantName(restaurant, i18n.language)}</h1>
            <p className="text-gray-500 mt-1">
              {wilayaName(restaurant, i18n.language)}
              {restaurant.address ? ` • ${restaurant.address}` : ` • ${t('details.addressUnknown')}`}
            </p>
          </div>
          <div className="text-end">
            <div className="text-3xl font-bold text-yellow-500">
              ⭐ {parseFloat(restaurant.avg_rating || '0').toFixed(1)}
            </div>
            <div className="text-sm text-gray-500">
              ({t('reviews.count', { n: restaurant.review_count })})
            </div>
          </div>
        </div>

        {/* Verification Badge */}
        <div className="mt-3 flex gap-2 flex-wrap">
          {restaurant.verification_status === 'VERIFIED' && (
            <span className="inline-block bg-green-100 text-green-700 px-3 py-1 rounded-full text-sm">
              🟢 {t('status.verified')}
            </span>
          )}
          {restaurant.verification_status === 'CLAIMED' && (
            <span className="inline-block bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-sm">
              🔵 {t('status.claimed')}
            </span>
          )}
          {(!restaurant.verification_status || restaurant.verification_status === 'UNVERIFIED') && (
            <span className="inline-block bg-yellow-100 text-yellow-700 px-3 py-1 rounded-full text-sm">
              🟡 {t('status.unverified')}
            </span>
          )}
          {restaurant.verified && (
            <span className="inline-block bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-sm">
              {t('restaurant.verified')}
            </span>
          )}
          <OpenBadge hours={openingHours} />
        </div>

        {/* Contact, map and share */}
        <div className="flex flex-wrap gap-2 mt-4">
          {phone && (
            <a href={`tel:${telNumber(phone)}`} className={`${actionClass} bg-orange-600 text-white hover:bg-orange-700`}>
              📞 {t('details.call')} <bdi dir="ltr">{phone}</bdi>
            </a>
          )}
          {whatsapp && (
            <a
              href={`https://wa.me/${whatsapp}`}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={`${actionClass} bg-green-700 text-white hover:bg-green-800`}
            >
              💬 {t('details.whatsapp')}
            </a>
          )}
          {restaurant.latitude && restaurant.longitude && (
            <>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${restaurant.latitude},${restaurant.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`${actionClass} bg-blue-600 text-white hover:bg-blue-700`}
              >
                🚗 {t('details.directions')}
              </a>
              <a
                href={`https://www.google.com/maps?q=${restaurant.latitude},${restaurant.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`${actionClass} bg-gray-100 text-gray-800 hover:bg-gray-200`}
              >
                🗺️ {t('details.googleMaps')}
              </a>
            </>
          )}
          {website && (
            <a
              href={website}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={`${actionClass} bg-gray-100 text-gray-800 hover:bg-gray-200`}
            >
              🌐 {t('details.website')}
            </a>
          )}
          <ShareButton
            title={restaurantName(restaurant, i18n.language)}
            url={SITE_URL + restaurantPath(restaurant.id)}
            className={`${actionClass} bg-gray-100 text-gray-800 hover:bg-gray-200`}
          />
        </div>

        {/* Description */}
        <div className="mt-4">
          {restaurant.description ? (
            <p className="text-gray-700" dir="auto">
              {isStandardDescription(restaurant.description)
                ? t('details.standardDescription', { wilaya: wilayaName(restaurant, i18n.language) })
                : restaurant.description}
            </p>
          ) : (
            <p className="text-gray-400 italic">
              {t('details.noDescription')}
            </p>
          )}
        </div>

        {/* Categories & Cuisines */}
        <div className="flex flex-wrap gap-2 mt-4">
          {restaurant.categories?.map((cat: any) => (
            <span key={cat.id} className="bg-gray-100 px-3 py-1 rounded-full text-sm">
              {cat.icon} {localName(cat, i18n.language)}
            </span>
          ))}
          {restaurant.cuisines?.map((cui: any) => (
            <span key={cui.id} className="bg-orange-50 text-orange-700 px-3 py-1 rounded-full text-sm">
              {cui.icon} {localName(cui, i18n.language)}
            </span>
          ))}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-4 mt-4">
          <button
            onClick={() => favoriteMutation.mutate()}
            disabled={!isAuthenticated}
            className="px-4 py-2 bg-red-50 text-red-600 rounded-md hover:bg-red-100 disabled:opacity-50"
          >
            {t('restaurant.favorite')}
          </button>
          <button
            onClick={() => setShowReviewForm(!showReviewForm)}
            disabled={!isAuthenticated}
            className="px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:opacity-50"
          >
            {t('restaurant.writeReview')}
          </button>
          {isOwner && (
            <a
              href={`/restaurants/${restaurant.id}/edit`}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              ✏️ {t('details.edit')}
            </a>
          )}
          {isOwner && (
            <a
              href={`/restaurants/${restaurant.id}/hours`}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              🕐 {t('hours.edit')}
            </a>
          )}
          {isOwner && (
            <a
              href={`/restaurants/${restaurant.id}/menu`}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              🍽️ {t('menu.editButton')}
            </a>
          )}
        </div>
        </div>
      </div>

      {/* Menu Section */}
      <MenuDisplay restaurantId={restaurant.id} />

      {/* Claim Restaurant Section */}
      <div className="bg-gradient-to-r from-yellow-50 to-orange-50 border border-yellow-300 rounded-lg p-6 mb-6">
        <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-yellow-800">{t('restaurant.claimTitle')}</h2>
            <p className="text-sm text-yellow-700 mt-1">
              {t('restaurant.claimBenefits')}
            </p>
            <ul className="text-sm text-yellow-700 mt-2 space-y-1">
              <li>✅ {t('restaurant.claimBenefit1')}</li>
              <li>✅ {t('restaurant.claimBenefit2')}</li>
              <li>✅ {t('restaurant.claimBenefit3')}</li>
              <li>✅ {t('restaurant.claimBenefit4')}</li>
            </ul>
          </div>
          <button
            onClick={() => setShowClaimForm(!showClaimForm)}
            className="px-6 py-3 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 whitespace-nowrap font-semibold shadow-md"
          >
            {t('restaurant.claimButton')}
          </button>
        </div>

        {claimSuccess && (
          <div className="bg-green-50 text-green-600 p-3 rounded-md mt-4 text-sm">{t('restaurant.claimSuccess')}</div>
        )}

        {showClaimForm && (
          <div className="mt-4 border-t border-yellow-200 pt-4">
            {claimError && (
              <div className="bg-red-50 text-red-600 p-3 rounded-md mb-3 text-sm">{t(claimError)}</div>
            )}
            <div className="space-y-3">
              <input
                type="text"
                value={claimPhone}
                onChange={(e) => setClaimPhone(e.target.value)}
                placeholder={t('restaurant.claimPhoneRequired')}
                required
                className="w-full px-3 py-2 border rounded-md text-sm"
              />
              <textarea
                value={claimNotes}
                onChange={(e) => setClaimNotes(e.target.value)}
                placeholder={t('restaurant.claimNotesPlaceholder')}
                rows={3}
                className="w-full px-3 py-2 border rounded-md text-sm"
              />
              <button
                onClick={() => {
                  if (!isAuthenticated) {
                    alert(t('errors.loginRequired'));
                    return;
                  }
                  if (!claimPhone) {
                    alert(t('details.phoneRequired'));
                    return;
                  }
                  claimMutation.mutate({ phone: claimPhone, notes: claimNotes, language: i18n.language });
                }}
                disabled={claimMutation.isPending}
                className="w-full px-4 py-2 bg-yellow-600 text-white rounded-md hover:bg-yellow-700 disabled:opacity-50 text-sm font-semibold"
              >
                {claimMutation.isPending ? t('auth.pleaseWait') : t('restaurant.claimSubmit')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Photo Gallery */}
      <div id={PHOTOS_ID} className="scroll-mt-20 bg-white border rounded-lg p-6 mb-6">
        <h2 className="text-xl font-bold mb-4">{t('restaurant.photos')}</h2>
        <PhotoGallery restaurantId={restaurant.id} isOwner={isOwner} />
        
        <div className="mt-4">
          {isAuthenticated ? (
            <PhotoUpload restaurantId={restaurant.id} isOwner={isOwner} />
          ) : (
            <Link to="/login" state={{ from: photosPath }} className="text-orange-600 hover:underline">
              📸 {t('photos.loginToAdd')}
            </Link>
          )}
        </div>
      </div>

      {/* Opening Hours */}
      {openingHours.length > 0 && (
      <div className="bg-white border rounded-lg p-6 mb-6">
        <h2 className="text-xl font-bold mb-4">{t('restaurant.hours')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-2">
          {hoursByDay(openingHours).map(({ day, rows }) => (
            <div key={day} className="flex justify-between gap-4 text-sm">
              <span className="font-medium">{weekdayName(day, i18n.language)}</span>
              <span className="text-gray-600 text-end">
                {rows.some((hours) => hours.is_closed) ? (
                  t('details.closed')
                ) : (
                  <bdi dir="ltr">
                    {rows.map((hours) => `${hours.open_time?.slice(0, 5)} - ${hours.close_time?.slice(0, 5)}`).join(', ')}
                  </bdi>
                )}
              </span>
            </div>
          ))}
        </div>
      </div>
      )}

      {/* Review Form */}
      {showReviewForm && isAuthenticated && (
        <div className="bg-white border rounded-lg p-6 mb-6">
          <h2 className="text-xl font-bold mb-4">{t('restaurant.writeReview')}</h2>
          {mustConfirmEmail && (
            <div role="alert" className="bg-orange-50 text-orange-800 p-4 rounded-md mb-4 text-sm">
              <p>{t('errors.confirmEmail')}</p>
              {resendMutation.isSuccess ? (
                <p className="mt-2 font-semibold">{t('reviews.emailSent')}</p>
              ) : (
                <button
                  type="button"
                  onClick={() => resendMutation.mutate()}
                  disabled={resendMutation.isPending}
                  className="mt-2 font-semibold underline disabled:opacity-50"
                >
                  {t('reviews.resendEmail')}
                </button>
              )}
            </div>
          )}
          <form onSubmit={handleSubmitReview}>
            <div className="mb-4">
              <label className="block text-sm font-medium mb-2">{t('feedback.rating')}</label>
              <select
                value={reviewRating}
                onChange={(e) => setReviewRating(parseInt(e.target.value))}
                className="w-full px-3 py-2 border rounded-md"
              >
                {[5, 4, 3, 2, 1].map((num) => (
                  <option key={num} value={num}>
                    {num} ⭐
                  </option>
                ))}
              </select>
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium mb-2">{t('reviews.comment')}</label>
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                rows={4}
                className="w-full px-3 py-2 border rounded-md"
                placeholder={t('reviews.placeholder')}
              />
            </div>
            <button
              type="submit"
              disabled={reviewMutation.isPending}
              className="px-6 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:opacity-50"
            >
              {reviewMutation.isPending ? t('auth.pleaseWait') : t('reviews.submit')}
            </button>
          </form>
        </div>
      )}

      {/* Reviews */}
      <div className="bg-white border rounded-lg p-6 mb-6">
        <h2 className="text-xl font-bold mb-4">{t('restaurant.reviews')} ({restaurant.review_count})</h2>
        {reviews.length === 0 ? (
          <div className="text-gray-500 text-center py-6">{t('restaurant.noReviews')}</div>
        ) : (
          <div className="space-y-4">
            {reviews.map((review: any) => (
              <div key={review.id} className="border-b pb-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="font-semibold">
                      {review.reviewer_first_name} {review.reviewer_last_name}
                    </span>
                    <span className="text-yellow-500 ms-2">
                      ⭐ {parseFloat(review.overall_rating || '0').toFixed(1)}
                    </span>
                  </div>
                  <span className="text-sm text-gray-500">
                    {new Date(review.created_at).toLocaleDateString(dateLocale(i18n.language))}
                  </span>
                </div>
                {review.comment && (
                  <p className="mt-2 text-gray-700">{review.comment}</p>
                )}
                <ReviewReport reviewId={review.id} returnTo={restaurantPath(restaurant.id)} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Report Section */}
      <div className="bg-gray-50 border rounded-lg p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold">⚠️ {t('report.title')}</h3>
            <p className="text-xs text-gray-500 mt-1">
              {t('report.intro')}
            </p>
          </div>
          <button
            onClick={() => setShowReportForm(!showReportForm)}
            className="text-sm text-red-600 hover:text-red-700 underline whitespace-nowrap"
          >
            {t('report.button')}
          </button>
        </div>

        {reportSuccess && (
          <div className="bg-green-50 text-green-600 p-3 rounded-md mt-3 text-sm">{t('report.success')}</div>
        )}

        {showReportForm && (
          <div className="mt-4 border-t pt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium mb-1">{t('report.reason')}</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2 border rounded-md text-sm"
              >
                {REPORT_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {t(`report.reasons.${reason}`)}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              value={reportNotes}
              onChange={(e) => setReportNotes(e.target.value)}
              placeholder={t('report.details')}
              rows={2}
              className="w-full px-3 py-2 border rounded-md text-sm"
            />
            <button
              onClick={() => {
                reportMutation.mutate({ reason: reportReason, description: reportNotes });
              }}
              disabled={reportMutation.isPending}
              className="w-full px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50 text-sm"
            >
              {reportMutation.isPending ? t('auth.pleaseWait') : t('report.submit')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}