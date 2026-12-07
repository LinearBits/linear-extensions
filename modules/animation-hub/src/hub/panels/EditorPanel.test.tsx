/** @vitest-environment happy-dom */
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const hub = vi.hoisted(() => ({
  selectedId: 'a' as string | null,
  source: 'source:a',
  sourceLoading: false,
  sourceReadOnly: false,
  saveConflict: false,
  resolveConflict: vi.fn(async (_choice: 'mine' | 'theirs') => {}),
  dirty: false,
  saving: false,
  save: vi.fn(async () => {}),
  mounts: 0,
}));

vi.mock('@uiw/react-codemirror', () => ({
  default: function CodeMirror({
    value,
    readOnly,
    onCreateEditor,
  }: {
    value: string;
    readOnly?: boolean;
    onCreateEditor?: (view: { contentDOM: HTMLElement }) => void;
  }) {
    useEffect(() => {
      hub.mounts += 1;
    }, []);
    return (
      <pre
        ref={(node) => {
          if (node) onCreateEditor?.({ contentDOM: node });
        }}
        tabIndex={0}
        data-testid="editor"
        data-readonly={String(Boolean(readOnly))}
      >
        {value}
      </pre>
    );
  },
}));
vi.mock('@codemirror/lang-javascript', () => ({ javascript: () => [] }));
vi.mock('../model/useTheme', () => ({ useTheme: () => ({ theme: 'light' }) }));
vi.mock('../model/HubProvider', () => ({
  useHub: () => ({
    selectedId: hub.selectedId,
    source: hub.source,
    setSource: vi.fn(),
    sourcePath: null,
    dirty: hub.dirty,
    sourceLoading: hub.sourceLoading,
    sourceReadOnly: hub.sourceReadOnly,
    saving: hub.saving,
    save: hub.save,
    saveConflict: hub.saveConflict,
    resolveConflict: hub.resolveConflict,
  }),
}));

import { EditorPanel } from './EditorPanel';

afterEach(() => {
  cleanup();
  hub.mounts = 0;
  hub.saveConflict = false;
  hub.sourceReadOnly = false;
  hub.dirty = false;
  hub.saving = false;
  hub.resolveConflict.mockClear();
  hub.save.mockClear();
});

describe('EditorPanel', () => {
  it('opens a fresh editor, with its own undo history, for each loaded source', () => {
    hub.selectedId = 'a';
    hub.source = 'source:a';
    hub.sourceLoading = false;
    const { rerender, queryByTestId } = render(<EditorPanel />);
    expect(hub.mounts).toBe(1);

    hub.selectedId = 'b';
    hub.source = '';
    hub.sourceLoading = true;
    rerender(<EditorPanel />);
    expect(queryByTestId('editor')).toBeNull();

    hub.source = 'source:b';
    hub.sourceLoading = false;
    rerender(<EditorPanel />);
    expect(queryByTestId('editor')?.textContent).toBe('source:b');
    expect(hub.mounts).toBe(2);
  });

  it('takes no typing while it shows the notice for a source that could not be fetched', () => {
    hub.selectedId = 'a';
    hub.source = '// Authoring is off.';
    hub.sourceLoading = false;
    hub.sourceReadOnly = true;
    const { getByTestId, rerender } = render(<EditorPanel />);
    expect(getByTestId('editor').dataset.readonly).toBe('true');

    hub.sourceReadOnly = false;
    rerender(<EditorPanel />);
    expect(getByTestId('editor').dataset.readonly).toBe('false');
  });

  it('asks before replacing unsaved edits with the copy on disk', async () => {
    hub.selectedId = 'a';
    hub.source = 'source:a';
    hub.sourceLoading = false;
    hub.saveConflict = true;
    const { rerender } = render(<EditorPanel />);

    fireEvent.click(screen.getByRole('button', { name: 'Take theirs' }));
    expect(hub.resolveConflict).not.toHaveBeenCalled();
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('Take the version on disk?');

    hub.saveConflict = false;
    rerender(<EditorPanel />);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    hub.saveConflict = true;
    rerender(<EditorPanel />);
    expect(screen.queryByRole('alertdialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Take theirs' }));
    const confirm = within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Take theirs',
    });
    await act(async () => fireEvent.click(confirm));
    expect(hub.resolveConflict).toHaveBeenCalledWith('theirs');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('puts focus in the editor when taking theirs removes the conflict notice', async () => {
    hub.selectedId = 'a';
    hub.source = 'source:a';
    hub.sourceLoading = false;
    hub.saveConflict = true;
    hub.resolveConflict.mockImplementationOnce(async () => {
      hub.saveConflict = false;
    });
    render(<EditorPanel />);

    const take = screen.getByRole('button', { name: 'Take theirs' });
    take.focus();
    fireEvent.click(take);
    const confirm = within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Take theirs',
    });
    await act(async () => fireEvent.click(confirm));
    expect(take.isConnected).toBe(false);
    expect(document.activeElement).toBe(screen.getByTestId('editor'));
  });

  it('puts focus in the editor when Keep mine removes the conflict notice', () => {
    hub.selectedId = 'a';
    hub.source = 'source:a';
    hub.sourceLoading = false;
    hub.saveConflict = true;
    hub.resolveConflict.mockImplementationOnce(async () => {
      hub.saveConflict = false;
    });
    const { rerender } = render(<EditorPanel />);

    const keep = screen.getByRole('button', { name: 'Keep mine' });
    keep.focus();
    fireEvent.click(keep);
    expect(hub.resolveConflict).toHaveBeenCalledWith('mine');
    rerender(<EditorPanel />);
    expect(keep.isConnected).toBe(false);
    expect(document.activeElement).toBe(screen.getByTestId('editor'));
  });

  it('keeps focus on Save while it saves, then puts it in the editor once Save turns off', () => {
    hub.selectedId = 'a';
    hub.source = 'source:a';
    hub.sourceLoading = false;
    hub.dirty = true;
    const { rerender } = render(<EditorPanel />);

    const save = screen.getByRole('button', { name: 'Save' });
    save.focus();
    fireEvent.click(save);
    expect(hub.save).toHaveBeenCalledTimes(1);
    hub.saving = true;
    rerender(<EditorPanel />);
    expect(save.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(save);

    hub.saving = false;
    hub.dirty = false;
    save.blur();
    rerender(<EditorPanel />);
    expect(save.hasAttribute('disabled')).toBe(true);
    expect(document.activeElement).toBe(screen.getByTestId('editor'));
  });

  it('leaves focus alone when the conflict goes away for another reason', () => {
    hub.selectedId = 'a';
    hub.source = 'source:a';
    hub.sourceLoading = false;
    hub.saveConflict = true;
    const { rerender } = render(<EditorPanel />);
    expect(document.activeElement).toBe(document.body);

    hub.saveConflict = false;
    rerender(<EditorPanel />);
    expect(document.activeElement).toBe(document.body);
  });
});
