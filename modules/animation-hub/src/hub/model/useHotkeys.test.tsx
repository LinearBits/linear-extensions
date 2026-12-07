/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useHotkeys, type Hotkeys } from './useHotkeys';

afterEach(cleanup);

function Harness({ keys }: { keys: Hotkeys }) {
  useHotkeys(keys);
  return <input aria-label="Note" />;
}

const handlers = (): Hotkeys => ({
  onPalette: vi.fn(),
  onSave: vi.fn(),
  onToggleSidebar: vi.fn(),
  onPrev: vi.fn(),
  onNext: vi.fn(),
  onFocusSearch: vi.fn(),
});

describe('useHotkeys', () => {
  it('jumps to search on "/" but leaves the key alone inside a text field', () => {
    const keys = handlers();
    render(<Harness keys={keys} />);
    fireEvent.keyDown(document.body, { key: '/' });
    expect(keys.onFocusSearch).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Note' }), { key: '/' });
    expect(keys.onFocusSearch).toHaveBeenCalledTimes(1);
  });

  it('leaves plain keys to an open modal dialog', () => {
    const keys = handlers();
    render(<DialogHarness keys={keys} />);
    const confirm = screen.getByRole('button', { name: 'Confirm' });
    fireEvent.keyDown(confirm, { key: '/' });
    fireEvent.keyDown(confirm, { key: '[' });
    fireEvent.keyDown(confirm, { key: ']' });
    expect(keys.onFocusSearch).not.toHaveBeenCalled();
    expect(keys.onPrev).not.toHaveBeenCalled();
    expect(keys.onNext).not.toHaveBeenCalled();

    fireEvent.keyDown(confirm, { key: 's', metaKey: true });
    expect(keys.onSave).toHaveBeenCalledTimes(1);
  });
});

function DialogHarness({ keys }: { keys: Hotkeys }) {
  useHotkeys(keys);
  return (
    <div role="dialog" aria-modal="true" aria-label="Take theirs">
      <button type="button">Confirm</button>
    </div>
  );
}
