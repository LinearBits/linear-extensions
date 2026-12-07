/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ManifestResponse } from '../api/saveApi';

vi.mock('@linearbits/shared/api', () => ({ apiServerHttpBase: () => 'https://pad.example.test' }));
vi.mock('../api/saveApi', () => ({ fetchAnimations: vi.fn(), loadLocalManifest: vi.fn() }));

import { fetchAnimations, loadLocalManifest } from '../api/saveApi';
import { useCatalog } from './useCatalog';

const manifest = (ids: string[]) =>
  ({
    animations: ids.map((id) => ({ id, title: id, tier: 'curated', difficulty: 'Easy', tags: [] })),
    problems: [],
    count: ids.length,
  }) as unknown as ManifestResponse;

beforeEach(() => {
  vi.mocked(fetchAnimations).mockReset();
  vi.mocked(loadLocalManifest).mockReset();
});
afterEach(cleanup);

describe('useCatalog', () => {
  it('flags a failed load only when neither source answers, and clears it on the next good load', async () => {
    vi.mocked(fetchAnimations).mockRejectedValue(new Error('Failed to fetch'));
    vi.mocked(loadLocalManifest).mockRejectedValue(new Error('missing'));
    const pushLog = vi.fn();
    const { result } = renderHook(() => useCatalog(pushLog));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.loadFailed).toBe(true);
    expect(result.current.serverStatus).toBe('offline');
    expect(pushLog).toHaveBeenLastCalledWith(
      'Save-server offline and no bundled manifest available',
      'bad',
    );

    vi.mocked(fetchAnimations).mockResolvedValue(manifest(['a']));
    await act(() => result.current.reload());
    expect(result.current.loadFailed).toBe(false);
    expect(result.current.serverStatus).toBe('online');
    expect(result.current.animations.map((a) => a.id)).toEqual(['a']);
    expect(pushLog).toHaveBeenLastCalledWith('Loaded 1 animation', 'good');
  });

  it('falls back to the bundled manifest without flagging a failure', async () => {
    vi.mocked(fetchAnimations).mockRejectedValue(new Error('401'));
    vi.mocked(loadLocalManifest).mockResolvedValue(manifest(['a', 'b']));
    const pushLog = vi.fn();
    const { result } = renderHook(() => useCatalog(pushLog));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.loadFailed).toBe(false);
    expect(result.current.serverStatus).toBe('error');
    expect(result.current.animations).toHaveLength(2);
    expect(pushLog).toHaveBeenLastCalledWith(
      'Save-server rejected auth · loaded 2 from bundled manifest',
      'warn',
    );
  });
});
