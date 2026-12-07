function plural(count: number, one: string, many?: string): string {
  return count === 1 ? one : (many ?? `${one}s`);
}

const COUNT = new Intl.NumberFormat();
const RATE = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const CLOCK = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' });
const STAMP = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' });
const SECONDS = new Intl.NumberFormat(undefined, {
  style: 'unit',
  unit: 'second',
  unitDisplay: 'narrow',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** A whole count in the reader's locale (1,234 / 1.234 / 1 234). */
export function formatCount(count: number): string {
  return COUNT.format(Number.isFinite(count) ? count : 0);
}

/** Count and a count-aware noun: `countOf(1, 'animation')` → "1 animation". */
export function countOf(count: number, one: string, many?: string): string {
  return `${formatCount(count)} ${plural(count, one, many)}`;
}

/** A duration in milliseconds as locale-formatted seconds, one decimal ("1.5s"). */
export function formatSeconds(ms: number): string {
  return SECONDS.format(ms / 1000);
}

/** An epoch-ms instant as the reader's time of day, to the second ("2:05:09 PM" / "14:05:09"). */
export function formatClock(ms: number): string {
  return Number.isFinite(ms) ? CLOCK.format(ms) : '';
}

/** An epoch-ms instant as the reader's full date and time, for a tooltip. */
export function formatStamp(ms: number): string {
  return Number.isFinite(ms) ? STAMP.format(ms) : '';
}

/** A playback rate with the reader's decimal mark: "0.5x" / "0,5x". */
export function formatRate(rate: number): string {
  return `${RATE.format(rate)}x`;
}
