/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const panels = vi.hoisted(() => ({ broken: new Set<string>() }));
const announce = vi.hoisted(() => vi.fn());

vi.mock('@linearbits/sdk/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/sdk/ui')>()),
  announce,
}));
vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: vi.fn() }));
vi.mock('../model/HubProvider', () => ({ useHubBrowse: () => ({ selectedId: 'a' }) }));
vi.mock('../panels/registry', () => {
  function Body({ id }: { id: string }) {
    if (panels.broken.has(id)) throw new Error(`${id} crashed`);
    return <p>{id} body</p>;
  }
  const ids = ['gallery', 'editor', 'details', 'inspector', 'preview', 'console'];
  const defs = new Map(
    ids.map((id) => [
      id,
      {
        id,
        title: id.charAt(0).toUpperCase() + id.slice(1),
        icon: () => null,
        render: () => <Body id={id} />,
      },
    ]),
  );
  return { getPanel: (id: string) => defs.get(id), useRegisteredPanels: () => [...defs.values()] };
});

import { DockProvider } from './DockProvider';
import { DockArea } from './DockView';

function renderDock() {
  return render(
    <DockProvider>
      <DockArea />
    </DockProvider>,
  );
}

const nextFrame = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

beforeEach(() => {
  localStorage.clear();
  panels.broken.clear();
  announce.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('DockArea', () => {
  it('keeps the other panels working when one panel crashes', () => {
    panels.broken.add('gallery');
    renderDock();
    expect(screen.getByRole('alert').textContent).toContain('Could not show the gallery panel.');
    expect(screen.getByText('details body')).toBeTruthy();
    expect(screen.getByText('preview body')).toBeTruthy();
  });

  it('moves focus to the next tab when the active panel closes', async () => {
    renderDock();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Details options' })));
    await act(async () => fireEvent.click(screen.getByRole('menuitem', { name: 'Close panel' })));
    await nextFrame();
    expect(screen.queryByText('details body')).toBeNull();
    expect(document.activeElement?.getAttribute('data-dock-tab')).toBe('inspector');
    expect(announce).toHaveBeenCalledWith('Closed Details');
  });

  it('follows a moved panel to its new dock', async () => {
    renderDock();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Details options' })));
    await act(async () => fireEvent.click(screen.getByRole('menuitem', { name: 'Bottom dock' })));
    await nextFrame();
    const tab = document.activeElement as HTMLElement;
    expect(tab.getAttribute('data-dock-tab')).toBe('details');
    expect(tab.closest('[data-dock-tabs]')?.getAttribute('data-dock-tabs')).toBe('bottom');
    expect(announce).toHaveBeenCalledWith('Moved Details to Bottom dock');
  });

  it('hands focus between collapse and expand instead of dropping it', async () => {
    renderDock();
    const collapse = document.querySelector<HTMLElement>('[data-dock-collapse="right"]');
    fireEvent.click(collapse!);
    await nextFrame();
    expect(screen.queryByText('details body')).toBeNull();
    expect(document.activeElement?.getAttribute('data-dock-expand')).toBe('right');

    fireEvent.click(document.activeElement!);
    await nextFrame();
    expect(screen.getByText('details body')).toBeTruthy();
    expect(document.activeElement?.getAttribute('data-dock-collapse')).toBe('right');
  });
});
