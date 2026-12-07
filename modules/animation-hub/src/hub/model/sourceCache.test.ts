import { describe, expect, it } from 'vitest';
import { getCachedSource, setCachedSource, type SourceBuffer } from './sourceCache';

const buffer = (source: string, saved = source): SourceBuffer => ({
  source,
  saved,
  path: null,
  revision: null,
});

describe('editor source cache', () => {
  it('retains only recently used clean sources', () => {
    const cache = new Map<string, SourceBuffer>();
    for (let i = 0; i < 8; i++) setCachedSource(cache, String(i), buffer(String(i)));
    expect(getCachedSource(cache, '0')).toEqual(buffer('0'));
    setCachedSource(cache, '8', buffer('8'));
    expect(cache.size).toBe(8);
    expect(cache.has('0')).toBe(true);
    expect(cache.has('1')).toBe(false);
  });

  it('preserves unsaved buffers while clean sources are evicted', () => {
    const cache = new Map<string, SourceBuffer>();
    setCachedSource(cache, 'draft', buffer('edited', 'saved'));
    for (let i = 0; i < 20; i++) setCachedSource(cache, String(i), buffer(String(i)));
    expect(cache.size).toBe(9);
    expect(cache.get('draft')).toEqual(buffer('edited', 'saved'));
    expect(cache.has('0')).toBe(false);
    expect(cache.has('19')).toBe(true);
  });
});
