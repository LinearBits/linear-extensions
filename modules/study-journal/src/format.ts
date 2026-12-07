const numberFormat = new Intl.NumberFormat();
const dayFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});
const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });
const relativeFormat = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

/** A count with the viewer's digit grouping. */
export const formatNumber = (value: number): string => numberFormat.format(value);

/** "1 note", "3 notes": a count with the noun that agrees with it. */
export function countOf(count: number, one: string, many = `${one}s`): string {
  return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

/** The day an ISO timestamp falls on, in the viewer's locale; null for a non-date. */
export function formatDay(iso: string): string | null {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? null : dayFormat.format(time);
}

/** The full date and time of an ISO timestamp, for a tooltip; null for a non-date. */
export function formatDateTime(iso: string): string | null {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? null : dateTimeFormat.format(time);
}

/** The time of day of an ISO timestamp in the viewer's locale; null for a non-date. */
export function formatTime(iso: string): string | null {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? null : timeFormat.format(time);
}

/**
 * How long ago an ISO timestamp was: "now", "5 minutes ago", "yesterday" within
 * a week, the day beyond it; null for a non-date.
 */
export function formatRelative(iso: string, now: number): string | null {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return null;
  const ago = Math.max(0, now - time);
  if (ago < MINUTE) return relativeFormat.format(0, 'second');
  if (ago < HOUR) return relativeFormat.format(-Math.floor(ago / MINUTE), 'minute');
  if (ago < DAY) return relativeFormat.format(-Math.floor(ago / HOUR), 'hour');
  if (ago < WEEK) return relativeFormat.format(-Math.floor(ago / DAY), 'day');
  return dayFormat.format(time);
}
