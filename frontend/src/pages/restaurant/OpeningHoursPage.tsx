import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { apiClient } from '../../api/client';
import { actionErrorKey } from '../../utils/actionErrors';
import { pageAfterEdit, restaurantName, weekdayName } from '../../utils/localize';

type DayState = 'unknown' | 'open' | 'closed';
interface Range {
  open: string;
  close: string;
}
interface Day {
  state: DayState;
  /** One range, or two, like 12:00-15:00 and 19:00-23:00 */
  ranges: Range[];
}

const emptyRange = (): Range => ({ open: '', close: '' });

/** Seven days, Sunday first, from the rows returned by the API */
const toDays = (rows: any[]): Day[] =>
  Array.from({ length: 7 }, (_, day) => {
    // Some older rows use 7 for Sunday
    const rowsOfDay = rows.filter((r) => r.day_of_week % 7 === day);
    const ranges = rowsOfDay
      .filter((r) => !r.is_closed && r.open_time && r.close_time)
      .map((r) => ({ open: r.open_time.slice(0, 5), close: r.close_time.slice(0, 5) }))
      .sort((a, b) => a.open.localeCompare(b.open))
      .slice(0, 2);
    return {
      state: !rowsOfDay.length ? 'unknown' : rowsOfDay.some((r) => r.is_closed) ? 'closed' : 'open',
      ranges: ranges.length ? ranges : [emptyRange()],
    };
  });

const isComplete = (day: Day) =>
  day.state !== 'open' || day.ranges.every((r) => !!r.open && !!r.close && r.open !== r.close);

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** True when the two ranges of a day overlap. Closing earlier than opening means after midnight. */
const overlaps = (day: Day) => {
  if (day.state !== 'open' || day.ranges.length < 2 || !isComplete(day)) return false;
  const [first, second] = day.ranges
    .map((r) => {
      const start = minutes(r.open);
      const end = minutes(r.close);
      return { start, end: end < start ? end + 24 * 60 : end };
    })
    .sort((a, b) => a.start - b.start);
  return second.start < first.end;
};

function HoursForm({ restaurant }: { restaurant: any }) {
  const restaurantId: string = restaurant.id;
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [days, setDays] = useState(() => toDays(restaurant.opening_hours ?? []));
  const [showIncomplete, setShowIncomplete] = useState(false);
  const [showOverlap, setShowOverlap] = useState(false);

  const saveMutation = useMutation({
    mutationFn: (hours: object[]) => apiClient.put(`/restaurants/${restaurantId}/hours`, { hours }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['restaurant', restaurantId] }),
  });

  const change = (update: (day: Day, index: number) => Day) => {
    setDays((current) => current.map(update));
    setShowIncomplete(false);
    setShowOverlap(false);
    // The last "saved" message no longer describes what is on the screen
    saveMutation.reset();
  };
  const changeDay = (index: number, values: Partial<Day>) =>
    change((day, i) => (i === index ? { ...day, ...values } : day));
  const changeRanges = (index: number, update: (ranges: Range[]) => Range[]) =>
    change((day, i) => (i === index ? { ...day, ranges: update(day.ranges) } : day));

  const firstOpenDay = days.findIndex((day) => day.state === 'open' && isComplete(day));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!days.every(isComplete)) {
      setShowIncomplete(true);
      return;
    }
    if (days.some(overlaps)) {
      setShowOverlap(true);
      return;
    }
    saveMutation.mutate(
      days.flatMap((day, index) => {
        if (day.state === 'unknown') return [];
        if (day.state === 'closed') return [{ day_of_week: index, is_closed: true }];
        return day.ranges.map((r) => ({ day_of_week: index, is_closed: false, open_time: r.open, close_time: r.close }));
      })
    );
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="bg-white border rounded-lg p-4 sm:p-6">
      <div className="divide-y">
        {days.map((day, index) => {
          const name = weekdayName(index, i18n.language);
          const invalid = (showIncomplete && !isComplete(day)) || (showOverlap && overlaps(day));
          return (
            <div key={index} className="py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
              <span className="font-medium sm:w-28 capitalize">{name}</span>
              <select
                aria-label={name}
                value={day.state}
                onChange={(e) => changeDay(index, { state: e.target.value as DayState })}
                className="px-3 py-2 border rounded-md bg-white sm:w-44"
              >
                <option value="unknown">{t('hours.unknown')}</option>
                <option value="open">{t('hours.open')}</option>
                <option value="closed">{t('details.closed')}</option>
              </select>
              {day.state === 'open' && (
                <div className="flex-1 min-w-0 space-y-2">
                  {day.ranges.map((range, r) => (
                    <div key={r} className="flex items-end gap-2">
                      {(['open', 'close'] as const).map((field) => {
                        const label = `${name}${day.ranges.length > 1 ? ` (${r + 1})` : ''} - ${t(field === 'open' ? 'hours.from' : 'hours.to')}`;
                        return (
                          <label key={field} className="flex-1 min-w-0 text-xs text-gray-500">
                            {t(field === 'open' ? 'hours.from' : 'hours.to')}
                            <input
                              type="time"
                              dir="ltr"
                              value={range[field]}
                              onChange={(e) =>
                                changeRanges(index, (ranges) =>
                                  ranges.map((x, j) => (j === r ? { ...x, [field]: e.target.value } : x))
                                )
                              }
                              aria-label={label}
                              aria-invalid={invalid}
                              className={`block w-full px-2 py-2 border rounded-md text-base text-gray-900 ${
                                invalid ? 'border-red-500' : ''
                              }`}
                            />
                          </label>
                        );
                      })}
                      {day.ranges.length > 1 && (
                        <button
                          type="button"
                          onClick={() => changeRanges(index, (ranges) => ranges.filter((_, j) => j !== r))}
                          aria-label={`${t('hours.removeRange')} (${name} ${r + 1})`}
                          title={t('hours.removeRange')}
                          className="shrink-0 w-10 h-10 rounded-md bg-gray-100 text-gray-600 hover:bg-red-50 hover:text-red-600"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                  {day.ranges.length < 2 && (
                    <button
                      type="button"
                      onClick={() => changeRanges(index, (ranges) => [...ranges, emptyRange()])}
                      className="text-sm text-blue-600 hover:underline"
                    >
                      + {t('hours.addRange')}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {firstOpenDay >= 0 && (
        <button
          type="button"
          onClick={() =>
            change((day) =>
              day.state === 'closed'
                ? day
                : { state: 'open', ranges: days[firstOpenDay].ranges.map((r) => ({ ...r })) }
            )
          }
          className="mt-3 px-4 py-2 bg-blue-50 text-blue-600 rounded-md hover:bg-blue-100 text-sm"
        >
          {t('hours.copy', { day: weekdayName(firstOpenDay, i18n.language) })}
        </button>
      )}
      <p className="text-xs text-gray-500 mt-3">{t('hours.hint')}</p>

      {(showIncomplete || showOverlap || saveMutation.isError) && (
        <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-md text-sm mt-4">
          {showIncomplete
            ? t('hours.incomplete')
            : showOverlap
              ? t('hours.overlap')
              : t(actionErrorKey(saveMutation.error))}
        </div>
      )}
      {saveMutation.isSuccess && (
        <div role="status" className="bg-green-50 text-green-600 p-3 rounded-md text-sm mt-4">
          {t('hours.saved')}
        </div>
      )}

      <div className="pt-4 flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={saveMutation.isPending}
          className="flex-1 px-6 py-3 bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:opacity-50 font-semibold"
        >
          {saveMutation.isPending ? t('form.saving') : t('hours.save')}
        </button>
        <Link
          to={pageAfterEdit(restaurant)}
          className="px-6 py-3 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
        >
          {t(restaurant.status === 'ACTIVE' ? 'hours.back' : 'nav.ownerDashboard')}
        </Link>
      </div>
    </form>
  );
}

export default function OpeningHoursPage() {
  const { id } = useParams<{ id: string }>();
  const { t, i18n } = useTranslation();

  const { data, isLoading } = useQuery({
    queryKey: ['restaurant-hours-edit', id],
    queryFn: async () => (await apiClient.get(`/owner/restaurants/${id}`)).data,
    enabled: !!id,
    // The form keeps what is typed, so always start from the saved values
    gcTime: 0,
  });
  const restaurant = data?.data;

  if (isLoading) {
    return <div className="text-center py-12">{t('common.loading')}</div>;
  }

  if (!restaurant) {
    return <div className="text-center py-12">{t('details.unavailable')}</div>;
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-2">{t('restaurant.hours')}</h1>
      <p className="text-gray-500 mb-8" dir="auto">{restaurantName(restaurant, i18n.language)}</p>
      <HoursForm key={restaurant.id} restaurant={restaurant} />
    </div>
  );
}
