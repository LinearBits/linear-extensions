import { describe, expect, it } from 'vitest';
import {
  buildQueue,
  mergeLogs,
  pruneLog,
  readLog,
  sameLog,
  schedule,
  serializeLog,
} from './spacedRepetition';

describe('Leitner spaced repetition', () => {
  it('moves a card up one box on good, two on easy, and back to today on again', () => {
    expect(schedule(undefined, 'good', 100)).toEqual([1, 101]);
    expect(schedule(undefined, 'easy', 100)).toEqual([2, 103]);
    expect(schedule([3, 90], 'good', 100)).toEqual([4, 114]);
    expect(schedule([5, 90], 'easy', 100)).toEqual([5, 130]);
    expect(schedule([4, 90], 'again', 100)).toEqual([0, 100]);
  });

  it('queues due cards, most overdue first, then a limited number of new cards', () => {
    const log = { a: [1, 99], b: [2, 101], c: [3, 97], d: [0, 99] } as const;
    expect(buildQueue(['a', 'b', 'c', 'd', 'e', 'f', 'g'], log, 100, 2)).toEqual([
      'c',
      'd',
      'a',
      'e',
      'f',
    ]);
  });

  it('keeps only well-formed stored entries', () => {
    expect(readLog(null)).toEqual({});
    expect(readLog(['a'])).toEqual({});
    expect(
      readLog({ ok: [2, 10], box: [9, 10], half: [1.5, 10], short: [1], text: ['1', '2'] }),
    ).toEqual({ ok: [2, 10] });
  });

  it('merges devices by keeping the later schedule of each card', () => {
    expect(mergeLogs({ a: [1, 10], b: [3, 20] }, { a: [2, 12], b: [1, 11], c: [0, 5] })).toEqual({
      a: [2, 12],
      b: [3, 20],
      c: [0, 5],
    });
    expect(pruneLog({ a: [1, 10], gone: [1, 10] }, new Set(['a']))).toEqual({ a: [1, 10] });
  });

  it('compares logs card by card', () => {
    expect(sameLog({ a: [1, 10], b: [2, 12] }, { b: [2, 12], a: [1, 10] })).toBe(true);
    expect(sameLog({ a: [1, 10] }, { a: [1, 11] })).toBe(false);
    expect(sameLog({ a: [1, 10] }, { a: [1, 10], b: [0, 5] })).toBe(false);
    expect(sameLog({ a: [1, 10] }, { b: [1, 10] })).toBe(false);
  });

  it('keeps a more recent failed review even when an older review is due later', () => {
    expect(mergeLogs({ a: [0, 100] }, { a: [5, 129] })).toEqual({ a: [0, 100] });
    expect(mergeLogs({ a: [5, 129] }, { a: [0, 100] })).toEqual({ a: [0, 100] });
  });

  it('orders reviews on the same day by when they happened', () => {
    const now = 100 * 86_400_000 + 60_000;
    const easy = schedule(undefined, 'easy', 100, now);
    const again = schedule(easy, 'again', 100, now);
    expect(again[2]).toBeGreaterThan(easy[2]!);
    expect(mergeLogs({ a: easy }, { a: again })).toEqual({ a: again });
    expect(mergeLogs({ a: again }, { a: easy })).toEqual({ a: again });
    expect(readLog({ a: again, old: [2, 103], bad: [1, 101, NaN] })).toEqual({
      a: again,
      old: [2, 103],
    });
    expect(sameLog({ a: easy }, { a: [easy[0], easy[1], now + 1] })).toBe(false);
  });

  it('keeps new saved reviews readable by the previous two-value reader', () => {
    const now = 100 * 86_400_000 + 60_000;
    const log = { a: [0, 100, now], b: [3, 107] } as const;
    const stored = serializeLog(log);
    const legacy = Object.fromEntries(
      Object.entries(stored).filter(
        ([, entry]) =>
          Array.isArray(entry) &&
          entry.length === 2 &&
          Number.isInteger(entry[0]) &&
          Number.isInteger(entry[1]) &&
          entry[0] >= 0 &&
          entry[0] <= 5,
      ),
    );
    expect(legacy).toEqual({ a: [0, 100], b: [3, 107] });
    expect(readLog(stored)).toEqual(log);
    expect(readLog(legacy)).toEqual(legacy);
  });

  it('does not restore a timestamp onto a card changed by another reader', () => {
    const stored = serializeLog({ a: [3, 107, 100 * 86_400_000 + 60_000] });
    expect(readLog({ ...stored, a: [0, 101] })).toEqual({ a: [0, 101] });
    const collision = { $reviewTimes: [1, 101, 100 * 86_400_000] } as const;
    expect(readLog(serializeLog(collision))).toEqual(collision);
  });
});
