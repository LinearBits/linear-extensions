import { describe, expect, it } from 'vitest';
import {
  countOf,
  formatClock,
  formatCount,
  formatRate,
  formatSeconds,
  formatStamp,
} from './format';

describe('hub number formatting', () => {
  it('formats counts in the reader locale and never leaks NaN', () => {
    expect(formatCount(1234)).toBe(new Intl.NumberFormat().format(1234));
    expect(formatCount(Number.NaN)).toBe('0');
  });

  it('pairs a count with a count-aware noun', () => {
    expect(countOf(1, 'animation')).toBe('1 animation');
    expect(countOf(2, 'animation')).toBe('2 animations');
    expect(countOf(0, 'entry', 'entries')).toBe('0 entries');
  });

  it('shows build durations as seconds with one decimal', () => {
    const expected = new Intl.NumberFormat(undefined, {
      style: 'unit',
      unit: 'second',
      unitDisplay: 'narrow',
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(1.5);
    expect(formatSeconds(1500)).toBe(expected);
    expect(formatSeconds(1500)).toMatch(/1[.,]5/);
  });

  it('shows playback rates with the reader decimal mark', () => {
    const decimal = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
    expect(formatRate(0.5)).toBe(`${decimal.format(0.5)}x`);
    expect(formatRate(2)).toBe('2x');
  });

  it('shows log times in the reader locale and nothing for a bad instant', () => {
    const at = Date.UTC(2026, 0, 2, 14, 5, 9);
    expect(formatClock(at)).toBe(
      new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' }).format(at),
    );
    expect(formatStamp(at)).toBe(
      new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' }).format(at),
    );
    expect(formatClock(Number.NaN)).toBe('');
    expect(formatStamp(Number.POSITIVE_INFINITY)).toBe('');
  });
});
