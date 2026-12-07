/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useHubPref } from './useHubPref';

function View({ label }: { label: string }) {
  const [view, setView] = useHubPref('gallery.view', 'grid', ['grid', 'list'] as const);
  return (
    <button type="button" onClick={() => setView(view === 'grid' ? 'list' : 'grid')}>
      {label}:{view}
    </button>
  );
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('useHubPref', () => {
  it('falls back when nothing or an unknown value is stored', () => {
    localStorage.setItem('animhub.pref.gallery.view', JSON.stringify('board'));
    render(<View label="a" />);
    expect(screen.getByRole('button').textContent).toBe('a:grid');
  });

  it('persists a choice and keeps every reader of the key in sync', () => {
    render(
      <>
        <View label="a" />
        <View label="b" />
      </>,
    );
    act(() => screen.getByText('a:grid').click());
    expect(screen.getByText('a:list')).toBeTruthy();
    expect(screen.getByText('b:list')).toBeTruthy();
    expect(localStorage.getItem('animhub.pref.gallery.view')).toBe('"list"');
  });

  it('ignores a stored value of the wrong type', () => {
    localStorage.setItem('animhub.pref.flag', '"yes"');
    function Flag() {
      const [on] = useHubPref('flag', true);
      return <span>{String(on)}</span>;
    }
    render(<Flag />);
    expect(screen.getByText('true')).toBeTruthy();
  });

  it('falls back on a stored object instead of re-rendering forever', () => {
    localStorage.setItem('animhub.pref.gallery.view', '{"view":"list"}');
    render(<View label="a" />);
    expect(screen.getByRole('button').textContent).toBe('a:grid');
  });

  it('applies a choice even when storage refuses the write', () => {
    localStorage.setItem('animhub.pref.gallery.view', JSON.stringify('grid'));
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    try {
      render(<View label="a" />);
      act(() => screen.getByText('a:grid').click());
      expect(screen.getByText('a:list')).toBeTruthy();
      expect(localStorage.getItem('animhub.pref.gallery.view')).toBe('"grid"');
    } finally {
      setItem.mockRestore();
    }
    act(() => screen.getByText('a:list').click());
    expect(screen.getByText('a:grid')).toBeTruthy();
    expect(localStorage.getItem('animhub.pref.gallery.view')).toBe('"grid"');
  });
});
