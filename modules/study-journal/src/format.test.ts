import { describe, expect, it } from 'vitest';
import { formatDateTime, formatDay, formatRelative, formatTime } from './format';

describe('formatDay', () => {
  it('shows the day of an ISO timestamp in the viewer’s locale', () => {
    expect(formatDay('2026-11-27T12:00:00Z')).toBe(
      new Date('2026-11-27T12:00:00Z').toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    );
  });

  it('shows nothing for a value that is not a date', () => {
    expect(formatDay('')).toBeNull();
    expect(formatDay('soon')).toBeNull();
  });
});

describe('formatDateTime and formatTime', () => {
  it('shows the full moment and the time of day in the viewer’s locale', () => {
    const iso = '2026-11-27T14:05:00Z';
    expect(formatDateTime(iso)).toBe(
      new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
        Date.parse(iso),
      ),
    );
    expect(formatTime(iso)).toBe(
      new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(Date.parse(iso)),
    );
    expect(formatDateTime('later')).toBeNull();
    expect(formatTime('later')).toBeNull();
  });
});

describe('formatRelative', () => {
  const now = Date.parse('2026-11-30T12:00:00Z');
  const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

  it('reads recent moments relative to now', () => {
    expect(formatRelative('2026-11-30T11:59:30Z', now)).toBe(relative.format(0, 'second'));
    expect(formatRelative('2026-11-30T11:55:00Z', now)).toBe(relative.format(-5, 'minute'));
    expect(formatRelative('2026-11-30T09:00:00Z', now)).toBe(relative.format(-3, 'hour'));
    expect(formatRelative('2026-11-29T09:00:00Z', now)).toBe(relative.format(-1, 'day'));
  });

  it('shows the day beyond a week and nothing for a non-date', () => {
    expect(formatRelative('2026-11-02T09:00:00Z', now)).toBe(formatDay('2026-11-02T09:00:00Z'));
    expect(formatRelative('soon', now)).toBeNull();
  });
});
