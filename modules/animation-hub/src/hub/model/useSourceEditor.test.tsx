/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';

vi.mock('@linearbits/shared/api', () => ({ apiServerHttpBase: () => 'https://pad.example.test' }));
vi.mock('../api/saveApi', () => ({
  fetchAnimations: vi.fn(),
  loadLocalManifest: vi.fn(),
  fetchAnimationSource: vi.fn(),
  saveAnimationSource: vi.fn(),
  runBuild: vi.fn(),
}));
vi.mock('./draftStore', () => ({
  clearDraft: vi.fn(),
  flushQueuedDrafts: vi.fn(),
  loadDraft: vi.fn(() => null),
  queueDraftSave: vi.fn(),
}));

import { fetchAnimationSource } from '../api/saveApi';
import { useSourceEditor } from './useSourceEditor';

afterEach(cleanup);

describe('useSourceEditor', () => {
  it('never shows another animation buffer when returning to one whose source failed', async () => {
    vi.mocked(fetchAnimationSource).mockImplementation(async (_url, id) => {
      if (id === 'a') throw new Error('500 Internal Server Error');
      return { meta: null, source: `source:${id}`, path: `${id}.ts`, revision: '1' };
    });
    const renders: { selectedId: string | null; source: string }[] = [];
    const options = {
      editorActive: true,
      animations: [],
      pushLog: vi.fn(),
      reload: vi.fn(async () => {}),
      setServerStatus: vi.fn(),
      onSaved: vi.fn(),
    };
    const { result, rerender } = renderHook(
      ({ selectedId }: { selectedId: string | null }) => {
        const editor = useSourceEditor({ ...options, selectedId });
        renders.push({ selectedId, source: editor.source });
        return editor;
      },
      { initialProps: { selectedId: 'b' as string | null } },
    );
    await waitFor(() => expect(result.current.source).toBe('source:b'));

    await act(async () => rerender({ selectedId: 'a' }));
    await waitFor(() => expect(result.current.sourceReadOnly).toBe(true));

    await act(async () => rerender({ selectedId: 'b' }));
    expect(result.current.source).toBe('source:b');

    renders.length = 0;
    await act(async () => rerender({ selectedId: 'a' }));
    await waitFor(() => expect(result.current.sourceReadOnly).toBe(true));
    expect(renders.filter((r) => r.selectedId === 'a' && r.source === 'source:b')).toEqual([]);
    expect(result.current.source).toMatch(/^\/\/ Authoring is off/);
  });
});
