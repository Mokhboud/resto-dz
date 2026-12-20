import type { OpeningHours } from '../types';

const DAY = 24 * 60;

export type OpenStatus =
  /** closesAt is missing when the restaurant stays open for a day or more */
  | { open: true; closesAt?: string }
  /** inDays is 0 for today. Missing when the next opening is not known */
  | { open: false; next?: { time: string; day: number; inDays: number } };

const minutes = (time: string) => {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
};

const clock = (value: number) => {
  const time = ((value % DAY) + DAY) % DAY;
  return `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`;
};

/**
 * Whether a restaurant is open, in Algerian time wherever the visitor is.
 * Null when its hours for today are not known.
 */
export function openStatus(rows: OpeningHours[], date = new Date()): OpenStatus | null {
  // Algeria is always one hour ahead of UTC
  const local = new Date(date.getTime() + 60 * 60 * 1000);
  const today = local.getUTCDay();
  const now = local.getUTCHours() * 60 + local.getUTCMinutes();
  const rowsOf = (offset: number) => rows.filter((row) => row.day_of_week % 7 === (today + offset + 7) % 7);

  // Minutes from today at midnight. Yesterday counts: it may close after midnight
  const ranges: { start: number; end: number }[] = [];
  for (let offset = -1; offset <= 7; offset++) {
    const open = rowsOf(offset)
      .filter((row) => !row.is_closed && row.open_time && row.close_time)
      .map((row) => {
        const start = minutes(row.open_time);
        const end = minutes(row.close_time);
        return { start: start + offset * DAY, end: (end <= start ? end + DAY : end) + offset * DAY };
      })
      .sort((a, b) => a.start - b.start);
    for (const range of open) {
      const last = ranges[ranges.length - 1];
      if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
      else ranges.push(range);
    }
  }

  const current = ranges.find((range) => range.start <= now && now < range.end);
  if (current) return current.end - now >= DAY ? { open: true } : { open: true, closesAt: clock(current.end) };
  if (!rowsOf(0).length) return null;

  const next = ranges.find((range) => range.start > now);
  if (!next) return { open: false };
  const inDays = Math.floor(next.start / DAY);
  // It may open earlier on a day whose hours are not known
  for (let offset = 1; offset < inDays; offset++) if (!rowsOf(offset).length) return { open: false };
  return { open: false, next: { time: clock(next.start), day: (today + inDays) % 7, inDays } };
}
