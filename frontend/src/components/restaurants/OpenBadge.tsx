import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { OpeningHours } from '../../types';
import { weekdayName } from '../../utils/localize';
import { openStatus } from '../../utils/openStatus';

/** "Open now" or "Closed now". Shows nothing when today's hours are not known */
export default function OpenBadge({ hours }: { hours: OpeningHours[] }) {
  const { t, i18n } = useTranslation();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const status = openStatus(hours, now);
  if (!status) return null;

  let detail = '';
  if (status.open) {
    if (status.closesAt) detail = t('details.closesAt', { time: status.closesAt });
  } else if (status.next) {
    const { time, day, inDays } = status.next;
    detail =
      inDays === 0
        ? t('details.opensAt', { time })
        : inDays === 1
          ? t('details.opensTomorrow', { time })
          : t('details.opensOn', { time, day: weekdayName(day, i18n.language) });
  }

  return (
    <span
      className={`inline-block px-3 py-1 rounded-full text-sm ${
        status.open ? 'bg-green-100 text-green-800' : 'bg-red-50 text-red-700'
      }`}
    >
      <strong>{t(status.open ? 'details.openNow' : 'details.closedNow')}</strong>
      {detail && ` · ${detail}`}
    </span>
  );
}
