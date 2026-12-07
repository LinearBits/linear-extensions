/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DEFAULT_FILTERS } from '../model/types';

const two = {
  id: 'two-sum',
  title: 'Two Sum',
  tier: 'curated',
  difficulty: 'Easy',
  tags: ['hash'],
};

const browse = vi.hoisted(() => ({
  selected: null as Record<string, unknown> | null,
  selectedId: null as string | null,
  problemId: 'two-sum',
  loading: false,
  loadFailed: false,
  reload: vi.fn(async () => {}),
  addVariant: vi.fn(async (_label: string) => true),
}));

vi.mock('../model/HubProvider', () => ({
  useHubBrowse: () => ({
    selected: browse.selected,
    selectedId: browse.selectedId,
    filters: DEFAULT_FILTERS,
    toggleTag: vi.fn(),
    siblings: browse.selected ? [browse.selected] : [],
    selectedProblemId: browse.selected ? browse.problemId : null,
    selectedProblem: null,
    select: vi.fn(),
    addVariant: browse.addVariant,
    addingVariant: false,
    serverStatus: 'online',
    loading: browse.loading,
    loadFailed: browse.loadFailed,
    reload: browse.reload,
  }),
}));
vi.mock('../preview/MiniStage', () => ({ MiniStage: () => <div data-testid="mini-stage" /> }));

import { DetailsPanel } from './DetailsPanel';

beforeEach(() => {
  localStorage.clear();
  browse.selected = two;
  browse.selectedId = 'two-sum';
  browse.problemId = 'two-sum';
  browse.loading = false;
  browse.loadFailed = false;
  browse.addVariant.mockClear();
  browse.reload.mockClear();
});
afterEach(cleanup);

describe('DetailsPanel', () => {
  it('shows the selected animation with its tags and variants', () => {
    render(<DetailsPanel />);
    expect(screen.getByRole('heading', { name: 'Two Sum' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'hash' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add animation' })).toBeTruthy();
  });

  it('asks for a label in place, attaches the error, and adds the variant', async () => {
    render(<DetailsPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Add animation' }));
    const input = screen.getByRole('textbox', { name: /New animation label/ });
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute('aria-required')).toBe('true');

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Add' })));
    expect(browse.addVariant).not.toHaveBeenCalled();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toBe('Enter a label for the new animation.');

    fireEvent.change(input, { target: { value: '  Two pointers ' } });
    expect(screen.getByText('Saved as two-sum-two-pointers')).toBeTruthy();
    await act(async () => fireEvent.submit(input.closest('form')!));
    expect(browse.addVariant).toHaveBeenCalledWith('Two pointers');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add animation' }));
  });

  it('keeps the label and says so when the save-server added nothing', async () => {
    browse.addVariant.mockResolvedValueOnce(false);
    render(<DetailsPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Add animation' }));
    const input = screen.getByRole('textbox', { name: /New animation label/ });
    fireEvent.change(input, { target: { value: 'Recursive' } });
    await act(async () => fireEvent.submit(input.closest('form')!));
    expect((input as HTMLInputElement).value).toBe('Recursive');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toContain('Could not add the animation.');
    expect(document.activeElement).toBe(input);
  });

  it('drops a half-typed label when another problem is selected', () => {
    const { rerender } = render(<DetailsPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Add animation' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Recursive' } });

    browse.selected = { ...two, id: 'heap-sort', title: 'Heap Sort' };
    browse.selectedId = 'heap-sort';
    browse.problemId = 'heap-sort';
    rerender(<DetailsPanel />);
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add animation' }));
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('');
  });

  it('cancels the new label with Escape and returns focus', () => {
    render(<DetailsPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Add animation' }));
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add animation' }));
  });

  it('holds the panel shape while the catalog loads, and offers a retry when it failed', async () => {
    browse.selected = null;
    browse.loading = true;
    const { container, rerender } = render(<DetailsPanel />);
    expect(container.querySelector('[aria-busy="true"]')?.textContent).toBe('Loading details…');

    browse.loading = false;
    browse.loadFailed = true;
    rerender(<DetailsPanel />);
    expect(screen.getByText('Could not load the catalog')).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })));
    expect(browse.reload).toHaveBeenCalled();
  });
});
