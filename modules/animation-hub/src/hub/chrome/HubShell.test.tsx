/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('@linearbits/shared/api', () => ({ apiServerHttpBase: () => 'https://pad.example.test' }));
vi.mock('../api/saveApi', () => ({
  fetchAnimations: vi.fn(async () => ({
    animations: [
      { id: 'two-sum', title: 'Two Sum', tier: 'curated', difficulty: 'Easy', tags: ['hash'] },
      { id: 'heap-sort', title: 'Heap Sort', tier: 'curated', difficulty: 'Hard', tags: [] },
    ],
    problems: [],
    count: 2,
  })),
  fetchAnimationSource: vi.fn(),
  saveAnimationSource: vi.fn(),
  loadLocalManifest: vi.fn(),
  runBuild: vi.fn(),
  addProblemAnimation: vi.fn(),
  openAuthoringSession: vi.fn(),
}));
vi.mock('@linear-anim/animations', () => ({
  loadAnimation: vi.fn(async () => null),
  invalidateAnimation: vi.fn(),
}));
vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: vi.fn() }));

import '../panels';
import { runBuild, type BuildResult } from '../api/saveApi';
import { DockProvider } from '../dock/DockProvider';
import { HubProvider } from '../model/HubProvider';
import { ThemeProvider } from '../model/useTheme';
import { PreviewProvider } from '../preview/PreviewProvider';
import { HubShell } from './HubShell';

async function renderHub() {
  await act(async () => {
    render(
      <ThemeProvider>
        <DockProvider>
          <HubProvider>
            <PreviewProvider>
              <HubShell />
            </PreviewProvider>
          </HubProvider>
        </DockProvider>
      </ThemeProvider>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/animation-hub');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function mockWindowWidth() {
  const size = { wide: false };
  const grew = new Set<() => void>();
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        get matches() {
          if (query === '(min-width: 640px)') return size.wide;
          if (query === '(max-width: 639px)') return !size.wide;
          return false;
        },
        media: query,
        onchange: null,
        addEventListener: (_type: string, listener: () => void) => {
          if (query === '(min-width: 640px)') grew.add(listener);
        },
        removeEventListener: (_type: string, listener: () => void) => grew.delete(listener),
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => true,
      }) as unknown as MediaQueryList,
  );
  return {
    grow() {
      size.wide = true;
      for (const listener of [...grew]) listener();
    },
  };
}

describe('HubShell', () => {
  it('shows the loaded catalog in the gallery, the library and the status bar', async () => {
    await renderHub();
    const gallery = screen.getByRole('region', { name: 'Gallery panel' });
    expect(within(gallery).getByRole('button', { name: /^Two Sum — / })).toBeTruthy();
    expect(within(gallery).getByRole('button', { name: /^Heap Sort — / })).toBeTruthy();
    expect(screen.getByRole('complementary', { name: 'Library filters' })).toBeTruthy();
    expect(screen.getByTitle('Shown / total animations').textContent).toBe('2 / 2');
  });

  it('tells a search that matched nothing apart from an empty catalog, and clears it', async () => {
    await renderHub();
    const search = screen.getByRole('searchbox', { name: 'Search animations' });
    await act(async () => fireEvent.change(search, { target: { value: 'zzz' } }));
    const gallery = screen.getByRole('region', { name: 'Gallery panel' });
    expect(within(gallery).getByText('No animations match “zzz”')).toBeTruthy();
    expect(new URLSearchParams(window.location.search).get('q')).toBe('zzz');

    await act(async () =>
      fireEvent.click(within(gallery).getByRole('button', { name: 'Clear filters' })),
    );
    expect((search as HTMLInputElement).value).toBe('');
    expect(window.location.search).toBe('');
    expect(within(gallery).getByRole('button', { name: /^Two Sum — / })).toBeTruthy();
  });

  it('lands in the search box when the filter drawer closes because the window grew', async () => {
    const viewport = mockWindowWidth();
    await renderHub();
    const opener = screen.getByRole('button', { name: 'Open filters' });
    opener.focus();
    await act(async () => fireEvent.click(opener));
    const drawer = screen.getByRole('dialog', { name: 'Filters' });
    expect(drawer.contains(document.activeElement)).toBe(true);

    opener.style.display = 'none';
    await act(async () => viewport.grow());
    expect(screen.queryByRole('dialog', { name: 'Filters' })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('searchbox', { name: 'Search animations' }),
    );
  });

  it('keeps focus on Rebuild while the catalog rebuilds', async () => {
    let finish: (result: BuildResult) => void = () => undefined;
    vi.mocked(runBuild).mockImplementationOnce(
      () =>
        new Promise<BuildResult>((resolve) => {
          finish = resolve;
        }),
    );
    await renderHub();
    const rebuild = screen.getByRole('button', { name: 'Rebuild' });
    rebuild.focus();
    await act(async () => fireEvent.click(rebuild));
    expect(runBuild).toHaveBeenCalledTimes(1);
    expect(rebuild.hasAttribute('disabled')).toBe(false);
    expect(rebuild.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(rebuild);

    await act(async () => fireEvent.click(rebuild));
    expect(runBuild).toHaveBeenCalledTimes(1);

    await act(async () => finish({ ok: false, target: 'manifest', output: '' }));
    expect(rebuild.hasAttribute('aria-disabled')).toBe(false);
    expect(document.activeElement).toBe(rebuild);
  });
});
