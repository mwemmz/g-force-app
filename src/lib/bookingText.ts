import { shortDate } from '@/lib/clientData';

/** "12 Jan, 18:00 for 12 hours" for a guard booking, "12 Jan to 20 Jan" for the rest. */
export function bookingWhen(b: { startDate: string; endDate: string; startTime?: string | null; durationHours?: number | null }) {
  if (!b.startTime || !b.durationHours) return `${shortDate(b.startDate)} to ${shortDate(b.endDate)}`;
  const h = b.durationHours;
  const length = h % 24 === 0 ? `${h / 24} day${h === 24 ? '' : 's'}` : `${h} hour${h === 1 ? '' : 's'}`;
  return `${shortDate(b.startDate)}, ${b.startTime} for ${length}`;
}
