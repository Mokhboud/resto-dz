import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import apiClient from '../../api/client';
import { actionErrorKey } from '../../utils/actionErrors';
import { findPrecisePosition } from '../../utils/findPosition';

const REASONS = ['WRONG_PHONE', 'WRONG_ADDRESS', 'WRONG_LOCATION', 'CLOSED', 'NOT_EXISTS', 'WRONG_INFO', 'DUPLICATE', 'OTHER'];

interface Props {
  restaurantId: string;
}

/**
 * "Something wrong?" at the bottom of a restaurant page. The visitor can give the right phone,
 * address or place (taken by the phone's GPS at the restaurant); staff then apply it in one click.
 */
export default function RestaurantReport({ restaurantId }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('WRONG_PHONE');
  const [notes, setNotes] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [position, setPosition] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [positionProblem, setPositionProblem] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      apiClient.post(`/restaurants/${restaurantId}/report`, {
        reason,
        description: notes.trim() || undefined,
        phone: reason === 'WRONG_PHONE' && phone.trim() ? phone.trim() : undefined,
        address: ['WRONG_ADDRESS', 'WRONG_LOCATION'].includes(reason) && address.trim() ? address.trim() : undefined,
        latitude: reason === 'WRONG_LOCATION' && position ? position.lat : undefined,
        longitude: reason === 'WRONG_LOCATION' && position ? position.lng : undefined,
      }),
    onSuccess: () => setOpen(false),
    onError: (err: any) => {
      const field = err?.response?.data?.details?.[0]?.path?.[0];
      alert(t(field === 'phone' ? 'errors.algerianPhone' : actionErrorKey(err)));
    },
  });

  const takePosition = async () => {
    setLocating(true);
    setPositionProblem('');
    try {
      setPosition(await findPrecisePosition());
    } catch (problem) {
      setPositionProblem(String(problem));
    } finally {
      setLocating(false);
    }
  };

  const input = 'w-full px-3 py-2 border rounded-md text-sm bg-white';

  return (
    <div className="bg-gray-50 border rounded-lg p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold">⚠️ {t('report.title')}</h3>
          <p className="text-xs text-gray-500 mt-1">{t('report.intro')}</p>
        </div>
        {!mutation.isSuccess && (
          <button
            type="button"
            onClick={() => setOpen(!open)}
            className="text-sm text-red-600 hover:text-red-700 underline whitespace-nowrap"
          >
            {t('report.button')}
          </button>
        )}
      </div>

      {mutation.isSuccess && (
        <div role="status" className="bg-green-50 text-green-700 p-3 rounded-md mt-3 text-sm">{t('report.success')}</div>
      )}

      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
          className="mt-4 border-t pt-4 space-y-3"
        >
          <label className="block text-xs font-medium">
            {t('report.reason')}
            <select value={reason} onChange={(e) => setReason(e.target.value)} className={`${input} mt-1`}>
              {REASONS.map((value) => (
                <option key={value} value={value}>{t(`report.reasons.${value}`)}</option>
              ))}
            </select>
          </label>

          {reason === 'WRONG_PHONE' && (
            <label className="block text-xs font-medium">
              {t('report.rightPhone')}
              <input
                type="tel"
                inputMode="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="05 55 12 34 56"
                maxLength={20}
                className={`${input} mt-1 text-start`}
              />
            </label>
          )}

          {reason === 'WRONG_LOCATION' && (
            <div className="space-y-1">
              <p className="text-xs text-gray-600">{t('report.atRestaurant')}</p>
              <button
                type="button"
                onClick={takePosition}
                disabled={locating}
                className="w-full px-4 py-2 border border-blue-300 text-blue-700 bg-white rounded-md text-sm hover:bg-blue-50 disabled:opacity-50"
              >
                {locating ? t('location.searching') : `📍 ${t('report.useMyPosition')}`}
              </button>
              {position && (
                <p role="status" className="text-xs text-green-700">✓ {t('report.positionTaken', { meters: position.accuracy })}</p>
              )}
              {positionProblem && (
                <p role="alert" className="text-xs text-orange-700">
                  {t(positionProblem === 'notPrecise' ? 'report.notPrecise' : `location.${positionProblem}`)}
                </p>
              )}
            </div>
          )}

          {['WRONG_ADDRESS', 'WRONG_LOCATION'].includes(reason) && (
            <label className="block text-xs font-medium">
              {t('report.rightAddress')}
              <input
                type="text"
                dir="auto"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                maxLength={255}
                className={`${input} mt-1`}
              />
            </label>
          )}

          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('report.details')}
            aria-label={t('report.details')}
            rows={2}
            maxLength={500}
            dir="auto"
            className={input}
          />
          <button
            type="submit"
            disabled={mutation.isPending}
            className="w-full px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50 text-sm"
          >
            {mutation.isPending ? t('auth.pleaseWait') : t('report.submit')}
          </button>
        </form>
      )}
    </div>
  );
}
