import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { restaurantsApi } from '../../api/restaurants';
import { useAuthStore } from '../../stores/authStore';
import { restaurantName } from '../../utils/localize';
import { SITE_URL, restaurantPath } from '../../utils/seo';
import { usePageMeta } from '../../utils/usePageMeta';

const ADMINS = ['ADMIN', 'SUPER_ADMIN'];

/**
 * A poster to print and put on the tables: customers scan the code and land on the review form.
 * In Arabic and French, whatever the language of the site, because it hangs in the restaurant.
 */
export default function PosterPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const [qr, setQr] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['restaurant', id],
    queryFn: () => restaurantsApi.getRestaurantById(id!),
    enabled: !!id,
  });
  const restaurant = data?.data;
  const allowed = !!user && !!restaurant && (restaurant.owner_id === user.id || user.roles?.some((r) => ADMINS.includes(r)));
  const link = `${SITE_URL}${restaurantPath(id!)}?review=1`;

  usePageMeta(t('poster.title'), t('poster.title'), restaurantPath(id!) + 'poster', true);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    // Only this page needs the QR code library
    import('qrcode').then((QRCode) =>
      QRCode.toString(link, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#111827', light: '#ffffff' } })
        .then((svg) => !cancelled && setQr(svg))
    );
    return () => {
      cancelled = true;
    };
  }, [allowed, link]);

  if (isLoading) return <div className="text-center py-12">{t('common.loading')}</div>;
  if (!allowed) {
    return <div className="max-w-xl mx-auto px-4 py-16 text-center text-gray-600">{t('errors.notAllowed')}</div>;
  }

  const nameFr = restaurantName(restaurant, 'fr');
  const nameAr = restaurantName(restaurant, 'ar');

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 print:p-0 print:max-w-none">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold">🖨️ {t('poster.title')}</h1>
          <p className="text-sm text-gray-600 mt-1">{t('poster.help')}</p>
        </div>
        <div className="flex gap-2">
          <Link to={restaurantPath(id!)} className="px-4 py-2 border rounded-md text-sm">{t('poster.back')}</Link>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!qr}
            className="px-5 py-2 bg-orange-600 text-white rounded-md font-semibold hover:bg-orange-700 disabled:opacity-50"
          >
            🖨️ {t('poster.print')}
          </button>
        </div>
      </div>

      {/* The poster: one A4 page */}
      <section
        dir="ltr"
        className="poster mx-auto bg-white border-2 border-orange-500 rounded-3xl p-8 sm:p-12 text-center shadow-lg print:shadow-none print:rounded-none print:border-[6px] print:h-[277mm] print:flex print:flex-col print:justify-center"
      >
        <p className="text-orange-600 font-extrabold text-2xl tracking-wide">ناكلو · Naklou</p>

        <h2 className="mt-6 text-4xl sm:text-5xl font-extrabold leading-tight text-gray-900" dir="rtl" lang="ar">
          قيّمنا على ناكلو
        </h2>
        <p className="mt-2 text-2xl sm:text-3xl font-bold text-gray-700" lang="fr">Donnez votre avis sur Naklou</p>

        <div className="mt-6 text-xl sm:text-2xl font-semibold text-gray-900">
          <bdi>{nameFr}</bdi>
          {nameAr !== nameFr && (
            <div className="mt-1" dir="rtl" lang="ar"><bdi>{nameAr}</bdi></div>
          )}
        </div>

        <div className="mt-8 flex justify-center">
          {qr ? (
            <div
              role="img"
              aria-label={link}
              className="w-60 h-60 sm:w-72 sm:h-72 print:w-[90mm] print:h-[90mm] p-3 bg-white border rounded-xl [&_svg]:w-full [&_svg]:h-full"
              dangerouslySetInnerHTML={{ __html: qr }}
            />
          ) : (
            <div className="w-60 h-60 sm:w-72 sm:h-72 bg-gray-100 rounded-xl animate-pulse" />
          )}
        </div>

        <p className="mt-6 text-lg text-gray-700" dir="rtl" lang="ar">📱 امسح الرمز بكاميرا هاتفك</p>
        <p className="text-lg text-gray-700" lang="fr">Scannez avec l’appareil photo de votre téléphone</p>
        <p className="mt-4 text-xs text-gray-400 break-all">{link}</p>
      </section>
    </div>
  );
}
