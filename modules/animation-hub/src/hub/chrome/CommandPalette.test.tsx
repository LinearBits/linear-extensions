/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../model/HubProvider', () => ({
  useHub: () => ({
    animations: [],
    select: vi.fn(),
    reload: vi.fn(async () => {}),
    save: vi.fn(async () => {}),
    selectedId: null,
    dirty: false,
    publish: vi.fn(async () => {}),
    building: false,
    serverStatus: 'offline',
  }),
}));

import { DockProvider } from '../dock/DockProvider';
import { CommandPalette } from './CommandPalette';

afterEach(cleanup);

describe('CommandPalette', () => {
  it('toggles the sidebar through the shell, so a phone opens the filter drawer', async () => {
    const onToggleSidebar = vi.fn();
    const onClose = vi.fn();
    render(
      <DockProvider>
        <CommandPalette
          open
          onClose={onClose}
          theme="light"
          onToggleTheme={vi.fn()}
          onToggleSidebar={onToggleSidebar}
        />
      </DockProvider>,
    );
    const input = screen.getByRole('combobox', { name: 'Run a command or jump to an animation' });
    await act(async () => fireEvent.change(input, { target: { value: 'sidebar' } }));
    await act(async () => fireEvent.keyDown(input, { key: 'Enter' }));

    expect(onToggleSidebar).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
