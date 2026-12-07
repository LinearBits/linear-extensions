import { describe, expect, it } from 'vitest';
import { queryItemId, visibleEntries } from './entryView';
import { countOf } from './format';
import type { JournalEntry } from './journalClient';

const entry = (itemId: string, updatedAt: string, extra: Partial<JournalEntry> = {}) => ({
  itemId,
  language: 'go',
  takeaway: `${itemId} takeaway`,
  invariantNote: '',
  verifiedSolves: 0,
  createdAt: updatedAt,
  updatedAt,
  ...extra,
});

const entries: readonly JournalEntry[] = [
  entry('two-sum', '2026-11-20T00:00:00Z'),
  entry('binary-search', '2026-11-28T00:00:00.500Z', { invariantNote: 'target in [lo, hi]' }),
  entry('anagram', 'not a date'),
];

describe('visibleEntries', () => {
  it('orders by last update, undated entries last, or by ID', () => {
    expect(visibleEntries(entries, '', 'recent').map((row) => row.itemId)).toEqual([
      'binary-search',
      'two-sum',
      'anagram',
    ]);
    expect(visibleEntries(entries, '', 'az').map((row) => row.itemId)).toEqual([
      'anagram',
      'binary-search',
      'two-sum',
    ]);
  });

  it('matches IDs, takeaways and invariants without touching the input', () => {
    expect(visibleEntries(entries, '  LO, HI ', 'recent').map((row) => row.itemId)).toEqual([
      'binary-search',
    ]);
    expect(visibleEntries(entries, 'heap', 'az')).toEqual([]);
    expect(visibleEntries(entries, 'two-sum takeaway', 'az').map((row) => row.itemId)).toEqual([
      'two-sum',
    ]);
    expect(entries[0]!.itemId).toBe('two-sum');
  });
});

describe('queryItemId', () => {
  it('reads a trimmed ?item= deep link and ignores blank or missing ones', () => {
    expect(queryItemId('?item=%20two-sum%20')).toBe('two-sum');
    expect(queryItemId('?q=heap&item=binary-search')).toBe('binary-search');
    expect(queryItemId('?item=')).toBeNull();
    expect(queryItemId('?q=heap')).toBeNull();
    expect(queryItemId(undefined)).toBeNull();
  });
});

describe('countOf', () => {
  it('agrees the noun with the count', () => {
    expect(countOf(1, 'note')).toBe('1 note');
    expect(countOf(0, 'note')).toBe('0 notes');
    expect(countOf(12, 'entry', 'entries')).toBe('12 entries');
  });
});
