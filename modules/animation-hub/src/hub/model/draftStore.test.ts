/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDraft, flushQueuedDrafts, loadDraft, queueDraftSave, saveDraft } from './draftStore';

const values = new Map<string, string>();
vi.stubGlobal('localStorage', {
  clear: () => values.clear(),
  getItem: (key: string) => values.get(key) ?? null,
  removeItem: (key: string) => values.delete(key),
  setItem: (key: string, value: string) => values.set(key, value),
});

describe('draftStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    flushQueuedDrafts();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('persists dirty drafts and clears clean ones', () => {
    saveDraft('a', { source: 'x', saved: 'y', path: 'p', revision: 'abc', updatedAt: 1 });
    expect(loadDraft('a')?.source).toBe('x');
    expect(loadDraft('a')?.revision).toBe('abc');
    saveDraft('a', { source: 'y', saved: 'y', path: 'p', revision: 'def', updatedAt: 2 });
    expect(loadDraft('a')).toBeNull();
    clearDraft('missing');
  });

  it('coalesces repeated edits into one storage write', () => {
    vi.useFakeTimers();
    const write = vi.spyOn(localStorage, 'setItem');
    queueDraftSave('a', { source: 'first', saved: '', path: null, revision: null, updatedAt: 1 });
    queueDraftSave('a', { source: 'latest', saved: '', path: null, revision: null, updatedAt: 2 });
    vi.advanceTimersByTime(499);
    expect(write).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(write).toHaveBeenCalledTimes(1);
    expect(loadDraft('a')?.source).toBe('latest');
  });

  it('flushes pending work and does not restore a cleared draft', () => {
    vi.useFakeTimers();
    queueDraftSave('a', { source: 'edited', saved: '', path: null, revision: null, updatedAt: 1 });
    flushQueuedDrafts();
    expect(loadDraft('a')?.source).toBe('edited');
    queueDraftSave('a', { source: 'stale', saved: '', path: null, revision: null, updatedAt: 2 });
    clearDraft('a');
    vi.runAllTimers();
    expect(loadDraft('a')).toBeNull();
  });

  it('drops an older draft and reports once when the newer one is too large to keep', () => {
    vi.useFakeTimers();
    saveDraft('a', { source: 'small', saved: '', path: null, revision: null, updatedAt: 1 });
    const huge = 'x'.repeat(400_001);
    const onDropped = vi.fn();
    queueDraftSave(
      'a',
      { source: huge, saved: '', path: null, revision: null, updatedAt: 2 },
      onDropped,
    );
    vi.runAllTimers();
    expect(loadDraft('a')).toBeNull();
    queueDraftSave(
      'a',
      { source: `${huge}y`, saved: '', path: null, revision: null, updatedAt: 3 },
      onDropped,
    );
    vi.runAllTimers();
    expect(onDropped).toHaveBeenCalledTimes(1);
    expect(onDropped).toHaveBeenCalledWith('a');
  });

  it('ignores malformed or non-object storage payloads', () => {
    localStorage.setItem('animhub.drafts.v1', '[]');
    expect(loadDraft('a')).toBeNull();

    localStorage.setItem('animhub.drafts.v1', JSON.stringify({ a: { source: 'x', saved: 123 } }));
    expect(loadDraft('a')).toBeNull();
  });
});
